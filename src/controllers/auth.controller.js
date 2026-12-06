const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// POST /auth/register
exports.register = async (req, res) => {
  try {
    const { email, giu_email, password, role } = req.body;
    const userEmail = (giu_email || email || '').trim().toLowerCase();

    if (!userEmail || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Email (or giu_email) and password are required' 
      });
    }

    const isGiuEmail =
      userEmail.endsWith('@giu-uni.de') || userEmail.endsWith('@student.giu-uni.de');

    if (!isGiuEmail) {
      return res.status(400).json({
        success: false,
        message: 'Registration is restricted to GIU email addresses'
      });
    }

    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    const referral_code = 'REF-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const userRole = role || (userEmail.includes('admin') ? 'admin' : 'rider');

    const queryText = `
      INSERT INTO riders (giu_email, password_hash, referral_code, role)
      VALUES ($1, $2, $3, $4)
      RETURNING rider_id, giu_email, email_verified, referral_code, role;
    `;
    const values = [userEmail, password_hash, referral_code, userRole];
    
    let result;
    try {
      result = await pool.query(queryText, values);
    } catch (dbErr) {
      // لو عمود role مش موجود في جدول riders، ينفذ الـ fallback query
      if (dbErr.code === '42703') {
        const fallbackQuery = `
          INSERT INTO riders (giu_email, password_hash, referral_code)
          VALUES ($1, $2, $3)
          RETURNING rider_id, giu_email, email_verified, referral_code;
        `;
        result = await pool.query(fallbackQuery, [userEmail, password_hash, referral_code]);
      } else {
        throw dbErr;
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Rider registered successfully',
      user: result.rows[0]
    });
  } catch (err) {
    console.error('REGISTER ERROR:', err);

    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'Email already exists' });
    }

    return res.status(500).json({
      success: false,
      error: err.message,
      detail: err.detail || null,
      hint: err.hint || null
    });
  }
};

// POST /auth/login
exports.login = async (req, res) => {
  try {
    const { email, giu_email, password } = req.body;
    const userEmail = (giu_email || email || '').trim().toLowerCase();

    if (!userEmail || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Email and password are required' 
      });
    }

    const userResult = await pool.query('SELECT * FROM riders WHERE giu_email = $1', [userEmail]);
    if (userResult.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const user = userResult.rows[0];

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // تحديد الـ role في التوكن (إما من DB أو حسب الإيميل أو rider كافتراضي)
    const userRole = user.role || (user.giu_email.includes('admin') ? 'admin' : 'rider');

    const token = jwt.sign(
      { 
        rider_id: user.rider_id, 
        giu_email: user.giu_email,
        role: userRole // <-- إضافة الـ role للـ JWT Payload
      },
      process.env.JWT_SECRET || 'supersecretkey',
      { expiresIn: '1d' }
    );

    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        rider_id: user.rider_id,
        giu_email: user.giu_email,
        role: userRole,
        email_verified: user.email_verified,
        referral_code: user.referral_code
      }
    });
  } catch (err) {
    console.error('LOGIN ERROR:', err);
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
};
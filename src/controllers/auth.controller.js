const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto'); // مكتبة مبنية في Node.js لتوليد كود عشوائي

// POST /auth/register
exports.register = async (req, res) => {
  try {
    const { email, giu_email, password } = req.body;
    const userEmail = giu_email || email;

    if (!userEmail || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Email (or giu_email) and password are required' 
      });
    }

    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // توليد referral_code فريد وعشوائي للراكب الجديد
    const referral_code = 'REF-' + crypto.randomBytes(4).toString('hex').toUpperCase();

    const queryText = `
      INSERT INTO riders (giu_email, password_hash, referral_code)
      VALUES ($1, $2, $3)
      RETURNING rider_id, giu_email, email_verified, referral_code;
    `;
    const values = [userEmail, password_hash, referral_code];
    
    const result = await pool.query(queryText, values);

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
    const userEmail = giu_email || email;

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

    const token = jwt.sign(
      { rider_id: user.rider_id, giu_email: user.giu_email },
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
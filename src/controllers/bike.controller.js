const db = require('../config/db');
const QRCode = require('qrcode');

// GET /api/bikes - عرض كل العجل مع دعم الـ Filters (?status=available&dock_id=1)
exports.getAllBikes = async (req, res, next) => {
  try {
    const { status, dock_id } = req.query;
    let query = 'SELECT * FROM bikes WHERE 1=1';
    const params = [];

    if (status) {
      params.push(status);
      query += ` AND bike_status = $${params.length}`;
    }

    if (dock_id) {
      params.push(dock_id);
      query += ` AND dock_id = $${params.length}`;
    }

    query += ' ORDER BY bike_id ASC';

    const result = await db.query(query, params);

    res.json({
      success: true,
      count: result.rows.length,
      bikes: result.rows
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/bikes - إضافة عجلة جديدة وتوليد الـ QR Code (Admin Only)
exports.createBike = async (req, res, next) => {
  try {
    const { dock_id, latitude, longitude } = req.body;

    // Validation Guard: رفض الطلب إذا لم يتم تحديد dock_id
    if (!dock_id) {
      return res.status(400).json({
        success: false,
        message: 'dock_id is required to create a bike'
      });
    }

    const qr_code_text = `PEDALUP-BIKE-${Date.now()}`;

    // توليد صورة الـ QR Code بصيغة Base64 Data URL
    const qrImageBase64 = await QRCode.toDataURL(qr_code_text);

    // 1. إضافة العجلة في جدول bikes
    const bikeResult = await db.query(
      `INSERT INTO bikes (dock_id, qr_code, bike_status, latitude, longitude)
       VALUES ($1, $2, 'available', $3, $4)
       RETURNING *`,
      [dock_id, qr_code_text, latitude || null, longitude || null]
    );

    const newBike = bikeResult.rows[0];

    // 2. التأكد من وجود جدول qr_codes وإضافة الكود المولد فيه
    await db.query(`
      CREATE TABLE IF NOT EXISTS qr_codes (
        qr_id SERIAL PRIMARY KEY,
        bike_id INT REFERENCES bikes(bike_id) ON DELETE CASCADE,
        qr_code_text VARCHAR(255) NOT NULL,
        qr_image_data TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const qrResult = await db.query(
      `INSERT INTO qr_codes (bike_id, qr_code_text, qr_image_data)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [newBike.bike_id, qr_code_text, qrImageBase64]
    );

    res.status(201).json({
      success: true,
      message: 'Bike added and QR code generated successfully',
      bike: newBike,
      qr_code: qrResult.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/bikes/:id/status - تغيير حالة العجلة (Admin Only)
exports.updateBikeStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = ['available', 'in_use', 'maintenance', 'out_of_service'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${allowedStatuses.join(', ')}`
      });
    }

    const result = await db.query(
      `UPDATE bikes 
       SET bike_status = $1 
       WHERE bike_id = $2 
       RETURNING *`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bike not found'
      });
    }

    res.json({
      success: true,
      message: 'Bike status updated successfully',
      bike: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/bikes/:id/unlock - فك قفل العجلة وبدء رحلة (Full Transaction)
exports.unlockBike = async (req, res, next) => {
  let client;
  try {
    client = await db.connect();

    const { id } = req.params; // bike_id
    const { qr_code, start_station_id } = req.body;
    const rider_id = req.user.rider_id;

    await client.query('BEGIN');

    // 1. التحقق من وجود رحلة نشطة حالياً للراكب (Second unlock check -> 409)
    const activeCheck = await client.query(
      "SELECT * FROM sessions WHERE rider_id = $1 AND session_status = 'active'",
      [rider_id]
    );

    if (activeCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Rider already has an active rental'
      });
    }

    // 2. قفل العجلة وتحديد بياناتها باستعلام FOR UPDATE (Check Availability -> 409)
    const bikeCheck = await client.query(
      'SELECT * FROM bikes WHERE bike_id = $1 FOR UPDATE',
      [id]
    );

    if (bikeCheck.rows.length === 0 || bikeCheck.rows[0].bike_status !== 'available') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Bike is not available for rent'
      });
    }

    const bike = bikeCheck.rows[0];

    // 3. مطابقة كود الـ QR (Fake QR check -> 400)
    if (!qr_code || bike.qr_code !== qr_code) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing QR code'
      });
    }

    // 4. تحديد pricing_rule_id و start_station_id
    const pricingRes = await client.query('SELECT pricing_rule_id FROM pricing_rules LIMIT 1');
    const pricing_rule_id = pricingRes.rows.length > 0 ? pricingRes.rows[0].pricing_rule_id : 1;
    const station_id = start_station_id || bike.dock_id || 1;

    // 5. تحديث حالة العجلة إلى in_use
    await client.query(
      "UPDATE bikes SET bike_status = 'in_use', dock_id = NULL WHERE bike_id = $1",
      [id]
    );

    // 6. إضافة سجل الرحلة في جدول sessions
    const sessionRes = await client.query(
      `INSERT INTO sessions (rider_id, bike_id, start_station_id, pricing_rule_id, session_status, start_time)
       VALUES ($1, $2, $3, $4, 'active', NOW())
       RETURNING *`,
      [rider_id, id, station_id, pricing_rule_id]
    );

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: 'Bike unlocked successfully and trip started',
      session: sessionRes.rows[0]
    });
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    next(err);
  } finally {
    if (client) client.release();
  }
};

// GET /api/bikes/:id/lock-status - قراءة حالة قفل العجلة للجهاز (Device)
exports.getLockStatus = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      'SELECT bike_id, bike_status, qr_code FROM bikes WHERE bike_id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bike not found'
      });
    }

    const bike = result.rows[0];
    const isLocked = bike.bike_status !== 'in_use';

    res.json({
      success: true,
      bike_id: bike.bike_id,
      bike_status: bike.bike_status,
      is_locked: isLocked
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/bikes/:id/location - تحديث موقع العجلة من الجهاز (Device)
exports.updateBikeLocation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { latitude, longitude } = req.body;

    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both latitude and longitude'
      });
    }

    const result = await db.query(
      `UPDATE bikes 
       SET latitude = $1, longitude = $2 
       WHERE bike_id = $3 
       RETURNING bike_id, latitude, longitude, bike_status`,
      [latitude, longitude, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bike not found'
      });
    }

    res.json({
      success: true,
      message: 'Location updated successfully',
      location: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/bikes/:id/location - جلب موقع العجلة الحالي لتطبيق الراكب (Rider app)
exports.getBikeLocation = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      'SELECT bike_id, latitude, longitude, bike_status FROM bikes WHERE bike_id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bike not found'
      });
    }

    res.json({
      success: true,
      location: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};
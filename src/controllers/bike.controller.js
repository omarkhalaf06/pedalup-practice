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
    const qr_code_text = `PEDALUP-BIKE-${Date.now()}`;

    // توليد صورة الـ QR Code بصيغة Base64 Data URL
    const qrImageBase64 = await QRCode.toDataURL(qr_code_text);

    // 1. إضافة العجلة في جدول bikes
    const bikeResult = await db.query(
      `INSERT INTO bikes (dock_id, qr_code, bike_status, latitude, longitude)
       VALUES ($1, $2, 'available', $3, $4)
       RETURNING *`,
      [dock_id || null, qr_code_text, latitude || null, longitude || null]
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

    const allowedStatuses = ['available', 'maintenance', 'rented', 'out_of_service'];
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
const db = require('../config/db');

// POST /api/reports - تقديم بلاغ جديد (Rider)
exports.createReport = async (req, res, next) => {
  try {
    const rider_id = req.user.rider_id;
    const { station_id, bike_id, description } = req.body;

    if (!description) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a description for the complaint'
      });
    }

    // توليد رقم مرجعي فريد للشكوى (مثل CMP-1717283921)
    const reference_number = 'CMP-' + Date.now();

    const result = await db.query(
      `INSERT INTO complaints (rider_id, station_id, bike_id, reference_number, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [rider_id, station_id || null, bike_id || null, reference_number, description]
    );

    res.status(201).json({
      success: true,
      message: 'Report submitted successfully',
      report: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/reports - عرض جميع البلاغات (Admin Only)
exports.getAllReports = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.complaint_id, c.rider_id, c.station_id, c.bike_id, c.reference_number, c.description, c.status, c.time_stamp,
              u.giu_email
       FROM complaints c
       LEFT JOIN riders u ON c.rider_id = u.rider_id
       ORDER BY c.time_stamp DESC`
    );

    res.json({
      success: true,
      count: result.rows.length,
      reports: result.rows
    });
  } catch (err) {
    next(err);
  }
};
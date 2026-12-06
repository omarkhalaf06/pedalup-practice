const db = require('../config/db');
const { calculateRideMetrics } = require('../utils/sustainability');

// POST /api/rentals/:id/end - إنهاء الرحلة (Transaction & 409 Full Check)
exports.endRental = async (req, res, next) => {
  let client;
  try {
    client = await db.connect();
    const { id } = req.params; // session_id / rental_id
    const { end_station_id } = req.body;
    const rider_id = req.user.rider_id;

    if (!end_station_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide end_station_id'
      });
    }

    await client.query('BEGIN');

    // 1. جلب الرحلة النشطة وقفل صفها
    const sessionRes = await client.query(
      `SELECT * FROM sessions 
       WHERE session_id = $1 AND rider_id = $2 AND session_status = 'active'
       FOR UPDATE`,
      [id, rider_id]
    );

    if (sessionRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'Active rental session not found'
      });
    }

    const session = sessionRes.rows[0];

    // 2. فحص السعة المتاحة في محطة الوصول (409 if station is full)
    const stationRes = await client.query(
      `SELECT total_docks, docks_available FROM stations WHERE station_id = $1 FOR UPDATE`,
      [end_station_id]
    );

    if (stationRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'End station not found'
      });
    }

    const station = stationRes.rows[0];

    // لو مفيش مكان فاضي في المحطة
    if (station.docks_available <= 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Station is full, cannot dock bike here'
      });
    }

    // 3. حساب مدة الرحلة والمقاييس البيئية
    const startTime = new Date(session.start_time);
    const endTime = new Date();
    const durationMinutes = Math.max(1, Math.round((endTime - startTime) / (1000 * 60)));
    const metrics = calculateRideMetrics(durationMinutes);

    // 4. تحديث سجل الرحلة لـ completed
    const updatedSession = await client.query(
      `UPDATE sessions 
       SET end_station_id = $1, 
           end_time = $2, 
           session_status = 'completed'
       WHERE session_id = $3
       RETURNING *`,
      [end_station_id, endTime, id]
    );

    // 5. إرجاع العجلة لـ available
    await client.query(
      "UPDATE bikes SET bike_status = 'available', dock_id = NULL WHERE bike_id = $1",
      [session.bike_id]
    );

    // 6. خصم dock من المحطة لتحديث الأماكن المتاحة
    await client.query(
      "UPDATE stations SET docks_available = docks_available - 1 WHERE station_id = $1 AND docks_available > 0",
      [end_station_id]
    );

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: 'Rental ended successfully',
      session: updatedSession.rows[0],
      sustainability: metrics
    });
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    next(err);
  } finally {
    if (client) client.release();
  }
};

// GET /api/rentals/history - تاريخ رحلات الراكب
exports.getRideHistory = async (req, res, next) => {
  try {
    const rider_id = req.user.rider_id;

    const result = await db.query(
      `SELECT s.*, 
              st1.station_name as start_station_name, 
              st2.station_name as end_station_name
       FROM sessions s
       LEFT JOIN stations st1 ON s.start_station_id = st1.station_id
       LEFT JOIN stations st2 ON s.end_station_id = st2.station_id
       WHERE s.rider_id = $1
       ORDER BY s.start_time DESC`,
      [rider_id]
    );

    res.json({
      success: true,
      count: result.rows.length,
      history: result.rows
    });
  } catch (err) {
    next(err);
  }
};
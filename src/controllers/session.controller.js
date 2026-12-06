const db = require('../config/db');

// POST /api/sessions/start - بدء رحلة جديدة (Rider)
exports.startSession = async (req, res, next) => {
  const client = await db.connect();
  try {
    const rider_id = req.user.rider_id;
    const { bike_id, start_station_id } = req.body;

    if (!bike_id || !start_station_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide bike_id and start_station_id'
      });
    }

    await client.query('BEGIN');

    // 1. التأكد إن الراكب معندوش رحلة شغالة حالياً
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

    // 2. قفل صف العجلة والتأكد إنها available
    const bikeCheck = await client.query(
      'SELECT * FROM bikes WHERE bike_id = $1 FOR UPDATE',
      [bike_id]
    );

    if (bikeCheck.rows.length === 0 || bikeCheck.rows[0].bike_status !== 'available') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Bike is not available for rent'
      });
    }

    // 3. جلب pricing_rule_id
    const pricingRes = await client.query('SELECT pricing_rule_id FROM pricing_rules LIMIT 1');
    const pricing_rule_id = pricingRes.rows.length > 0 ? pricingRes.rows[0].pricing_rule_id : 1;

    // 4. تحديث حالة العجلة لـ in_use
    await client.query(
      "UPDATE bikes SET bike_status = 'in_use', dock_id = NULL WHERE bike_id = $1",
      [bike_id]
    );

    // 5. إنشاء سجل الرحلة
    const sessionResult = await client.query(
      `INSERT INTO sessions (rider_id, bike_id, start_station_id, pricing_rule_id, session_status, start_time)
       VALUES ($1, $2, $3, $4, 'active', NOW())
       RETURNING *`,
      [rider_id, bike_id, start_station_id, pricing_rule_id]
    );

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Ride started successfully',
      session: sessionResult.rows[0]
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// POST /api/sessions/end - إنهاء الرحلة الحالية (Rider)
exports.endSession = async (req, res, next) => {
  const client = await db.connect();
  try {
    const rider_id = req.user.rider_id;
    const { end_station_id, bike_id } = req.body;

    if (!end_station_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide end_station_id'
      });
    }

    await client.query('BEGIN');

    // التأكد إن محطة النهاية موجودة فعلاً
    const stationCheck = await client.query(
      'SELECT station_id FROM stations WHERE station_id = $1',
      [end_station_id]
    );

    if (stationCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'End station not found'
      });
    }

    // 1. البحث عن الرحلة النشطة للراكب
    const activeSession = await client.query(
      "SELECT * FROM sessions WHERE rider_id = $1 AND session_status = 'active' FOR UPDATE",
      [rider_id]
    );

    if (activeSession.rows.length > 0) {
      const session = activeSession.rows[0];

      // 2. تحديث سجل الرحلة لـ completed
      const updatedSession = await client.query(
        `UPDATE sessions
         SET end_station_id = $1, end_time = NOW(), session_status = 'completed'
         WHERE session_id = $2
         RETURNING *`,
        [end_station_id, session.session_id]
      );

      // 3. إعادة حالة العجلة لـ available مع dock_id = NULL لتجنب تعارض uq_bike_dock
      await client.query(
        "UPDATE bikes SET bike_status = 'available', dock_id = NULL WHERE bike_id = $1",
        [session.bike_id]
      );

      await client.query('COMMIT');

      return res.json({
        success: true,
        message: 'Ride ended successfully',
        session: updatedSession.rows[0]
      });
    }

    // لو مفيش رحلة active بس اتبعت bike_id، نرجّع حالة العجلة لـ available
    if (bike_id) {
      const bikeRes = await client.query(
        "UPDATE bikes SET bike_status = 'available', dock_id = NULL WHERE bike_id = $1 RETURNING *",
        [bike_id]
      );

      if (bikeRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: 'Bike not found'
        });
      }

      await client.query('COMMIT');

      return res.json({
        success: true,
        message: 'No active session found; bike status reset to available',
        bike: bikeRes.rows[0]
      });
    }

    await client.query('ROLLBACK');
    return res.status(404).json({
      success: false,
      message: 'No active ride found to end'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// GET /api/sessions/active - جلب الرحلة النشطة حالياً (Rider)
exports.getActiveSession = async (req, res, next) => {
  try {
    const rider_id = req.user.rider_id;

    const result = await db.query(
      `SELECT s.*, b.qr_code, st.station_name as start_station_name
       FROM sessions s
       JOIN bikes b ON s.bike_id = b.bike_id
       JOIN stations st ON s.start_station_id = st.station_id
       WHERE s.rider_id = $1 AND s.session_status = 'active'`,
      [rider_id]
    );

    if (result.rows.length === 0) {
      return res.json({
        success: true,
        active: false,
        message: 'No active session'
      });
    }

    res.json({
      success: true,
      active: true,
      session: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/sessions/history - عرض سجل الرحلات السابقة (Rider)
exports.getRideHistory = async (req, res, next) => {
  try {
    const rider_id = req.user.rider_id;

    const result = await db.query(
      `SELECT s.*, st1.station_name as start_station, st2.station_name as end_station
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
const db = require('../config/db');

// GET /api/admin/stats - إحصائيات النظام والأسطول (Admin Only)
exports.getFleetStats = async (req, res, next) => {
  try {
    const ridersRes = await db.query('SELECT COUNT(*) FROM riders');
    const stationsRes = await db.query('SELECT COUNT(*) FROM stations');
    const bikesRes = await db.query('SELECT COUNT(*) FROM bikes');
    const activeRidesRes = await db.query("SELECT COUNT(*) FROM sessions WHERE session_status = 'active'");
    const openComplaintsRes = await db.query("SELECT COUNT(*) FROM complaints WHERE status = 'open'");

    res.json({
      success: true,
      stats: {
        total_riders: parseInt(ridersRes.rows[0].count),
        total_stations: parseInt(stationsRes.rows[0].count),
        total_bikes: parseInt(bikesRes.rows[0].count),
        active_rides: parseInt(activeRidesRes.rows[0].count),
        open_complaints: parseInt(openComplaintsRes.rows[0].count)
      }
    });
  } catch (err) {
    next(err);
  }
};
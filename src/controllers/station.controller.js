const db = require('../config/db');

// 1. GET /stations - عرض كل المحطات والمقاعد والعجل المتاح
exports.getAllStations = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT station_id, station_name, station_type, latitude, longitude, total_docks, docks_available 
       FROM stations 
       ORDER BY station_id ASC`
    );

    res.json({
      success: true,
      count: result.rows.length,
      stations: result.rows
    });
  } catch (err) {
    console.error('Error in getAllStations:', err);
    res.status(500).json({ success: false, message: 'Server error fetching stations' });
  }
};

// 2. POST /stations - إضافة محطة جديدة (Admin Only)
exports.createStation = async (req, res) => {
  try {
    const { station_name, station_type, latitude, longitude, total_docks, docks_available } = req.body;

    if (!station_name || !station_type || latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Please provide station_name, station_type, latitude, and longitude'
      });
    }

    const result = await db.query(
      `INSERT INTO stations (station_name, station_type, latitude, longitude, total_docks, docks_available)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        station_name,
        station_type,
        latitude,
        longitude,
        total_docks || 0,
        docks_available || 0
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Station created successfully',
      station: result.rows[0]
    });
  } catch (err) {
    console.error('Error in createStation:', err);
    if (err.code === '23505') { // Unique constraint violation (اسم المحطة مكرر)
      return res.status(400).json({ success: false, message: 'Station name already exists' });
    }
    res.status(500).json({ success: false, message: 'Server error creating station' });
  }
};
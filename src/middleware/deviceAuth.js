// Verification of x-device-key header for IoT devices on bikes
module.exports = (req, res, next) => {
  const deviceKey = req.headers['x-device-key'];
  const validKey = process.env.DEVICE_SECRET_KEY || 'pedalup-device-secret-2026';

  if (!deviceKey || deviceKey !== validKey) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Invalid or missing x-device-key header'
    });
  }

  next();
};
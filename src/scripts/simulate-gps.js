const http = require('http');

const BIKE_ID = 1;
const DEVICE_KEY = process.env.DEVICE_SECRET_KEY || 'pedalup-device-secret-2026';
const SERVER_HOST = 'localhost';
const SERVER_PORT = 5000; // متظبط على بورت السيرفر بتاعك 5000

let currentLat = 30.023100;
let currentLng = 31.685400;

console.log(`🚀 Starting GPS Simulation for Bike ID #${BIKE_ID}...`);

setInterval(() => {
  currentLat += (Math.random() - 0.5) * 0.0005;
  currentLng += (Math.random() - 0.5) * 0.0005;

  const data = JSON.stringify({
    latitude: Number(currentLat.toFixed(6)),
    longitude: Number(currentLng.toFixed(6))
  });

  const options = {
    hostname: SERVER_HOST,
    port: SERVER_PORT,
    path: `/api/bikes/${BIKE_ID}/location`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-device-key': DEVICE_KEY,
      'Content-Length': data.length
    }
  };

  const req = http.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => {
      console.log(`[GPS UPDATE] Sent: (${currentLat.toFixed(6)}, ${currentLng.toFixed(6)}) | Status: ${res.statusCode}`);
    });
  });

  req.on('error', (err) => {
    console.error('❌ GPS Error:', err.message);
  });

  req.write(data);
  req.end();

}, 3000);
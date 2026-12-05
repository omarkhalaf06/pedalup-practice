const express = require('express');
const cors = require('cors');
const routes = require('./routes');
const HttpError = require('./utils/httpError');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(cors());
app.use(express.json());

// ربط كل مسارات الـ API بالـ Prefix /api
app.use('/api', routes);

// التعامل مع الأخطاء للمسارات غير الموجودة 404
app.use((req, res, next) => {
  next(new HttpError(`Cannot find ${req.originalUrl} on this server`, 404));
});

// الـ Error Handler المركزي للمشروع
app.use(errorHandler);

module.exports = app;
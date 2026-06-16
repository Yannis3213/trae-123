require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8006;

const corsOptions = {
  origin: process.env.CORS_ORIGIN || 'http://localhost:3006',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const db = require('./database/db');
db.init();

const authRoutes = require('./routes/auth');
const appointmentRoutes = require('./routes/appointments');
const attachmentRoutes = require('./routes/attachments');
const recordRoutes = require('./routes/records');
const auditRoutes = require('./routes/audit');
const exceptionRoutes = require('./routes/exceptions');

app.use('/api/auth', authRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/attachments', attachmentRoutes);
app.use('/api/records', recordRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/exceptions', exceptionRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '二手车交易平台-月底集中处理看车预约单系统 运行正常' });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`🚀 后端服务运行在 http://localhost:${PORT}`);
  console.log(`📦 数据库: ${process.env.DB_PATH}`);
});

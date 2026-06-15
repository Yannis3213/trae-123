const express = require('express');
const cors = require('cors');
const path = require('path');
const initDatabase = require('./db/init');

const PORT = 8009;
const FRONTEND_URL = 'http://localhost:3009';

const app = express();

const corsOptions = {
  origin: FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'x-username', 'x-role', 'Authorization']
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

initDatabase();

const authRoutes = require('./routes/auth');
const applicationRoutes = require('./routes/applications');
const attachmentModule = require('./routes/attachments');
const attachmentRoutes = attachmentModule.router;
const auditRoutes = require('./routes/audit');
const batchRoutes = require('./routes/batch');

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), port: PORT });
});

app.use('/api/auth', authRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/applications', attachmentRoutes);
app.use('/api/applications', auditRoutes);
app.use('/api/batch', batchRoutes);

app.use((err, req, res, next) => {
  console.error('Error:', err);
  if (err.name === 'ValidationError' || err.code) {
    return res.status(400).json({ error: err.message, code: err.code || 'VALIDATION_ERROR' });
  }
  res.status(500).json({ error: '服务器内部错误', code: 'INTERNAL_ERROR' });
});

app.use((req, res) => {
  res.status(404).json({ error: '接口不存在', code: 'NOT_FOUND' });
});

app.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  B2B授信申请系统后端服务已启动`);
  console.log(`  端口: ${PORT}`);
  console.log(`  前端地址: ${FRONTEND_URL}`);
  console.log(`  健康检查: http://localhost:${PORT}/api/health`);
  console.log(`========================================`);
});

module.exports = app;

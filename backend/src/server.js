const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db');

const authRoutes = require('./routes/auth');
const carePlanRoutes = require('./routes/carePlans');
const appealModule = require('./routes/appeals');
const appealRoutes = appealModule.router || appealModule;

const app = express();
const PORT = 8001;

const CORS_WHITELIST = [
  'http://localhost:3001',
  'http://127.0.0.1:3001',
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || CORS_WHITELIST.includes(origin) || origin.startsWith('http://localhost:')) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: '养老护理院-历史记录追溯护理计划单系统-后端' });
});

app.use('/api/auth', authRoutes);
app.use('/api/care-plans', carePlanRoutes);
app.use('/api/appeals', appealRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

async function startServer() {
  await initDb();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 养老护理院-历史记录追溯护理计划单系统 后端服务启动成功`);
    console.log(`📍 服务地址: http://localhost:${PORT}`);
    console.log(`📋 API 前缀: /api`);
    console.log(`🔓 CORS 白名单: ${CORS_WHITELIST.join(', ')}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

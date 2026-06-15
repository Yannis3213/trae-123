const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const config = require('./config');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');

const app = express();

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
  console.log('创建数据目录:', dataDir);
}

app.use(cors({
  origin: config.CORS_ORIGIN,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use((req, res, next) => {
  const now = new Date().toLocaleString('zh-CN');
  console.log(`[${now}] ${req.method} ${req.path} - ${req.ip}`);
  next();
});

app.get('/api/health', (req, res) => {
  res.json({
    code: 200,
    data: {
      status: 'ok',
      timestamp: new Date().toLocaleString('zh-CN'),
      version: '1.0.0',
      frontendPort: 3009,
      backendPort: config.PORT
    }
  });
});

app.get('/api/config', (req, res) => {
  res.json({
    code: 200,
    data: {
      roles: config.ROLES,
      statuses: config.STATUS,
      statusText: config.STATUS_TEXT,
      requiredEvidence: config.REQUIRED_EVIDENCE
    }
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
});

app.use((req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在: ' + req.path });
});

app.listen(config.PORT, () => {
  console.log('========================================');
  console.log('宠物医院住院护理单审批系统 - 后端服务');
  console.log('========================================');
  console.log(`后端监听端口: ${config.PORT}`);
  console.log(`前端CORS来源: ${config.CORS_ORIGIN}`);
  console.log(`数据库路径: ${path.join(dataDir, 'pet_care.db')}`);
  console.log(`启动时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log('');
  console.log('健康检查: http://localhost:' + config.PORT + '/api/health');
  console.log('========================================');
});

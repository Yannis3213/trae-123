const express = require('express');
const morgan = require('morgan');
const config = require('./config/config');
const corsMiddleware = require('./middleware/cors');
const authenticateToken = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const recordRoutes = require('./routes/records');
const exceptionReasonRoutes = require('./routes/exceptionReasons');
const dashboardRoutes = require('./routes/dashboard');

const app = express();

app.use(corsMiddleware);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined'));

app.use('/api/auth', authRoutes);
app.use('/api/auth/profile', authenticateToken, authRoutes);

app.use('/api/records', authenticateToken, recordRoutes);
app.use('/api/exception-reasons', authenticateToken, exceptionReasonRoutes);
app.use('/api/dashboard', authenticateToken, dashboardRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    code: 200,
    message: '服务运行正常',
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    }
  });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      code: 403,
      message: '跨域请求被拒绝'
    });
  }
  
  res.status(500).json({
    code: 500,
    message: '服务器内部错误',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

app.use((req, res) => {
  res.status(404).json({
    code: 404,
    message: '接口不存在'
  });
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`眼科诊所检查记录系统后端服务已启动`);
  console.log(`服务地址: http://0.0.0.0:${config.port}`);
  console.log(`允许的CORS源: ${config.corsWhitelist.join(', ')}`);
});

process.on('SIGTERM', () => {
  console.log('收到SIGTERM信号，正在关闭服务器...');
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('收到SIGINT信号，正在关闭服务器...');
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

module.exports = app;

const express = require('express');
const cors = require('cors');
const { initDatabase } = require('./db');

const userRoutes = require('./routes/users');
const settlementRoutes = require('./routes/settlements');
const batchRoutes = require('./routes/batches');

const app = express();
const PORT = 8003;

app.use(cors({
  origin: 'http://localhost:3003',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '外贸公司-批量导入后校验收汇记录系统 - 后端服务运行中' });
});

app.use('/api', userRoutes);
app.use('/api', settlementRoutes);
app.use('/api', batchRoutes);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: '服务器内部错误' });
});

async function startServer() {
  await initDatabase();

  app.listen(PORT, () => {
    console.log(`
    ╔══════════════════════════════════════════════════════════╗
    ║  外贸公司-批量导入后校验收汇记录系统 - 后端服务           ║
    ║  服务地址: http://localhost:8003                         ║
    ║  API 前缀: /api                                          ║
    ╚══════════════════════════════════════════════════════════╝
    `);
  });
}

startServer().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});

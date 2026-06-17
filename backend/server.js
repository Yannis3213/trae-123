const express = require('express');
const cors = require('cors');
const { initDatabase } = require('./db/init');

const authRoutes = require('./routes/auth');
const complaintRoutes = require('./routes/complaints');
const ledgerRoutes = require('./routes/ledger');

const app = express();
const PORT = 8008;

const corsOptions = {
  origin: 'http://localhost:3008',
  credentials: true,
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

initDatabase();

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '客诉整改单系统后端服务运行正常' });
});

app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/ledger', ledgerRoutes);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`CORS 白名单: http://localhost:3008`);
  console.log(`API 基址: http://localhost:${PORT}/api`);
});

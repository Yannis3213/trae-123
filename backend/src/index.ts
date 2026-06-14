import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { CONFIG } from './config/index.js';
import authRoutes from './routes/auth.routes.js';
import orderRoutes from './routes/order.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors({
  origin: CONFIG.CORS_ORIGIN,
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, '../../uploads')));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      port: CONFIG.PORT,
      corsOrigin: CONFIG.CORS_ORIGIN,
    },
    message: '服务运行正常',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      type: 'DATA_CONFLICT',
      message: '接口不存在',
    },
  });
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    error: {
      type: 'DATA_CONFLICT',
      message: err.message || '服务器内部错误',
    },
  });
});

app.listen(CONFIG.PORT, () => {
  console.log(`🚀 后端服务已启动: http://localhost:${CONFIG.PORT}`);
  console.log(`🔒 CORS 白名单: ${CONFIG.CORS_ORIGIN}`);
  console.log(`📁 数据库路径: ${CONFIG.DB_PATH}`);
});

export default app;

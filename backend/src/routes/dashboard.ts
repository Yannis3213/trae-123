import { Hono } from 'hono';
import { OrderService } from '../services/order-service.js';
import { authMiddleware } from '../middleware/auth.js';
import { ApiResponse } from '../types.js';

const dashboard = new Hono();
const orderService = new OrderService();

dashboard.use('*', authMiddleware());

dashboard.get('/stats', async (c) => {
  const auth = c.get('auth');
  const stats = orderService.getDashboardStats();

  return c.json<ApiResponse<any>>({
    success: true,
    data: stats,
    message: '',
    currentRole: auth.role,
  });
});

dashboard.get('/warnings', async (c) => {
  const auth = c.get('auth');
  const warnings = orderService.getWarnings();

  const grouped = {
    normal: warnings.filter(w => w.level === 'normal'),
    approaching: warnings.filter(w => w.level === 'approaching'),
    overdue: warnings.filter(w => w.level === 'overdue'),
  };

  return c.json<ApiResponse<any>>({
    success: true,
    data: {
      all: warnings,
      grouped,
    },
    message: '',
    currentRole: auth.role,
  });
});

dashboard.get('/recent-logs', async (c) => {
  const auth = c.get('auth');
  const limit = parseInt(c.req.query('limit') || '20');
  const logs = orderService.getRecentLogs(limit);

  return c.json<ApiResponse<any>>({
    success: true,
    data: logs,
    message: '',
    currentRole: auth.role,
  });
});

export default dashboard;

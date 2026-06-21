const Router = require('koa-router');
const { query, queryOne } = require('../db/database');

const router = new Router({ prefix: '/api/logs' });

router.get('/operation', async (ctx) => {
  const { order_id, order_no, operator, operation_type, page = 1, pageSize = 20 } = ctx.query;
  const offset = (page - 1) * pageSize;

  let whereClauses = [];
  let params = [];

  if (order_id) {
    whereClauses.push('order_id = ?');
    params.push(order_id);
  }
  if (order_no) {
    whereClauses.push('order_no LIKE ?');
    params.push(`%${order_no}%`);
  }
  if (operator) {
    whereClauses.push('operator LIKE ?');
    params.push(`%${operator}%`);
  }
  if (operation_type) {
    whereClauses.push('operation_type = ?');
    params.push(operation_type);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countResult = queryOne(`SELECT COUNT(*) as total FROM operation_logs ${whereSql}`, params);
  const total = countResult ? countResult.total : 0;

  const list = query(
    `SELECT * FROM operation_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, parseInt(pageSize), offset]
  );

  ctx.body = {
    success: true,
    data: {
      list,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

router.get('/audit', async (ctx) => {
  const { order_id, appeal_id, page = 1, pageSize = 20 } = ctx.query;
  const offset = (page - 1) * pageSize;

  let whereClauses = [];
  let params = [];

  if (order_id) {
    whereClauses.push('order_id = ?');
    params.push(order_id);
  }
  if (appeal_id) {
    whereClauses.push('appeal_id = ?');
    params.push(appeal_id);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countResult = queryOne(`SELECT COUNT(*) as total FROM appeal_logs ${whereSql}`, params);
  const total = countResult ? countResult.total : 0;

  const list = query(
    `SELECT * FROM appeal_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, parseInt(pageSize), offset]
  );

  ctx.body = {
    success: true,
    data: {
      list,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

router.get('/stats', async (ctx) => {
  const orderCountResult = queryOne('SELECT COUNT(*) as count FROM orders');
  const orderCount = orderCountResult ? orderCountResult.count : 0;

  const statusStats = query('SELECT status, COUNT(*) as count FROM orders GROUP BY status');
  const typeStats = query('SELECT record_type, COUNT(*) as count FROM orders GROUP BY record_type');
  const appealStats = query('SELECT status, COUNT(*) as count FROM appeals GROUP BY status');
  const recentLogs = query('SELECT * FROM operation_logs ORDER BY created_at DESC LIMIT 10');

  ctx.body = {
    success: true,
    data: {
      orderCount,
      statusStats,
      typeStats,
      appealStats,
      recentLogs
    }
  };
});

module.exports = router;

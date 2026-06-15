const Router = require('koa-router');
const db = require('../database/db');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');

const router = new Router({ prefix: '/api/audit' });

router.get('/logs', authMiddleware, async (ctx) => {
  const { 
    page = 1, 
    pageSize = 20, 
    orderId, 
    orderNo, 
    operator, 
    action,
    startTime,
    endTime
  } = ctx.query;

  let where = [];
  let params = [];

  if (orderId) {
    where.push('order_id = ?');
    params.push(orderId);
  }

  if (orderNo) {
    where.push('order_no LIKE ?');
    params.push(`%${orderNo}%`);
  }

  if (operator) {
    where.push('operator LIKE ?');
    params.push(`%${operator}%`);
  }

  if (action) {
    where.push('action LIKE ?');
    params.push(`%${action}%`);
  }

  if (startTime) {
    where.push('operation_time >= ?');
    params.push(startTime);
  }

  if (endTime) {
    where.push('operation_time <= ?');
    params.push(endTime);
  }

  const whereSql = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) as total FROM audit_logs ${whereSql}`).get(...params).total;

  const offset = (page - 1) * pageSize;
  const list = db.prepare(`
    SELECT * FROM audit_logs
    ${whereSql}
    ORDER BY operation_time DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(pageSize), offset);

  ctx.body = {
    code: 200,
    data: {
      list,
      total,
      page: Number(page),
      pageSize: Number(pageSize)
    }
  };
});

router.get('/exceptions', authMiddleware, async (ctx) => {
  const { 
    page = 1, 
    pageSize = 20, 
    orderId, 
    orderNo, 
    exceptionType, 
    resolved,
    startTime,
    endTime
  } = ctx.query;

  let where = [];
  let params = [];

  if (orderId) {
    where.push('order_id = ?');
    params.push(orderId);
  }

  if (orderNo) {
    where.push('order_no LIKE ?');
    params.push(`%${orderNo}%`);
  }

  if (exceptionType) {
    where.push('exception_type = ?');
    params.push(exceptionType);
  }

  if (resolved !== undefined) {
    where.push('resolved = ?');
    params.push(resolved === 'true' ? 1 : 0);
  }

  if (startTime) {
    where.push('created_at >= ?');
    params.push(startTime);
  }

  if (endTime) {
    where.push('created_at <= ?');
    params.push(endTime);
  }

  const whereSql = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) as total FROM exception_logs ${whereSql}`).get(...params).total;

  const offset = (page - 1) * pageSize;
  const list = db.prepare(`
    SELECT * FROM exception_logs
    ${whereSql}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(pageSize), offset);

  ctx.body = {
    code: 200,
    data: {
      list,
      total,
      page: Number(page),
      pageSize: Number(pageSize)
    }
  };
});

router.post('/exceptions/:id/resolve', authMiddleware, roleMiddleware('manager', 'supervisor'), async (ctx) => {
  const { id } = ctx.params;
  const user = ctx.state.user;
  const { resolution } = ctx.request.body;

  const exception = db.prepare('SELECT * FROM exception_logs WHERE id = ?').get(id);
  
  if (!exception) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '异常记录不存在' };
    return;
  }

  db.prepare(`
    UPDATE exception_logs 
    SET resolved = 1, resolved_at = datetime('now', 'localtime'), resolved_by = ?
    WHERE id = ?
  `).run(user.realName, id);

  if (exception.order_id) {
    db.prepare(`
      INSERT INTO audit_logs 
      (order_id, order_no, action, operator, operator_role, audit_remark)
      VALUES (?, ?, '处理异常', ?, ?, ?)
    `).run(exception.order_id, exception.order_no, user.realName, user.role, resolution || '异常已处理');
  }

  ctx.body = {
    code: 200,
    message: '异常已处理'
  };
});

router.get('/stats', authMiddleware, async (ctx) => {
  const unresolvedCount = db.prepare(`
    SELECT COUNT(*) as count FROM exception_logs WHERE resolved = 0
  `).get().count;

  const todayCount = db.prepare(`
    SELECT COUNT(*) as count FROM audit_logs 
    WHERE DATE(operation_time) = DATE('now', 'localtime')
  `).get().count;

  const typeStats = db.prepare(`
    SELECT exception_type, COUNT(*) as count 
    FROM exception_logs 
    GROUP BY exception_type
  `).all();

  ctx.body = {
    code: 200,
    data: {
      unresolvedExceptionCount: unresolvedCount,
      todayAuditCount: todayCount,
      exceptionTypeStats: typeStats
    }
  };
});

module.exports = router;

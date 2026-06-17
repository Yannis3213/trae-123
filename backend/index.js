const { Hono } = require('hono');
const { cors } = require('hono/cors');
const { logger } = require('hono/logger');
const { serve } = require('@hono/node-server');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { initTables, getDb } = require('./db');

initTables();
const db = getDb();
const JWT_SECRET = 'cross-border-ecommerce-plan-secret-key-2024';

const app = new Hono();

app.use(logger());
app.use('*', cors({
  origin: ['http://localhost:3008'],
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true
}));

function authMiddleware(c, next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: '未登录或登录已过期' }, 401);
  }
  try {
    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET);
    c.set('user', decoded);
    return next();
  } catch (e) {
    return c.json({ error: 'Token 无效' }, 401);
  }
}

function syncMonthlyQueue(orderId, currentHandlerId, status) {
  const handler = db.prepare('SELECT name FROM users WHERE id = ?').get(currentHandlerId);
  if (handler) {
    db.prepare('UPDATE monthly_queue SET responsible_id = ?, responsible_name = ?, status = ? WHERE order_id = ?')
      .run(currentHandlerId, handler.name, status, orderId);
  }
}

function resolveHandlerTransition(currentStatus, newStatus, userId, order, explicitNextHandlerId) {
  let currentHandlerId, nextHandlerId;

  if (newStatus === '已接单') {
    currentHandlerId = userId;
    nextHandlerId = explicitNextHandlerId || order.shop_owner_id || null;
  } else if (newStatus === '验收通过') {
    currentHandlerId = userId;
    nextHandlerId = explicitNextHandlerId || null;
  } else if (newStatus === '待接单') {
    currentHandlerId = order.operator_id || userId;
    nextHandlerId = explicitNextHandlerId || order.shop_owner_id || null;
  } else {
    currentHandlerId = userId;
    nextHandlerId = explicitNextHandlerId || null;
  }

  return { currentHandlerId, nextHandlerId };
}

app.get('/api/health', (c) => c.json({ status: 'ok', time: new Date().toISOString() }));

app.post('/api/auth/login', async (c) => {
  const body = await c.req.json();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(body.username);
  if (!user || !bcrypt.compareSync(body.password, user.password)) {
    return c.json({ error: '用户名或密码错误' }, 401);
  }
  const token = jwt.sign(
    { id: user.id, username: user.username, name: user.name, role: user.role, department: user.department },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
  return c.json({
    token,
    user: { id: user.id, username: user.username, name: user.name, role: user.role, department: user.department }
  });
});

app.use('/api/*', async (c, next) => {
  if (c.req.path === '/api/auth/login' || c.req.path === '/api/health') return next();
  return authMiddleware(c, next);
});

app.get('/api/users', (c) => {
  const users = db.prepare('SELECT id, username, name, role, department, created_at FROM users').all();
  return c.json(users);
});

app.get('/api/users/handlers', (c) => {
  const handlers = db.prepare(`
    SELECT id, name, role, department FROM users 
    WHERE role IN ('operator', 'shop_owner', 'warehouse_owner', 'register')
  `).all();
  return c.json(handlers);
});

app.get('/api/plan-orders', (c) => {
  const { status, business_line, keyword, warning_level, is_overdue, is_returned } = c.req.query();
  let sql = `SELECT po.*, 
    u1.name as current_handler_name, u2.name as next_handler_name,
    u3.name as shop_owner_name, u4.name as warehouse_owner_name,
    u5.name as operator_name, u6.name as register_name
    FROM plan_orders po
    LEFT JOIN users u1 ON po.current_handler_id = u1.id
    LEFT JOIN users u2 ON po.next_handler_id = u2.id
    LEFT JOIN users u3 ON po.shop_owner_id = u3.id
    LEFT JOIN users u4 ON po.warehouse_owner_id = u4.id
    LEFT JOIN users u5 ON po.operator_id = u5.id
    LEFT JOIN users u6 ON po.register_id = u6.id
    WHERE 1=1`;
  const params = [];
  if (status) { sql += ' AND po.status = ?'; params.push(status); }
  if (business_line) { sql += ' AND po.business_line = ?'; params.push(business_line); }
  if (warning_level) { sql += ' AND po.warning_level = ?'; params.push(warning_level); }
  if (is_overdue !== undefined) { sql += ' AND po.is_overdue = ?'; params.push(Number(is_overdue)); }
  if (is_returned !== undefined) { sql += ' AND po.is_returned = ?'; params.push(Number(is_returned)); }
  if (keyword) { sql += ' AND (po.title LIKE ? OR po.order_no LIKE ?)'; params.push(`%${keyword}%`, `%${keyword}%`); }
  sql += ' ORDER BY po.created_at DESC';
  const list = db.prepare(sql).all(...params);
  const stats = db.prepare(`SELECT status, COUNT(*) as cnt FROM plan_orders GROUP BY status`).all();
  const businessStats = db.prepare(`SELECT business_line, COUNT(*) as cnt FROM plan_orders GROUP BY business_line`).all();
  return c.json({ list, stats, businessStats });
});

app.get('/api/plan-orders/:id', (c) => {
  const id = c.req.param('id');
  const order = db.prepare(`
    SELECT po.*, 
      u1.name as current_handler_name, u2.name as next_handler_name,
      u3.name as shop_owner_name, u4.name as warehouse_owner_name,
      u5.name as operator_name, u6.name as register_name
    FROM plan_orders po
    LEFT JOIN users u1 ON po.current_handler_id = u1.id
    LEFT JOIN users u2 ON po.next_handler_id = u2.id
    LEFT JOIN users u3 ON po.shop_owner_id = u3.id
    LEFT JOIN users u4 ON po.warehouse_owner_id = u4.id
    LEFT JOIN users u5 ON po.operator_id = u5.id
    LEFT JOIN users u6 ON po.register_id = u6.id
    WHERE po.id = ?
  `).get(id);
  if (!order) return c.json({ error: '投放计划单不存在' }, 404);
  const tracks = db.prepare('SELECT * FROM order_tracks WHERE order_id = ? ORDER BY created_at DESC').all(id).map(t => {
    const m = t.remark && t.remark.match(/\| 下一处理人：(.+)$/);
    return { ...t, next_handler_name: m ? m[1] : null };
  });
  const attachments = db.prepare('SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC').all(id);
  const audits = db.prepare('SELECT * FROM audit_trails WHERE order_id = ? ORDER BY created_at DESC').all(id);
  return c.json({ ...order, tracks, attachments, audits });
});

app.post('/api/plan-orders', async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const monthStr = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const count = db.prepare('SELECT COUNT(*) as c FROM plan_orders').get().c;
  const orderNo = `PO${monthStr}${String(count + 1).padStart(4, '0')}`;

  const currentHandlerId = body.current_handler_id || null;
  const nextHandlerId = body.next_handler_id || null;

  const info = db.prepare(`INSERT INTO plan_orders 
    (order_no, title, business_line, amount, budget, status, 
     current_handler_id, next_handler_id, shop_owner_id, operator_id, register_id,
     evidence_status, deadline, warning_level, remark, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, '待接单', ?, ?, ?, ?, ?, '待提交', ?, '正常', ?, ?, ?)`).run(
    orderNo, body.title, body.business_line, body.amount || 0, body.budget || 0,
    currentHandlerId, nextHandlerId,
    body.shop_owner_id || null, body.operator_id || currentHandlerId, user.id,
    body.deadline || null, body.remark || null, now, now
  );

  const orderId = info.lastInsertRowid;
  db.prepare(`INSERT INTO order_tracks 
    (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark)
    VALUES (?, '创建投放计划单', null, '待接单', ?, ?, ?, ?)`).run(
    orderId, user.id, user.name, user.role, `创建投放计划单：${body.title}`
  );
  db.prepare(`INSERT INTO audit_trails (order_id, user_id, user_name, user_role, action, new_value) VALUES (?, ?, ?, ?, ?, ?)`).run(
    orderId, user.id, user.name, user.role, '创建投放计划单', orderNo
  );
  if (currentHandlerId) {
    const h = db.prepare('SELECT name FROM users WHERE id = ?').get(currentHandlerId);
    db.prepare(`INSERT INTO monthly_queue (order_id, responsible_id, responsible_name, deadline, warning_level, status, queue_month, sort_order) VALUES (?, ?, ?, ?, '正常', '待接单', ?, ?)`).run(
      orderId, currentHandlerId, h?.name || '', body.deadline || null, monthStr, count + 1
    );
  }
  return c.json({ id: orderId, order_no: orderNo });
});

app.put('/api/plan-orders/:id/status', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json();
  const { status, action, remark, evidence, abnormal_reason, next_handler_id, return_reason } = body;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  const order = db.prepare('SELECT * FROM plan_orders WHERE id = ?').get(id);
  if (!order) return c.json({ error: '投放计划单不存在' }, 404);

  const validStatuses = ['待接单', '已接单', '验收通过'];
  if (!validStatuses.includes(status)) {
    return c.json({ error: '状态只能是待接单、已接单、验收通过' }, 400);
  }

  if (user.role === 'warehouse_owner' && status === '验收通过') {
    return c.json({ error: '仓配主管不能替店铺负责人归档，验收通过需由店铺负责人操作' }, 403);
  }

  if (user.role === 'operator') {
    if (order.status === '待接单' && status !== '已接单') {
      return c.json({ error: '运营专员不能跳处理环节，需先接单' }, 403);
    }
    if (order.status === '已接单' && status === '验收通过') {
      return c.json({ error: '运营专员不能跳处理环节，验收通过需由店铺负责人操作' }, 403);
    }
  }

  const fromStatus = order.status;
  const { currentHandlerId, nextHandlerId } = resolveHandlerTransition(fromStatus, status, user.id, order, next_handler_id || null);

  db.prepare(`UPDATE plan_orders SET 
    status = ?, current_handler_id = ?, next_handler_id = ?, updated_at = ?,
    abnormal_reason = COALESCE(?, abnormal_reason), 
    return_reason = COALESCE(?, return_reason),
    is_returned = CASE WHEN ? = 1 THEN 1 ELSE is_returned END
    WHERE id = ?`).run(
    status, currentHandlerId, nextHandlerId, now,
    abnormal_reason || null, return_reason || null,
    action === '退回补正' ? 1 : 0, id
  );

  if (status === '已接单' || action === '接单') {
    db.prepare('UPDATE plan_orders SET operator_id = ?, updated_at = ? WHERE id = ?').run(user.id, now, id);
  }
  if (status === '验收通过') {
    db.prepare('UPDATE plan_orders SET shop_owner_id = ?, spent = budget, updated_at = ? WHERE id = ?').run(user.id, now, id);
  }
  if (evidence) {
    db.prepare('UPDATE plan_orders SET evidence_status = ?, updated_at = ? WHERE id = ?').run('已提交', now, id);
  }

  const nextHandlerName = nextHandlerId ? (db.prepare('SELECT name FROM users WHERE id = ?').get(nextHandlerId)?.name || '') : '';
  const currentHandlerName = db.prepare('SELECT name FROM users WHERE id = ?').get(currentHandlerId)?.name || user.name;

  db.prepare(`INSERT INTO order_tracks 
    (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, evidence, abnormal_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id, action || status, fromStatus, status, user.id, user.name, user.role,
    `${remark || ''}${nextHandlerName ? ' | 下一处理人：' + nextHandlerName : ''}`,
    evidence || '', abnormal_reason || ''
  );

  db.prepare(`INSERT INTO audit_trails (order_id, user_id, user_name, user_role, action, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    id, user.id, user.name, user.role,
    `${action || '状态变更为' + status}${nextHandlerName ? ' → ' + nextHandlerName : ''}`,
    fromStatus, status
  );

  syncMonthlyQueue(id, currentHandlerId, status);

  const updated = db.prepare(`SELECT po.*, u1.name as current_handler_name, u2.name as next_handler_name
    FROM plan_orders po
    LEFT JOIN users u1 ON po.current_handler_id = u1.id
    LEFT JOIN users u2 ON po.next_handler_id = u2.id
    WHERE po.id = ?`).get(id);

  return c.json({ success: true, status, order: updated });
});

app.put('/api/plan-orders/:id/return', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const order = db.prepare('SELECT * FROM plan_orders WHERE id = ?').get(id);
  if (!order) return c.json({ error: '投放计划单不存在' }, 404);

  if (order.status !== '已接单') {
    return c.json({ error: '仅已接单状态可退回补正' }, 400);
  }

  const fromStatus = order.status;
  const currentHandlerId = order.operator_id;
  const nextHandlerId = order.shop_owner_id;

  db.prepare(`UPDATE plan_orders SET 
    status = ?, current_handler_id = ?, next_handler_id = ?,
    is_returned = 1, return_reason = ?, updated_at = ? WHERE id = ?`).run(
    '待接单', currentHandlerId, nextHandlerId, body.reason || '', now, id
  );

  const operatorName = db.prepare('SELECT name FROM users WHERE id = ?').get(currentHandlerId)?.name || '';

  db.prepare(`INSERT INTO order_tracks 
    (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, abnormal_reason)
    VALUES (?, '退回补正', ?, '待接单', ?, ?, ?, ?, ?)`).run(
    id, fromStatus, user.id, user.name, user.role,
    `退回补正：${body.reason || ''}${operatorName ? ' | 退回至：' + operatorName : ''}`,
    body.reason || ''
  );

  db.prepare(`INSERT INTO audit_trails (order_id, user_id, user_name, user_role, action, old_value, new_value) VALUES (?, ?, ?, ?, '退回补正', ?, '待接单')`).run(
    id, user.id, user.name, user.role, fromStatus
  );

  syncMonthlyQueue(id, currentHandlerId, '待接单');

  const updated = db.prepare(`SELECT po.*, u1.name as current_handler_name, u2.name as next_handler_name
    FROM plan_orders po
    LEFT JOIN users u1 ON po.current_handler_id = u1.id
    LEFT JOIN users u2 ON po.next_handler_id = u2.id
    WHERE po.id = ?`).get(id);

  return c.json({ success: true, order: updated });
});

app.post('/api/plan-orders/batch', async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  const { ids, action, status, remark, next_handler_id } = body;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const batchNo = `BATCH${Date.now()}`;
  let successCount = 0;
  let failCount = 0;
  const failDetails = [];
  const successDetails = [];
  const validStatuses = ['待接单', '已接单', '验收通过'];

  for (const id of ids) {
    try {
      const order = db.prepare('SELECT * FROM plan_orders WHERE id = ?').get(id);
      if (!order) {
        failCount++;
        failDetails.push({ id, order_no: null, reason: '投放计划单不存在', operator_id: user.id, operator_name: user.name });
        continue;
      }
      if (status && !validStatuses.includes(status)) {
        failCount++;
        failDetails.push({ id, order_no: order.order_no, reason: '无效状态', operator_id: user.id, operator_name: user.name });
        continue;
      }
      if (user.role === 'warehouse_owner' && status === '验收通过') {
        failCount++;
        failDetails.push({ id, order_no: order.order_no, reason: '仓配主管不能归档', operator_id: user.id, operator_name: user.name });
        continue;
      }
      if (user.role === 'operator' && order.status === '待接单' && status && status !== '已接单') {
        failCount++;
        failDetails.push({ id, order_no: order.order_no, reason: '运营专员不能跳环节', operator_id: user.id, operator_name: user.name });
        continue;
      }
      if (user.role === 'operator' && order.status === '已接单' && status === '验收通过') {
        failCount++;
        failDetails.push({ id, order_no: order.order_no, reason: '运营专员不能验收通过', operator_id: user.id, operator_name: user.name });
        continue;
      }

      const fromStatus = order.status;
      const { currentHandlerId, nextHandlerId } = resolveHandlerTransition(fromStatus, status, user.id, order, next_handler_id || null);

      db.prepare(`UPDATE plan_orders SET status = ?, current_handler_id = ?, next_handler_id = ?, updated_at = ? WHERE id = ?`).run(
        status, currentHandlerId, nextHandlerId, now, id
      );

      if (status === '已接单') {
        db.prepare('UPDATE plan_orders SET operator_id = ?, updated_at = ? WHERE id = ?').run(user.id, now, id);
      }
      if (status === '验收通过') {
        db.prepare('UPDATE plan_orders SET shop_owner_id = ?, spent = budget, updated_at = ? WHERE id = ?').run(user.id, now, id);
      }

      const nextHandlerName = nextHandlerId ? (db.prepare('SELECT name FROM users WHERE id = ?').get(nextHandlerId)?.name || '') : '';

      db.prepare(`INSERT INTO order_tracks (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
        id, action || '批量处理', fromStatus, status, user.id, user.name, user.role,
        `${remark || ''}${nextHandlerName ? ' | 下一处理人：' + nextHandlerName : ''}`
      );

      db.prepare(`INSERT INTO audit_trails (order_id, user_id, user_name, user_role, action, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        id, user.id, user.name, user.role,
        `${action || '批量处理'}${nextHandlerName ? ' → ' + nextHandlerName : ''}`,
        fromStatus, status
      );

      syncMonthlyQueue(id, currentHandlerId, status);

      successCount++;
      successDetails.push({ id, order_no: order.order_no, from_status: fromStatus, to_status: status, current_handler_id: currentHandlerId, next_handler_id: nextHandlerId, next_handler_name: nextHandlerName });
    } catch (e) {
      failCount++;
      failDetails.push({ id, order_no: null, reason: e.message, operator_id: user.id, operator_name: user.name });
    }
  }

  db.prepare(`INSERT INTO batch_results (batch_no, operator_id, operator_name, total_count, success_count, fail_count, fail_details, action_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    batchNo, user.id, user.name, ids.length, successCount, failCount,
    JSON.stringify({ fail: failDetails, success: successDetails }),
    action || (status || '批量处理')
  );

  return c.json({ batch_no: batchNo, success: successCount, fail: failCount, fail_details: failDetails, success_details: successDetails });
});

app.get('/api/batch-results', (c) => {
  const list = db.prepare('SELECT * FROM batch_results ORDER BY created_at DESC LIMIT 50').all();
  return c.json(list.map(r => {
    let parsed = { fail: [], success: [] };
    try { parsed = JSON.parse(r.fail_details || '{}'); } catch (e) {}
    return { ...r, fail_details: parsed.fail || [], success_details: parsed.success || [] };
  }));
});

app.get('/api/plan-orders/:id/tracks', (c) => {
  const id = c.req.param('id');
  const tracks = db.prepare('SELECT * FROM order_tracks WHERE order_id = ? ORDER BY created_at DESC').all(id).map(t => {
    const m = t.remark && t.remark.match(/\| 下一处理人：(.+)$/);
    return { ...t, next_handler_name: m ? m[1] : null };
  });
  return c.json(tracks);
});

app.get('/api/plan-orders/:id/attachments', (c) => {
  const id = c.req.param('id');
  const attachments = db.prepare('SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC').all(id);
  return c.json(attachments);
});

app.get('/api/audit-trails', (c) => {
  const { order_id } = c.req.query();
  let sql = 'SELECT * FROM audit_trails WHERE 1=1';
  const params = [];
  if (order_id) { sql += ' AND order_id = ?'; params.push(order_id); }
  sql += ' ORDER BY created_at DESC LIMIT 200';
  const list = db.prepare(sql).all(...params);
  return c.json(list);
});

app.get('/api/monthly-queue', (c) => {
  const { month, warning_level, status } = c.req.query();
  let sql = `SELECT mq.*, po.order_no, po.title, po.business_line, po.amount, po.budget, po.spent,
    po.evidence_status, po.abnormal_reason, po.is_overdue, po.is_returned, po.return_reason, po.conflict_note,
    po.current_handler_id, u.name as current_handler_name, u2.name as next_handler_name,
    po.next_handler_id
    FROM monthly_queue mq
    LEFT JOIN plan_orders po ON mq.order_id = po.id
    LEFT JOIN users u ON po.current_handler_id = u.id
    LEFT JOIN users u2 ON po.next_handler_id = u2.id
    WHERE 1=1`;
  const params = [];
  if (month) { sql += ' AND mq.queue_month = ?'; params.push(month); }
  if (warning_level) { sql += ' AND mq.warning_level = ?'; params.push(warning_level); }
  if (status) { sql += ' AND mq.status = ?'; params.push(status); }
  sql += ' ORDER BY mq.warning_level DESC, mq.deadline ASC, mq.sort_order ASC';
  const list = db.prepare(sql).all(...params);
  return c.json(list);
});

app.get('/api/stats/dashboard', (c) => {
  const statusStats = db.prepare(`SELECT status, COUNT(*) as count FROM plan_orders GROUP BY status`).all();
  const businessStats = db.prepare(`SELECT business_line, COUNT(*) as count, SUM(amount) as total_amount, SUM(budget) as total_budget, SUM(spent) as total_spent FROM plan_orders GROUP BY business_line`).all();
  const warningStats = db.prepare(`SELECT warning_level, COUNT(*) as count FROM plan_orders GROUP BY warning_level`).all();
  const overdueStats = db.prepare(`SELECT is_overdue, COUNT(*) as count FROM plan_orders GROUP BY is_overdue`).all();
  const handlerStats = db.prepare(`SELECT u.name, u.role, COUNT(po.id) as count FROM users u LEFT JOIN plan_orders po ON u.id = po.current_handler_id WHERE u.role IN ('operator','shop_owner','warehouse_owner','register') GROUP BY u.id, u.name, u.role`).all();
  return c.json({ statusStats, businessStats, warningStats, overdueStats, handlerStats });
});

const PORT = 8008;
console.log(`跨境电商-月底集中处理投放计划单系统 后端服务启动: http://localhost:${PORT}`);
serve({ fetch: app.fetch, port: PORT });

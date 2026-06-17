import { Hono } from 'hono';
import { ensureDb, dbPrepare, saveDb } from './_db-helper.js';

export const orderRoutes = new Hono();

const VALID_STATUSES = ['待签收', '异常回传', '签收完成'];
const VALID_CATEGORIES = ['公共巡检', '隐患整改', '复查关闭'];

function getOperator(c) {
  return {
    username: c.req.header('X-Username') || 'system',
    role: c.req.header('X-Role') || 'customer_service',
    name: decodeURIComponent(c.req.header('X-Name') || '') || '系统用户'
  };
}

function addAuditTrail(db, orderId, action, fromStatus, toStatus, operator, remark, oldVersion, newVersion) {
  const s = dbPrepare(db, `
    INSERT INTO audit_trails (order_id, action, from_status, to_status, operator, operator_role, remark, old_version, new_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  s.run(orderId, action, fromStatus || null, toStatus || null,
    operator.username, operator.role, remark || null,
    oldVersion || null, newVersion || null);
  s.free();
}

function generateOrderNo() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `XJZG${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${rand}`;
}

orderRoutes.get('/', async (c) => {
  const { db } = await ensureDb();
  const { status, category, handler, keyword, page = '1', size = '20' } = c.req.query();
  const pageNum = parseInt(page) || 1;
  const pageSize = parseInt(size) || 20;
  const offset = (pageNum - 1) * pageSize;

  let where = [];
  let params = [];

  if (status && VALID_STATUSES.includes(status)) {
    where.push('status = ?');
    params.push(status);
  }
  if (category && VALID_CATEGORIES.includes(category)) {
    where.push('category = ?');
    params.push(category);
  }
  if (handler) {
    where.push('current_handler = ?');
    params.push(handler);
  }
  if (keyword) {
    where.push('(order_no LIKE ? OR title LIKE ? OR location LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const paramTotal = [...params];
  const paramList = [...params, pageSize, offset];

  const sTotal = dbPrepare(db, `SELECT COUNT(*) as c FROM inspection_orders ${whereClause}`);
  const total = sTotal.get(...paramTotal)?.c || 0;
  sTotal.free();

  const sList = dbPrepare(db, `SELECT * FROM inspection_orders ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`);
  const list = sList.all(...paramList);
  sList.free();

  return c.json({ code: 0, data: { list, total, page: pageNum, size: pageSize } });
});

orderRoutes.get('/queue/stats', async (c) => {
  const { db } = await ensureDb();
  const s1 = dbPrepare(db, `SELECT status, COUNT(*) as count FROM inspection_orders GROUP BY status`);
  const statusCounts = s1.all();
  s1.free();
  const s2 = dbPrepare(db, `SELECT category, COUNT(*) as count FROM inspection_orders GROUP BY category`);
  const categoryCounts = s2.all();
  s2.free();
  const s3 = dbPrepare(db, `SELECT COUNT(*) as c FROM inspection_orders`);
  const total = s3.get()?.c || 0;
  s3.free();
  return c.json({ code: 0, data: { total, statusCounts, categoryCounts } });
});

orderRoutes.get('/:id', async (c) => {
  const { db } = await ensureDb();
  const id = parseInt(c.req.param('id'));
  const s = dbPrepare(db, 'SELECT * FROM inspection_orders WHERE id = ?');
  const order = s.get(id);
  s.free();
  if (!order) return c.json({ code: 404, message: '巡检整改单不存在' }, 404);
  return c.json({ code: 0, data: order });
});

orderRoutes.post('/', async (c) => {
  const { db } = await ensureDb();
  const op = getOperator(c);
  if (op.role !== 'customer_service') {
    return c.json({ code: 403, message: '只有客服管家可以创建巡检整改单' }, 403);
  }
  const body = await c.req.json();
  const { title, description, location, category = '公共巡检', current_handler, evidence_summary, hidden_danger_summary, recheck_summary, audit_remark } = body;

  if (!title || !String(title).trim()) {
    return c.json({ code: 400, message: '整改单标题不能为空' }, 400);
  }
  if (category && !VALID_CATEGORIES.includes(category)) {
    return c.json({ code: 400, message: `类别必须是：${VALID_CATEGORIES.join('/')}` }, 400);
  }

  const order_no = generateOrderNo();
  const insert = dbPrepare(db, `
    INSERT INTO inspection_orders
    (order_no, title, description, location, category, status, current_handler, version, created_by, evidence_summary, hidden_danger_summary, recheck_summary, audit_remark)
    VALUES (?, ?, ?, ?, ?, '待签收', ?, 1, ?, ?, ?, ?, ?)
  `);
  const r = insert.run(
    order_no, title.trim(), description || null, location || null, category,
    current_handler || op.username, op.username,
    evidence_summary || null, hidden_danger_summary || null, recheck_summary || null, audit_remark || null
  );
  insert.free();
  const orderId = r.lastInsertRowid;

  addAuditTrail(db, orderId, '创建', null, '待签收', op, `创建巡检整改单 [${order_no}]`, null, 1);
  saveDb();

  const s = dbPrepare(db, 'SELECT * FROM inspection_orders WHERE id = ?');
  const order = s.get(orderId);
  s.free();
  return c.json({ code: 0, message: '创建成功', data: order });
});

orderRoutes.put('/:id/status', async (c) => {
  const { db } = await ensureDb();
  const op = getOperator(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();
  const { status, remark, version } = body;

  const s1 = dbPrepare(db, 'SELECT * FROM inspection_orders WHERE id = ?');
  const order = s1.get(id);
  s1.free();
  if (!order) return c.json({ code: 404, message: '巡检整改单不存在' }, 404);
  if (!VALID_STATUSES.includes(status)) {
    return c.json({ code: 400, message: `状态必须是：${VALID_STATUSES.join('/')}` }, 400);
  }
  if (version && order.version !== parseInt(version)) {
    return c.json({ code: 409, message: `旧版本冲突：当前版本 v${order.version}，提交版本 v${version}，请刷新后重试` }, 409);
  }

  const fromStatus = order.status;
  const transitions = {
    customer_service: { '待签收': ['待签收', '异常回传'] },
    maintenance_supervisor: { '待签收': ['异常回传', '签收完成'], '异常回传': ['异常回传', '签收完成'] },
    project_manager: { '异常回传': ['异常回传', '签收完成'], '签收完成': ['签收完成', '异常回传'] }
  };
  const allowed = transitions[op.role]?.[fromStatus] || [];
  if (!allowed.includes(status)) {
    const RN = { customer_service: '客服管家', maintenance_supervisor: '维修主管', project_manager: '项目经理' };
    const roleName = RN[op.role] || op.role;
    return c.json({ code: 403, message: `越权操作：${roleName} 无权将状态从 [${fromStatus}] 变更为 [${status}]` }, 403);
  }

  const newVersion = order.version + 1;
  const now = new Date().toISOString();
  const nextHandler = op.username;

  const up = dbPrepare(db, `
    UPDATE inspection_orders SET status = ?, current_handler = ?, version = ?, updated_at = ?, audit_remark = ? WHERE id = ?
  `);
  up.run(status, nextHandler, newVersion, now, remark || null, id);
  up.free();

  const action = status === fromStatus ? '更新' : '流转';
  addAuditTrail(db, id, action, fromStatus, status, op, remark || null, order.version, newVersion);
  saveDb();

  const s2 = dbPrepare(db, 'SELECT * FROM inspection_orders WHERE id = ?');
  const updated = s2.get(id);
  s2.free();
  return c.json({ code: 0, message: '状态更新成功', data: updated });
});

orderRoutes.put('/:id', async (c) => {
  const { db } = await ensureDb();
  const op = getOperator(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();
  const { title, description, location, category, evidence_summary, hidden_danger_summary, recheck_summary, version } = body;

  const s1 = dbPrepare(db, 'SELECT * FROM inspection_orders WHERE id = ?');
  const order = s1.get(id);
  s1.free();
  if (!order) return c.json({ code: 404, message: '巡检整改单不存在' }, 404);
  if (version && order.version !== parseInt(version)) {
    return c.json({ code: 409, message: `旧版本冲突：当前版本 v${order.version}，提交版本 v${version}，请刷新后重试` }, 409);
  }
  if (category && !VALID_CATEGORIES.includes(category)) {
    return c.json({ code: 400, message: `类别必须是：${VALID_CATEGORIES.join('/')}` }, 400);
  }

  const newVersion = order.version + 1;
  const now = new Date().toISOString();

  const up = dbPrepare(db, `
    UPDATE inspection_orders SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      location = COALESCE(?, location),
      category = COALESCE(?, category),
      evidence_summary = COALESCE(?, evidence_summary),
      hidden_danger_summary = COALESCE(?, hidden_danger_summary),
      recheck_summary = COALESCE(?, recheck_summary),
      current_handler = ?,
      version = ?,
      updated_at = ?,
      audit_remark = COALESCE(?, audit_remark)
    WHERE id = ?
  `);
  up.run(
    title ?? null, description ?? null, location ?? null, category ?? null,
    evidence_summary ?? null, hidden_danger_summary ?? null, recheck_summary ?? null,
    op.username, newVersion, now, null, id
  );
  up.free();

  addAuditTrail(db, id, '编辑', order.status, order.status, op, '修改巡检整改单信息', order.version, newVersion);
  saveDb();

  const s2 = dbPrepare(db, 'SELECT * FROM inspection_orders WHERE id = ?');
  const updated = s2.get(id);
  s2.free();
  return c.json({ code: 0, message: '更新成功', data: updated });
});

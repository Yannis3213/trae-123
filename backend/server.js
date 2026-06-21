const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { run, get, all, initSchema, dbPath } = require('./db');

const app = express();
const PORT = 8005;

app.use(cors({
  origin: ['http://localhost:3005', 'http://127.0.0.1:3005'],
  credentials: true,
}));
app.use(express.json());

const ROLE_PERMISSIONS = {
  registrar: { canCreate: true, canAmend: ['pending_assignment', 'correction_pending'], canViewOwnStore: true, canBatch: [] },
  supervisor: { canHandle: ['pending_assignment', 'transferred', 'handling'], canTransfer: true, canRejectToAmend: true, canViewAll: true, canBatch: ['approve', 'transfer'] },
  reviewer: { canAssign: ['pending_assignment'], canRevisit: ['handling', 'approved'], canArchive: ['revisit_completed'], canViewAll: true, canBatch: ['assign', 'archive', 'revisit'] },
  ops_supervisor: { canViewAll: true },
  store_manager: { canViewOwnStore: true },
};

const STATUS_LABEL = {
  pending_assignment: '待分派', transferred: '已转办', handling: '办理中', correction_pending: '待补正',
  approved: '已通过', revisit_completed: '已回访', archived: '已归档',
};

const ROLE_LABEL = {
  registrar: '补货登记员', supervisor: '补货审核主管', reviewer: '连锁复核负责人',
  ops_supervisor: '营运督导', store_manager: '门店店长',
};

function checkRole(requiredRoles) {
  return (req, res, next) => {
    const role = req.headers['x-user-role'];
    if (!role || !requiredRoles.includes(role)) return res.status(403).json({ error: '无权限执行此操作' });
    next();
  };
}

function getUserFromHeader(req) {
  return {
    id: req.headers['x-user-id'],
    role: req.headers['x-user-role'],
    name: req.headers['x-user-name'],
    storeId: req.headers['x-user-store-id'],
  };
}

function canViewAll(user) {
  return !!(ROLE_PERMISSIONS[user.role] && ROLE_PERMISSIONS[user.role].canViewAll);
}

function canViewStore(user, storeId) {
  if (canViewAll(user)) return true;
  const perms = ROLE_PERMISSIONS[user.role] || {};
  if (perms.canViewOwnStore && user.storeId) {
    return user.storeId === storeId;
  }
  if (user.role === 'registrar') return true;
  return false;
}

function filterOrdersByRole(orders, user) {
  if (canViewAll(user)) return orders;
  const perms = ROLE_PERMISSIONS[user.role] || {};
  if (user.role === 'registrar') {
    return orders.filter((o) => {
      return o.created_by === user.id || o.current_handler === user.id ||
        (perms.canViewOwnStore && user.storeId && o.store_id === user.storeId);
    });
  }
  if (perms.canViewOwnStore && user.storeId) {
    return orders.filter((o) => o.store_id === user.storeId);
  }
  return [];
}

function decorateOrder(o) {
  if (!o) return o;
  return {
    ...o,
    status_label: STATUS_LABEL[o.status] || o.status,
    handler_role_label: o.current_handler_role ? ROLE_LABEL[o.current_handler_role] : null,
    urgency_label: o.urgency === 'high' ? '紧急' : o.urgency === 'low' ? '普通' : '正常',
  };
}

async function canAccessOrder(user, orderId) {
  if (canViewAll(user)) return true;
  const order = await get('SELECT store_id, created_by, current_handler FROM replenishment_orders WHERE id = ?', [orderId]);
  if (!order) return false;
  const perms = ROLE_PERMISSIONS[user.role] || {};
  if (user.role === 'registrar') {
    return order.created_by === user.id || order.current_handler === user.id ||
      (perms.canViewOwnStore && user.storeId && order.store_id === user.storeId);
  }
  if (perms.canViewOwnStore && user.storeId) {
    return order.store_id === user.storeId;
  }
  return false;
}

initSchema().then(() => {
  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;
    const user = await get('SELECT * FROM users WHERE username = ? AND password = ?', [username, password]);
    if (!user) return res.status(401).json({ error: '用户名或密码错误' });
    res.json({ id: user.id, username: user.username, name: user.name, role: user.role, roleLabel: ROLE_LABEL[user.role], storeId: user.store_id });
  });

  app.post('/api/auth/switch', async (req, res) => {
    const currentUser = getUserFromHeader(req);
    if (!currentUser.id || !currentUser.role) return res.status(401).json({ error: '未登录，无法切换角色' });
    const { targetUserId } = req.body;
    if (!targetUserId) return res.status(400).json({ error: '缺少目标用户ID' });
    const target = await get('SELECT * FROM users WHERE id = ?', [targetUserId]);
    if (!target) return res.status(404).json({ error: '目标用户不存在' });
    res.json({ id: target.id, username: target.username, name: target.name, role: target.role, roleLabel: ROLE_LABEL[target.role], storeId: target.store_id });
  });

  app.get('/api/users', async (req, res) => {
    const user = getUserFromHeader(req);
    if (!user.role) return res.status(401).json({ error: '未登录' });
    const allUsers = await all('SELECT id, username, name, role, store_id FROM users ORDER BY role');
    const viewAll = canViewAll(user);
    const list = allUsers.map((u) => {
      const base = { id: u.id, name: u.name, role: u.role, store_id: u.store_id, roleLabel: ROLE_LABEL[u.role] };
      if (viewAll) base.username = u.username;
      return base;
    });
    res.json(list);
  });

  app.get('/api/stores', async (req, res) => {
    const user = getUserFromHeader(req);
    let list = await all('SELECT * FROM stores ORDER BY code');
    if (!canViewAll(user) && user.storeId) {
      list = list.filter((s) => s.id === user.storeId);
    }
    res.json(list);
  });

  app.get('/api/orders', async (req, res) => {
    const user = getUserFromHeader(req);
    const { status, keyword, storeId, urgency, handler } = req.query;

    let sql = `
      SELECT o.*, s.name as store_name, s.code as store_code,
             u.name as creator_name, hu.name as handler_name
      FROM replenishment_orders o
      JOIN stores s ON o.store_id = s.id
      JOIN users u ON o.created_by = u.id
      LEFT JOIN users hu ON o.current_handler = hu.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { sql += ' AND o.status = ?'; params.push(status); }
    if (urgency) { sql += ' AND o.urgency = ?'; params.push(urgency); }
    if (storeId) { sql += ' AND o.store_id = ?'; params.push(storeId); }
    if (handler) { sql += ' AND o.current_handler = ?'; params.push(handler); }
    if (keyword) {
      sql += ' AND (o.order_no LIKE ? OR o.product_name LIKE ? OR o.product_code LIKE ?)';
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }
    sql += ' ORDER BY o.created_at DESC';

    let orders = await all(sql, params);
    orders = filterOrdersByRole(orders, user);
    res.json(orders.map(decorateOrder));
  });

  app.get('/api/orders/summary', async (req, res) => {
    const user = getUserFromHeader(req);
    const allOrders = await all(`
      SELECT o.*, s.name as store_name
      FROM replenishment_orders o JOIN stores s ON o.store_id = s.id
    `);
    const orders = filterOrdersByRole(allOrders, user);

    const pending = orders.filter((o) => o.status === 'pending_assignment').length;
    const handling = orders.filter((o) => ['handling', 'transferred'].includes(o.status)).length;
    const correction = orders.filter((o) => o.status === 'correction_pending').length;
    const archived = orders.filter((o) => o.status === 'archived').length;

    const storeReplenishments = {};
    for (const o of orders) {
      if (!storeReplenishments[o.store_id]) {
        storeReplenishments[o.store_id] = { store_id: o.store_id, store_name: o.store_name, count: 0, total_qty: 0 };
      }
      storeReplenishments[o.store_id].count += 1;
      storeReplenishments[o.store_id].total_qty += o.quantity;
    }

    const accessibleOrderIds = new Set(orders.map((o) => o.id));
    const accessibleStoreIds = new Set(orders.map((o) => o.store_id));

    let deliveries = await all(`
      SELECT d.*, o.order_no, s.name as store_name
      FROM delivery_confirmations d
      JOIN replenishment_orders o ON d.order_id = o.id
      JOIN stores s ON d.store_id = s.id
      ORDER BY d.confirmed_at DESC
      LIMIT 50
    `);
    deliveries = deliveries.filter((d) => accessibleOrderIds.has(d.order_id) || canViewStore(user, d.store_id));
    deliveries = deliveries.slice(0, 10);

    let stockouts = await all(`
      SELECT t.*, s.name as store_name
      FROM stockout_tracking t
      JOIN stores s ON t.store_id = s.id
      WHERE t.status = 'tracking'
      ORDER BY t.created_at DESC
    `);
    stockouts = stockouts.filter((t) => accessibleStoreIds.has(t.store_id) || canViewStore(user, t.store_id));

    res.json({
      queue: { pending, handling, correction, archived, total: orders.length },
      storeReplenishments: Object.values(storeReplenishments).sort((a, b) => b.count - a.count),
      deliveries, stockouts,
    });
  });

  app.get('/api/orders/:id', async (req, res) => {
    const user = getUserFromHeader(req);
    if (!(await canAccessOrder(user, req.params.id))) {
      return res.status(403).json({ error: '跨店访问被拦截：无权限查看该门店申请' });
    }

    const order = await get(`
      SELECT o.*, s.name as store_name, s.code as store_code, s.address as store_address,
             u.name as creator_name, hu.name as handler_name
      FROM replenishment_orders o
      JOIN stores s ON o.store_id = s.id
      JOIN users u ON o.created_by = u.id
      LEFT JOIN users hu ON o.current_handler = hu.id
      WHERE o.id = ?
    `, [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });

    const versions = await all(`
      SELECT v.*, u.name as operator_name
      FROM order_versions v JOIN users u ON v.changed_by = u.id
      WHERE v.order_id = ? ORDER BY v.version DESC
    `, [req.params.id]);

    const audits = (await all(`
      SELECT a.*, u.name as operator_name
      FROM audit_logs a JOIN users u ON a.operator = u.id
      WHERE a.order_id = ? ORDER BY a.created_at ASC
    `, [req.params.id])).map((a) => ({
      ...a,
      operator_role_label: ROLE_LABEL[a.operator_role] || a.operator_role,
      from_status_label: a.from_status ? STATUS_LABEL[a.from_status] : null,
      to_status_label: STATUS_LABEL[a.to_status] || a.to_status,
    }));

    const deliveries = await all(`
      SELECT d.*, u.name as confirmer_name, s.name as store_name
      FROM delivery_confirmations d
      JOIN users u ON d.confirmed_by = u.id
      JOIN stores s ON d.store_id = s.id
      WHERE d.order_id = ?
    `, [req.params.id]);

    const stockouts = await all(`
      SELECT t.*, s.name as store_name
      FROM stockout_tracking t JOIN stores s ON t.store_id = s.id
      WHERE t.order_id = ?
    `, [req.params.id]);

    res.json({ ...decorateOrder(order), versions, audits, deliveries, stockouts });
  });

  async function validateOrderData(data, user, existing = null) {
    const errors = [];
    if (!existing) {
      if (!data.store_id) errors.push('缺少门店');
      if (!data.product_name) errors.push('缺少产品名称');
      if (!data.product_code) errors.push('缺少产品编码');
      if (!data.quantity || data.quantity <= 0) errors.push('数量必须大于0');
    } else {
      if (data.quantity !== undefined && data.quantity !== null && data.quantity <= 0) errors.push('数量必须大于0');
    }

    if (existing && !canViewStore(user, existing.store_id)) {
      errors.push('跨店操作被拦截：无权限操作该门店申请');
    }
    if (!existing && data.store_id && !canViewStore(user, data.store_id)) {
      errors.push('跨店创建被拦截：无权限为该门店创建申请');
    }

    if (data.order_no && existing) {
      if (data.order_no !== existing.order_no) {
        const dup = await get('SELECT id FROM replenishment_orders WHERE order_no = ? AND id != ?', [data.order_no, existing.id]);
        if (dup) errors.push(`申请单号 ${data.order_no} 已存在，禁止重复补录`);
      }
    } else if (data.order_no) {
      const dup = await get('SELECT id FROM replenishment_orders WHERE order_no = ?', [data.order_no]);
      if (dup) errors.push(`申请单号 ${data.order_no} 已存在，禁止重复补录`);
    }

    if (existing && data.version && String(data.version) !== String(existing.version)) {
      errors.push(`版本号冲突：当前版本 ${existing.version}，传入版本 ${data.version}，请刷新后重试（覆盖写入已拦截）`);
    }
    return errors;
  }

  app.post('/api/orders', checkRole(['registrar']), async (req, res) => {
    const user = getUserFromHeader(req);
    const data = req.body;
    const errors = await validateOrderData(data, user);
    if (errors.length > 0) return res.status(400).json({ error: '校验失败', errors });

    const orderNo = data.order_no || `RP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 900) + 100)}`;
    const storeId = user.storeId || data.store_id;

    try {
      const orderId = uuidv4();
      await run(`
        INSERT INTO replenishment_orders
        (id, order_no, store_id, product_name, product_code, quantity, unit, urgency,
         status, current_handler, current_handler_role, version,
         created_by, created_by_role)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `, [orderId, orderNo, storeId, data.product_name, data.product_code,
          data.quantity, data.unit || '箱', data.urgency || 'normal',
          'pending_assignment', null, null, user.id, user.role]);

      await run(`
        INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
        VALUES (?, ?, 1, ?, ?, ?, '初始创建')
      `, [uuidv4(), orderId, JSON.stringify(data), user.id, user.role]);

      await run(`
        INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
        VALUES (?, ?, 'create', NULL, 'pending_assignment', ?, ?, ?, '待分派')
      `, [uuidv4(), orderId, user.id, user.role, `${user.name}创建补货申请`]);

      res.status(201).json({ id: orderId, order_no: orderNo });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/orders/:id/amend', checkRole(['registrar']), async (req, res) => {
    const user = getUserFromHeader(req);
    const data = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });

    const perms = ROLE_PERMISSIONS.registrar;
    if (!perms.canAmend.includes(order.status)) return res.status(403).json({ error: `当前状态「${STATUS_LABEL[order.status]}」不允许补正` });
    if (order.created_by !== user.id) return res.status(403).json({ error: '只能补正自己创建的申请' });

    const errors = await validateOrderData(data, user, order);
    if (errors.length > 0) return res.status(400).json({ error: '校验失败', errors });

    try {
      const newVersion = order.version + 1;
      let newStatus = order.status;
      let newHandler = order.current_handler;
      let newHandlerRole = order.current_handler_role;
      let auditNote = '补正';
      let toStatus = order.status;

      if (order.status === 'correction_pending') {
        newStatus = 'handling';
        toStatus = 'handling';
        const supervisor = await get(`
          SELECT u.id, u.role FROM users u
          JOIN replenishment_orders o ON o.id = ?
          WHERE u.role = 'supervisor'
          ORDER BY (CASE WHEN u.id = o.current_handler THEN 0 ELSE 1 END)
          LIMIT 1
        `, [order.id]);
        if (supervisor) {
          newHandler = supervisor.id;
          newHandlerRole = supervisor.role;
        }
        auditNote = '补正-回办';
      } else {
        auditNote = '补正-修改';
      }

      await run(`
        UPDATE replenishment_orders
        SET product_name = ?, product_code = ?, quantity = ?, unit = ?, urgency = ?,
            status = ?, current_handler = ?, current_handler_role = ?,
            version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [
        data.product_name || order.product_name,
        data.product_code || order.product_code,
        data.quantity ?? order.quantity,
        data.unit || order.unit,
        data.urgency || order.urgency,
        newStatus, newHandler, newHandlerRole,
        newVersion, order.id,
      ]);

      await run(`
        INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [uuidv4(), order.id, newVersion, JSON.stringify(data), user.id, user.role, data.change_reason || '补正修改']);

      await run(`
        INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
        VALUES (?, ?, 'amend', ?, ?, ?, ?, ?, ?)
      `, [
        uuidv4(), order.id, order.status, toStatus, user.id, user.role,
        `${user.name}补正${order.status === 'correction_pending' ? '回办' : ''}：${data.change_reason || '修改申请信息'}`,
        auditNote,
      ]);

      res.json({ success: true, new_status: newStatus, new_version: newVersion });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/orders/:id/assign', checkRole(['reviewer']), async (req, res) => {
    const user = getUserFromHeader(req);
    const { handler_id, remark } = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });
    if (order.status !== 'pending_assignment') return res.status(403).json({ error: `状态「${STATUS_LABEL[order.status]}」不允许分派，只能分派待分派的申请` });

    const handler = await get('SELECT * FROM users WHERE id = ?', [handler_id]);
    if (!handler) return res.status(400).json({ error: '处理人不存在' });
    if (handler.role !== 'supervisor') return res.status(400).json({ error: '只能分派给补货审核主管' });

    const newVersion = order.version + 1;

    await run(`
      UPDATE replenishment_orders
      SET status = 'handling', current_handler = ?, current_handler_role = ?,
          version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [handler.id, handler.role, newVersion, order.id]);

    await run(`
      INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), order.id, newVersion, JSON.stringify({ status: 'handling', current_handler: handler.id }), user.id, user.role, `分派给${handler.name}`]);

    await run(`
      INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
      VALUES (?, ?, 'assign', ?, 'handling', ?, ?, ?, '待分派-已分派')
    `, [uuidv4(), order.id, order.status, user.id, user.role, `${user.name}分派给${handler.name}：${remark || ''}`]);

    res.json({ success: true, new_version: newVersion, new_status: 'handling' });
  });

  app.post('/api/orders/:id/transfer', checkRole(['supervisor', 'reviewer']), async (req, res) => {
    const user = getUserFromHeader(req);
    const { target_handler_id, remark } = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });

    if (user.role === 'supervisor') {
      if (order.current_handler !== user.id) return res.status(403).json({ error: '只能转办分派给自己的申请' });
      if (!['pending_assignment', 'transferred', 'handling'].includes(order.status)) return res.status(403).json({ error: `状态「${STATUS_LABEL[order.status]}」不允许转办` });
    }

    const target = await get('SELECT * FROM users WHERE id = ?', [target_handler_id]);
    if (!target) return res.status(400).json({ error: '目标处理人不存在' });
    if (target.role !== 'supervisor') return res.status(400).json({ error: '只能转办给补货审核主管' });

    const newVersion = order.version + 1;

    await run(`
      UPDATE replenishment_orders
      SET status = 'transferred', current_handler = ?, current_handler_role = ?,
          version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [target.id, target.role, newVersion, order.id]);

    await run(`
      INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), order.id, newVersion, JSON.stringify({ status: 'transferred', current_handler: target.id }), user.id, user.role, `转办给${target.name}`]);

    await run(`
      INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
      VALUES (?, ?, 'transfer', ?, 'transferred', ?, ?, ?, '已转办')
    `, [uuidv4(), order.id, order.status, user.id, user.role, `${user.name}转办给${target.name}：${remark || ''}`]);

    res.json({ success: true, new_version: newVersion, new_status: 'transferred' });
  });

  app.post('/api/orders/:id/approve', checkRole(['supervisor']), async (req, res) => {
    const user = getUserFromHeader(req);
    const { remark } = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });
    if (order.current_handler !== user.id) return res.status(403).json({ error: '只能办理分派给自己的申请' });
    if (!['pending_assignment', 'transferred', 'handling', 'correction_pending'].includes(order.status)) return res.status(403).json({ error: `状态「${STATUS_LABEL[order.status]}」不允许办理通过` });

    const newVersion = order.version + 1;

    await run(`UPDATE replenishment_orders SET status = 'approved', version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [newVersion, order.id]);

    await run(`
      INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), order.id, newVersion, JSON.stringify({ status: 'approved' }), user.id, user.role, '审核通过']);

    await run(`
      INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
      VALUES (?, ?, 'approve', ?, 'approved', ?, ?, ?, '办理-已通过')
    `, [uuidv4(), order.id, order.status, user.id, user.role, `${user.name}审核通过：${remark || ''}`]);

    res.json({ success: true, new_version: newVersion, new_status: 'approved' });
  });

  app.post('/api/orders/:id/reject', checkRole(['supervisor', 'reviewer']), async (req, res) => {
    const user = getUserFromHeader(req);
    const { remark } = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });
    if (user.role === 'supervisor' && order.current_handler !== user.id) return res.status(403).json({ error: '只能退回分派给自己的申请' });

    const registrar = await get('SELECT * FROM users WHERE id = ?', [order.created_by]);
    const newVersion = order.version + 1;

    await run(`
      UPDATE replenishment_orders
      SET status = 'correction_pending', current_handler = ?, current_handler_role = ?,
          version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [registrar.id, registrar.role, newVersion, order.id]);

    await run(`
      INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), order.id, newVersion, JSON.stringify({ status: 'correction_pending' }), user.id, user.role, '退回补正']);

    await run(`
      INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
      VALUES (?, ?, 'reject', ?, 'correction_pending', ?, ?, ?, '补正-审核退回')
    `, [uuidv4(), order.id, order.status, user.id, user.role, `${user.name}退回补正：${remark || '请完善申请信息'}`]);

    res.json({ success: true, new_version: newVersion, new_status: 'correction_pending' });
  });

  app.post('/api/orders/:id/revisit', checkRole(['reviewer']), async (req, res) => {
    const user = getUserFromHeader(req);
    const { remark, delivery_qty, stockout_qty } = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });
    if (!['approved', 'handling'].includes(order.status)) return res.status(403).json({ error: `状态「${STATUS_LABEL[order.status]}」不允许回访` });

    const newVersion = order.version + 1;

    await run(`UPDATE replenishment_orders SET status = 'revisit_completed', version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [newVersion, order.id]);

    await run(`
      INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), order.id, newVersion, JSON.stringify({ status: 'revisit_completed' }), user.id, user.role, '回访确认']);

    await run(`
      INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
      VALUES (?, ?, 'revisit', ?, 'revisit_completed', ?, ?, ?, '已回访')
    `, [uuidv4(), order.id, order.status, user.id, user.role, `${user.name}回访完成：${remark || '门店确认收货'}`]);

    if (delivery_qty) {
      await run(`INSERT INTO delivery_confirmations (id, order_id, store_id, delivered_qty, confirmed_by, remark)
        VALUES (?, ?, ?, ?, ?, ?)`, [uuidv4(), order.id, order.store_id, delivery_qty, user.id, remark || '回访确认']);
    }
    if (stockout_qty && stockout_qty > 0) {
      await run(`INSERT INTO stockout_tracking (id, order_id, store_id, product_name, product_code, missing_qty, status, remark)
        VALUES (?, ?, ?, ?, ?, ?, 'tracking', ?)`,
        [uuidv4(), order.id, order.store_id, order.product_name, order.product_code, stockout_qty, remark || '回访发现缺货']);
    }

    res.json({ success: true, new_version: newVersion, new_status: 'revisit_completed' });
  });

  app.post('/api/orders/:id/archive', checkRole(['reviewer']), async (req, res) => {
    const user = getUserFromHeader(req);
    const { remark } = req.body;
    const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: '申请不存在' });
    if (order.status !== 'revisit_completed') return res.status(403).json({ error: `状态「${STATUS_LABEL[order.status]}」不允许归档，仅已回访可归档` });

    const newVersion = order.version + 1;

    await run(`
      UPDATE replenishment_orders
      SET status = 'archived', current_handler = NULL, current_handler_role = NULL,
          version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [newVersion, order.id]);

    await run(`
      INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), order.id, newVersion, JSON.stringify({ status: 'archived' }), user.id, user.role, '归档完成']);

    await run(`
      INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
      VALUES (?, ?, 'archive', ?, 'archived', ?, ?, ?, '归档')
    `, [uuidv4(), order.id, order.status, user.id, user.role, `${user.name}归档：${remark || '流程完成'}`]);

    res.json({ success: true, new_version: newVersion, new_status: 'archived' });
  });

  app.post('/api/orders/batch', async (req, res) => {
    const user = getUserFromHeader(req);
    const { ids, action, payload } = req.body;
    const perms = ROLE_PERMISSIONS[user.role] || {};
    if (!perms.canBatch || !perms.canBatch.includes(action)) {
      return res.status(403).json({ error: `角色「${ROLE_LABEL[user.role]}」不支持批量${action}` });
    }

    const results = [];
    for (const id of ids) {
      try {
        if (action === 'approve' && user.role === 'supervisor') {
          const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [id]);
          if (order && order.current_handler === user.id && ['pending_assignment', 'transferred', 'handling', 'correction_pending'].includes(order.status)) {
            const newVersion = order.version + 1;
            await run("UPDATE replenishment_orders SET status = 'approved', version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [newVersion, id]);
            await run(`INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
              VALUES (?, ?, 'approve', ?, 'approved', ?, ?, '批量审核通过', '办理-批量通过')`, [uuidv4(), id, order.status, user.id, user.role]);
            results.push({ id, success: true, new_version: newVersion });
          } else {
            results.push({ id, success: false, error: order ? `状态或处理人不满足批量通过条件（当前处理人：${order.current_handler}，状态：${STATUS_LABEL[order.status]}）` : '申请不存在' });
          }
        } else if (action === 'archive' && user.role === 'reviewer') {
          const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [id]);
          if (order && order.status === 'revisit_completed') {
            const newVersion = order.version + 1;
            await run("UPDATE replenishment_orders SET status = 'archived', current_handler = NULL, current_handler_role = NULL, version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [newVersion, id]);
            await run(`INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
              VALUES (?, ?, 'archive', ?, 'archived', ?, ?, '批量归档', '归档')`, [uuidv4(), id, order.status, user.id, user.role]);
            results.push({ id, success: true, new_version: newVersion });
          } else {
            results.push({ id, success: false, error: order ? `状态「${STATUS_LABEL[order.status]}」不能批量归档，需先回访` : '申请不存在' });
          }
        } else if (action === 'assign' && user.role === 'reviewer') {
          const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [id]);
          const handler = await get('SELECT * FROM users WHERE id = ?', [payload.handler_id]);
          if (order && order.status === 'pending_assignment' && handler && handler.role === 'supervisor') {
            const newVersion = order.version + 1;
            await run(`UPDATE replenishment_orders SET status = 'handling', current_handler = ?, current_handler_role = ?, version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
              [handler.id, handler.role, newVersion, id]);
            await run(`INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
              VALUES (?, ?, 'assign', ?, 'handling', ?, ?, '批量分派', '待分派-批量分派')`, [uuidv4(), id, order.status, user.id, user.role]);
            results.push({ id, success: true, new_version: newVersion });
          } else {
            results.push({ id, success: false, error: !order ? '申请不存在' : order.status !== 'pending_assignment' ? `状态「${STATUS_LABEL[order.status]}」不能分派` : '处理人无效' });
          }
        } else if (action === 'revisit' && user.role === 'reviewer') {
          const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [id]);
          if (order && ['approved', 'handling'].includes(order.status)) {
            const newVersion = order.version + 1;
            await run("UPDATE replenishment_orders SET status = 'revisit_completed', version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [newVersion, id]);
            await run(`INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
              VALUES (?, ?, 'revisit', ?, 'revisit_completed', ?, ?, '批量回访', '已回访')`, [uuidv4(), id, order.status, user.id, user.role]);
            results.push({ id, success: true, new_version: newVersion });
          } else {
            results.push({ id, success: false, error: order ? `状态「${STATUS_LABEL[order.status]}」不能回访` : '申请不存在' });
          }
        } else if (action === 'transfer' && user.role === 'supervisor') {
          const order = await get('SELECT * FROM replenishment_orders WHERE id = ?', [id]);
          const target = await get('SELECT * FROM users WHERE id = ?', [payload.target_handler_id]);
          if (order && order.current_handler === user.id && ['pending_assignment', 'transferred', 'handling'].includes(order.status) && target && target.role === 'supervisor') {
            const newVersion = order.version + 1;
            await run("UPDATE replenishment_orders SET status = 'transferred', current_handler = ?, current_handler_role = ?, version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              [target.id, target.role, newVersion, id]);
            await run(`INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note)
              VALUES (?, ?, 'transfer', ?, 'transferred', ?, ?, '批量转办', '已转办')`, [uuidv4(), id, order.status, user.id, user.role]);
            results.push({ id, success: true, new_version: newVersion });
          } else {
            results.push({ id, success: false, error: !order ? '申请不存在' : order.current_handler !== user.id ? '非当前处理人' : !target ? '目标处理人无效' : `状态或角色不满足` });
          }
        } else {
          results.push({ id, success: false, error: '不支持的批量动作或越权' });
        }
      } catch (e) {
        results.push({ id, success: false, error: e.message });
      }
    }

    res.json({
      total: ids.length,
      success: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      results,
    });
  });

  app.get('/api/stockouts', async (req, res) => {
    const user = getUserFromHeader(req);
    let rows = await all(`
      SELECT t.*, s.name as store_name, s.code as store_code
      FROM stockout_tracking t JOIN stores s ON t.store_id = s.id
      ORDER BY t.created_at DESC
    `);
    rows = rows.filter((r) => canViewStore(user, r.store_id));
    res.json(rows);
  });

  app.get('/api/deliveries', async (req, res) => {
    const user = getUserFromHeader(req);
    let rows = await all(`
      SELECT d.*, o.order_no, o.product_name, s.name as store_name, u.name as confirmer_name
      FROM delivery_confirmations d
      JOIN replenishment_orders o ON d.order_id = o.id
      JOIN stores s ON d.store_id = s.id
      JOIN users u ON d.confirmed_by = u.id
      ORDER BY d.confirmed_at DESC
    `);
    rows = rows.filter((r) => canViewStore(user, r.store_id));
    res.json(rows);
  });

  app.get('/api/status-config', (req, res) => {
    res.json({ statuses: STATUS_LABEL, roles: ROLE_LABEL });
  });

  app.listen(PORT, () => {
    console.log(`✅ 便利店连锁补货申请系统后端启动: http://localhost:${PORT}`);
    console.log(`📁 数据库: ${dbPath}`);
  });
});

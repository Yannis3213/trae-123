import { Hono } from 'hono';
import db from '../db/connection.js';
import { authMiddleware } from '../middleware/auth.js';

const orders = new Hono();

orders.use('*', authMiddleware);

const STATUS_MAP = {
  pending_receipt: '待签收',
  processing: '处理中',
  pending_review: '待复核',
  completed: '已完成',
  exception_return: '异常回传',
  archived: '已归档'
};

const ROLE_HANDLER_MAP = {
  registrar: 'registrar',
  live_ops: 'registrar',
  supervisor: 'supervisor',
  selector: 'supervisor',
  reviewer: 'reviewer',
  director: 'reviewer'
};

const HANDLER_NAME_MAP = {
  registrar: '售后登记员/直播运营',
  supervisor: '审核主管/选品负责人',
  reviewer: '复核负责人/直播总监',
  archived: '已归档'
};

const RESPONSIBLE_PERSON_MAP = {
  registrar: '赵运营',
  supervisor: '钱选品',
  reviewer: '孙总监'
};

function getHandlerByRole(role) {
  return ROLE_HANDLER_MAP[role] || 'registrar';
}

function canReturnToPrev(userRole, currentHandler, status) {
  if (status === 'pending_receipt' || status === 'completed' || status === 'archived') {
    return false;
  }

  const userHandler = getHandlerByRole(userRole);

  if (userHandler === 'supervisor') {
    return currentHandler === 'supervisor' || currentHandler === 'registrar';
  }

  if (userHandler === 'reviewer') {
    return currentHandler === 'reviewer' || currentHandler === 'supervisor';
  }

  return false;
}

function getNextHandler(currentHandler) {
  if (currentHandler === 'registrar') return 'supervisor';
  if (currentHandler === 'supervisor') return 'reviewer';
  return 'archived';
}

function getPrevHandler(currentHandler, userRole) {
  const userHandler = getHandlerByRole(userRole);
  if (userHandler === 'supervisor') return 'registrar';
  if (userHandler === 'reviewer') return 'supervisor';
  return 'registrar';
}

function getNextStatus(currentHandler, currentStatus) {
  if (currentStatus === 'exception_return') {
    if (currentHandler === 'registrar') return 'processing';
    if (currentHandler === 'supervisor') return 'pending_review';
    return 'completed';
  }
  if (currentHandler === 'registrar') return 'processing';
  if (currentHandler === 'supervisor') return 'pending_review';
  return 'completed';
}

function buildOrderResponse(order) {
  if (!order) return null;

  const materials = db.prepare(
    'SELECT * FROM after_sales_materials WHERE order_id = ?'
  ).all(order.id);

  const evidences = db.prepare(
    'SELECT * FROM after_sales_evidences WHERE order_id = ?'
  ).all(order.id);

  const auditLogs = db.prepare(
    'SELECT * FROM after_sales_audit_logs WHERE order_id = ? ORDER BY created_at DESC'
  ).all(order.id);

  const missingMaterials = materials.filter(m => m.is_provided === 0 && m.material_type === 'required');

  const now = new Date();
  let warningLevel = order.warning_level;
  if (order.status !== 'completed' && order.status !== 'archived'
      && order.deadline && new Date(order.deadline) < now
      && warningLevel !== 'overdue') {
    warningLevel = 'overdue';
  }

  return {
    ...order,
    status_text: STATUS_MAP[order.status] || order.status,
    current_handler_name: HANDLER_NAME_MAP[order.current_handler] || order.current_handler,
    materials,
    evidences,
    audit_logs: auditLogs,
    missing_materials: missingMaterials,
    has_missing_materials: missingMaterials.length > 0,
    computed_warning_level: warningLevel
  };
}

orders.get('/', async (c) => {
  const user = c.get('user');
  const { status, keyword, page = 1, pageSize = 10, warningLevel, evidenceType, missing } = c.req.query();

  const userHandler = getHandlerByRole(user.role);

  let whereConditions = [];
  let params = [];

  whereConditions.push('current_handler = ?');
  params.push(userHandler);

  if (status) {
    whereConditions.push('status = ?');
    params.push(status);
  }

  if (warningLevel) {
    whereConditions.push('warning_level = ?');
    params.push(warningLevel);
  }

  if (keyword) {
    whereConditions.push('(order_no LIKE ? OR customer_name LIKE ? OR product_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const whereSql = 'WHERE ' + whereConditions.join(' AND ');

  const countSql = `SELECT COUNT(*) as total FROM after_sales_orders ${whereSql}`;
  const { total } = db.prepare(countSql).get(...params);

  const offset = (page - 1) * pageSize;
  const listSql = `
    SELECT * FROM after_sales_orders 
    ${whereSql}
    ORDER BY 
      CASE warning_level 
        WHEN 'overdue' THEN 1 
        WHEN 'urgent' THEN 2 
        WHEN 'normal' THEN 3 
        ELSE 4 
      END,
      deadline ASC,
      created_at DESC
    LIMIT ? OFFSET ?
  `;

  const list = db.prepare(listSql).all(...params, Number(pageSize), offset);
  const resultList = list.map(order => buildOrderResponse(order));

  return c.json({
    list: resultList,
    total,
    page: Number(page),
    pageSize: Number(pageSize),
    userHandler,
    userHandlerName: HANDLER_NAME_MAP[userHandler]
  });
});

orders.get('/month-end-queue', async (c) => {
  const user = c.get('user');
  const { status, keyword, page = 1, pageSize = 10, warningLevel, evidenceType, missing } = c.req.query();

  const userHandler = getHandlerByRole(user.role);

  let whereConditions = ['status NOT IN (?, ?)'];
  let params = ['completed', 'archived'];

  if (userHandler === 'registrar') {
    whereConditions.push('current_handler = ?');
    params.push('registrar');
  } else if (userHandler === 'supervisor') {
    whereConditions.push('current_handler IN (?, ?)');
    params.push('registrar', 'supervisor');
  }

  if (status) {
    whereConditions.push('status = ?');
    params.push(status);
  }

  if (warningLevel) {
    whereConditions.push('warning_level = ?');
    params.push(warningLevel);
  }

  if (keyword) {
    whereConditions.push('(order_no LIKE ? OR customer_name LIKE ? OR product_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  if (missing && missing != '0') {
    whereConditions.push(`EXISTS (SELECT 1 FROM after_sales_materials m WHERE m.order_id = after_sales_orders.id AND m.material_type = 'required' AND m.is_provided = 0)`);
  }

  if (evidenceType) {
    whereConditions.push(`NOT EXISTS (SELECT 1 FROM after_sales_evidences e WHERE e.order_id = after_sales_orders.id AND e.evidence_type = ? AND COALESCE(e.evidence_content, '') != '')`);
    params.push(evidenceType);
  }

  const whereSql = 'WHERE ' + whereConditions.join(' AND ');

  const countSql = `SELECT COUNT(*) as total FROM after_sales_orders ${whereSql}`;
  const { total } = db.prepare(countSql).get(...params);

  const offset = (page - 1) * pageSize;
  const listSql = `
    SELECT * FROM after_sales_orders 
    ${whereSql}
    ORDER BY 
      CASE warning_level 
        WHEN 'overdue' THEN 1 
        WHEN 'urgent' THEN 2 
        WHEN 'normal' THEN 3 
        ELSE 4 
      END,
      deadline ASC
    LIMIT ? OFFSET ?
  `;

  const list = db.prepare(listSql).all(...params, Number(pageSize), offset);

  const statusStats = db.prepare(`
    SELECT 
      status,
      COUNT(*) as count
    FROM after_sales_orders 
    ${whereSql}
    GROUP BY status
  `).all(...params);

  const warningStats = db.prepare(`
    SELECT 
      warning_level,
      COUNT(*) as count
    FROM after_sales_orders 
    ${whereSql}
    GROUP BY warning_level
  `).all(...params);

  const handlerStats = db.prepare(`
    SELECT 
      current_handler,
      COUNT(*) as count
    FROM after_sales_orders 
    ${whereSql}
    GROUP BY current_handler
  `).all(...params);

  const materialStats = db.prepare(`
    SELECT 
      COUNT(DISTINCT o.id) as missing_count
    FROM after_sales_orders o
    INNER JOIN after_sales_materials m ON m.order_id = o.id
    WHERE m.material_type = 'required' AND m.is_provided = 0
      AND o.status NOT IN ('completed', 'archived')
  `).get();

  const resultList = list.map(order => buildOrderResponse(order));

  return c.json({
    list: resultList,
    total,
    statusStats,
    warningStats,
    handlerStats,
    missingMaterialsCount: materialStats.missing_count || 0,
    page: Number(page),
    pageSize: Number(pageSize),
    userHandler,
    userHandlerName: HANDLER_NAME_MAP[userHandler]
  });
});

orders.get('/stats', async (c) => {
  const user = c.get('user');
  const userHandler = getHandlerByRole(user.role);

  let whereConditions = ['current_handler = ?'];
  let params = [userHandler];
  const whereSql = 'WHERE ' + whereConditions.join(' AND ');

  const statusStats = db.prepare(`
    SELECT status, COUNT(*) as count 
    FROM after_sales_orders 
    ${whereSql}
    GROUP BY status
  `).all(...params);

  const warningStats = db.prepare(`
    SELECT warning_level, COUNT(*) as count 
    FROM after_sales_orders 
    ${whereSql}
    GROUP BY warning_level
  `).all(...params);

  const overdueCount = db.prepare(`
    SELECT COUNT(*) as count 
    FROM after_sales_orders 
    ${whereSql} AND deadline < datetime('now') AND status NOT IN ('completed', 'archived')
  `).get(...params);

  const evidenceStats = db.prepare(`
    SELECT
      e.evidence_type,
      COUNT(DISTINCT CASE WHEN e.evidence_content IS NOT NULL AND e.evidence_content != '' THEN o.id END) as provided_count,
      COUNT(DISTINCT o.id) as total_count
    FROM after_sales_orders o
    LEFT JOIN after_sales_evidences e ON e.order_id = o.id
    WHERE o.current_handler = ? AND o.status NOT IN ('completed', 'archived')
    GROUP BY e.evidence_type
  `).all(userHandler);

  const refundEvidence = evidenceStats.find(e => e.evidence_type === 'refund_evidence');
  const warehouseEvidence = evidenceStats.find(e => e.evidence_type === 'warehouse_verify');
  const customerEvidence = evidenceStats.find(e => e.evidence_type === 'customer_visit');

  const missingMaterialsCount = db.prepare(`
    SELECT COUNT(DISTINCT o.id) as count
    FROM after_sales_orders o
    INNER JOIN after_sales_materials m ON m.order_id = o.id
    WHERE o.current_handler = ? 
      AND m.material_type = 'required' 
      AND m.is_provided = 0
      AND o.status NOT IN ('completed', 'archived')
  `).get(userHandler);

  return c.json({
    statusStats,
    warningStats,
    overdueCount: overdueCount.count,
    evidenceStats,
    refundEvidence: {
      provided: refundEvidence?.provided_count || 0,
      total: refundEvidence?.total_count || 0
    },
    warehouseEvidence: {
      provided: warehouseEvidence?.provided_count || 0,
      total: warehouseEvidence?.total_count || 0
    },
    customerEvidence: {
      provided: customerEvidence?.provided_count || 0,
      total: customerEvidence?.total_count || 0
    },
    missingMaterialsCount: missingMaterialsCount.count
  });
});

orders.get('/:id', async (c) => {
  const { id } = c.req.param();
  const user = c.get('user');
  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  const orderData = buildOrderResponse(order);

  const userHandler = getHandlerByRole(user.role);
  const canReceipt = order.status === 'pending_receipt' && order.current_handler === userHandler;
  const canReturn = canReturnToPrev(user.role, order.current_handler, order.status);
  const canComplete = (userHandler === 'reviewer') && order.status === 'pending_review';

  return c.json({
    ...orderData,
    permissions: {
      canReceipt,
      canReturn,
      canComplete,
      currentUserHandler: userHandler,
      currentUserHandlerName: HANDLER_NAME_MAP[userHandler]
    }
  });
});

orders.post('/:id/receipt', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const { version, remark } = await c.req.json();

  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  if (order.version !== version) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  const userHandler = getHandlerByRole(user.role);
  if (order.current_handler !== userHandler) {
    return c.json({ error: `当前处理人是${HANDLER_NAME_MAP[order.current_handler]}，您(${HANDLER_NAME_MAP[userHandler]})无权签收`, type: 'permission' }, 403);
  }

  if (order.status !== 'pending_receipt' && order.status !== 'exception_return') {
    return c.json({ error: '只有待签收或异常回传状态的单据才能签收推进' }, 400);
  }

  const materials = db.prepare(
    'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_type = ?'
  ).all(id, 'required');

  const missingMaterials = materials.filter(m => m.is_provided === 0);

  let newStatus = getNextStatus(userHandler, order.status);
  let newHandler = getNextHandler(userHandler);
  const newResponsible = RESPONSIBLE_PERSON_MAP[newHandler] || order.responsible_person;

  const updateSql = `
    UPDATE after_sales_orders 
    SET status = ?, current_handler = ?, responsible_person = ?, 
        version = version + 1, updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `;

  const result = db.prepare(updateSql).run(newStatus, newHandler, newResponsible, id, version);

  if (result.changes === 0) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  const actionName = order.status === 'exception_return' ? '补正后重新推进' : '签收完成';

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark, old_status, new_status, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, actionName, user.name, user.role, remark || '', order.status, newStatus, order.version + 1);

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  const warningText = missingMaterials.length > 0
    ? `存在${missingMaterials.length}项缺失材料：${missingMaterials.map(m => m.material_name).join('、')}${missingMaterials[0]?.missing_reason ? '，原因：' + missingMaterials.map(m => m.missing_reason).filter(Boolean).join('；') : ''}`
    : null;

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder),
    warning: warningText
  });
});

orders.post('/:id/return', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const { version, remark, returnReason } = await c.req.json();

  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  if (order.version !== version) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  if (!canReturnToPrev(user.role, order.current_handler, order.status)) {
    return c.json({ error: '当前状态或权限不支持退回操作' }, 403);
  }

  const prevHandler = getPrevHandler(order.current_handler, user.role);
  const prevResponsible = RESPONSIBLE_PERSON_MAP[prevHandler] || order.responsible_person;
  const fullReason = returnReason || remark || '';

  const updateSql = `
    UPDATE after_sales_orders 
    SET status = 'exception_return', current_handler = ?, responsible_person = ?,
        version = version + 1, audit_remark = ?, updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `;

  const result = db.prepare(updateSql).run(prevHandler, prevResponsible, fullReason, id, version);

  if (result.changes === 0) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark, old_status, new_status, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, '异常回传', user.name, user.role, fullReason, order.status, 'exception_return', order.version + 1);

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder)
  });
});

orders.post('/:id/complete', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const { version, remark } = await c.req.json();

  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  if (order.version !== version) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  const userHandler = getHandlerByRole(user.role);
  if (userHandler !== 'reviewer') {
    return c.json({ error: '只有直播总监/复核负责人可以完成归档', type: 'permission' }, 403);
  }

  if (order.current_handler !== 'reviewer') {
    return c.json({ error: `当前环节为${HANDLER_NAME_MAP[order.current_handler]}，只有复核负责人环节的单据才能归档`, type: 'permission' }, 403);
  }

  if (order.status !== 'pending_review') {
    return c.json({ error: '只有【待复核】状态的单据才能完成归档，当前状态：' + STATUS_MAP[order.status], type: 'permission' }, 400);
  }

  const materials = db.prepare(
    'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_type = ?'
  ).all(id, 'required');
  const missingMaterials = materials.filter(m => m.is_provided === 0);

  const finalRemark = missingMaterials.length > 0
    ? `【归档完成】${remark || ''} | 注意：仍有${missingMaterials.length}项必填材料缺失（${missingMaterials.map(m => m.material_name).join('、')}）`
    : `【归档完成】${remark || '材料齐全，复核通过，完成归档'}`;

  const updateSql = `
    UPDATE after_sales_orders 
    SET status = 'completed', current_handler = 'archived', 
        responsible_person = ?, version = version + 1, 
        audit_remark = ?, updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `;

  const result = db.prepare(updateSql).run(user.name, finalRemark, id, version);

  if (result.changes === 0) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark, old_status, new_status, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, '归档完成', user.name, user.role, finalRemark, order.status, 'completed', order.version + 1);

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  const warningText = missingMaterials.length > 0
    ? `归档完成，但仍存在${missingMaterials.length}项缺失材料：${missingMaterials.map(m => m.material_name).join('、')}`
    : null;

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder),
    warning: warningText
  });
});

orders.post('/batch-action', async (c) => {
  const user = c.get('user');
  const { ids, action, remark, versionMap = {} } = await c.req.json();

  if (!ids || ids.length === 0) {
    return c.json({ error: '请选择要操作的单据' }, 400);
  }

  const userHandler = getHandlerByRole(user.role);
  const results = {
    success: [],
    failed: [],
    warnings: []
  };

  for (const id of ids) {
    try {
      const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

      if (!order) {
        results.failed.push({ id, reason: '单据不存在' });
        continue;
      }

      const clientVersion = versionMap[id] != null ? Number(versionMap[id]) : order.version;

      if (clientVersion !== order.version) {
        results.failed.push({
          id,
          order_no: order.order_no,
          reason: `版本冲突：客户端版本v${clientVersion}与当前v${order.version}不一致，请刷新后重试`,
          type: 'version_conflict'
        });
        continue;
      }

      if (action === 'receipt') {
        if (order.current_handler !== userHandler) {
          results.failed.push({ id, order_no: order.order_no, reason: `当前处理人不匹配，应为${HANDLER_NAME_MAP[order.current_handler]}`, type: 'permission' });
          continue;
        }

        if (order.status !== 'pending_receipt' && order.status !== 'exception_return') {
          results.failed.push({ id, order_no: order.order_no, reason: '非待签收/异常回传状态', type: 'permission' });
          continue;
        }

        const materials = db.prepare(
          'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_type = ?'
        ).all(id, 'required');
        const missingMaterials = materials.filter(m => m.is_provided === 0);

        const newStatus = getNextStatus(userHandler, order.status);
        const newHandler = getNextHandler(userHandler);
        const newResponsible = RESPONSIBLE_PERSON_MAP[newHandler] || order.responsible_person;

        const receiptRemark = missingMaterials.length > 0
          ? `【${order.status === 'exception_return' ? '补正后重新推进' : '签收完成'}】${remark || ''} | 缺${missingMaterials.length}项材料：${missingMaterials.map(m => m.material_name).join('、')}`
          : `【${order.status === 'exception_return' ? '补正后重新推进' : '签收完成'}】${remark || '材料齐全，签收完成'}`;

        const updateResult = db.prepare(`
          UPDATE after_sales_orders 
          SET status = ?, current_handler = ?, responsible_person = ?,
              version = version + 1, audit_remark = ?, updated_at = datetime('now')
          WHERE id = ? AND version = ?
        `).run(newStatus, newHandler, newResponsible, receiptRemark, id, clientVersion);

        if (updateResult.changes === 0) {
          results.failed.push({ id, order_no: order.order_no, reason: '并发冲突：已被他人修改，请刷新后重试', type: 'version_conflict' });
          continue;
        }

        const actionName = order.status === 'exception_return' ? '批量补正推进' : '批量签收推进';
        db.prepare(`
          INSERT INTO after_sales_audit_logs 
          (order_id, action, operator, operator_role, remark, old_status, new_status, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, actionName, user.name, user.role, receiptRemark, order.status, newStatus, order.version + 1);

        if (missingMaterials.length > 0) {
          results.warnings.push({
            id, order_no: order.order_no,
            warning: `缺${missingMaterials.length}项材料：${missingMaterials.map(m => m.material_name).join('、')}${missingMaterials[0]?.missing_reason ? '（' + missingMaterials[0].missing_reason + '）' : ''}`
          });
        }
        results.success.push(id);

      } else if (action === 'return') {
        if (!canReturnToPrev(user.role, order.current_handler, order.status)) {
          results.failed.push({ id, order_no: order.order_no, reason: '当前状态/权限不支持退回', type: 'permission' });
          continue;
        }

        const prevHandler = getPrevHandler(order.current_handler, user.role);
        const prevResponsible = RESPONSIBLE_PERSON_MAP[prevHandler] || order.responsible_person;
        const fullReason = `【异常回传】${remark || '退回前一环节补正材料'}`;

        const updateResult = db.prepare(`
          UPDATE after_sales_orders 
          SET status = 'exception_return', current_handler = ?, responsible_person = ?,
              version = version + 1, audit_remark = ?, updated_at = datetime('now')
          WHERE id = ? AND version = ?
        `).run(prevHandler, prevResponsible, fullReason, id, clientVersion);

        if (updateResult.changes === 0) {
          results.failed.push({ id, order_no: order.order_no, reason: '并发冲突：已被他人修改，请刷新后重试', type: 'version_conflict' });
          continue;
        }

        db.prepare(`
          INSERT INTO after_sales_audit_logs 
          (order_id, action, operator, operator_role, remark, old_status, new_status, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, '批量异常回传', user.name, user.role, fullReason, order.status, 'exception_return', order.version + 1);

        results.success.push(id);

      } else if (action === 'complete') {
        if (userHandler !== 'reviewer') {
          results.failed.push({ id, reason: '只有总监/复核负责人可批量归档', type: 'permission' });
          continue;
        }
        if (order.current_handler !== 'reviewer') {
          results.failed.push({ id, order_no: order.order_no, reason: `当前处理人是${HANDLER_NAME_MAP[order.current_handler]}，不在复核环节`, type: 'permission' });
          continue;
        }
        if (order.status !== 'pending_review') {
          results.failed.push({ id, order_no: order.order_no, reason: `非待复核状态（当前：${STATUS_MAP[order.status]}）`, type: 'permission' });
          continue;
        }

        const materials = db.prepare(
          'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_type = ?'
        ).all(id, 'required');
        const missingMaterials = materials.filter(m => m.is_provided === 0);

        const finalRemark = missingMaterials.length > 0
          ? `【批量归档完成】${remark || ''} | 注意：仍有${missingMaterials.length}项必填材料缺失（${missingMaterials.map(m => m.material_name).join('、')}）`
          : `【批量归档完成】${remark || '材料齐全，复核通过，完成归档'}`;

        const updateResult = db.prepare(`
          UPDATE after_sales_orders 
          SET status = 'completed', current_handler = 'archived', 
              responsible_person = ?, version = version + 1, 
              audit_remark = ?, updated_at = datetime('now')
          WHERE id = ? AND version = ?
        `).run(user.name, finalRemark, id, clientVersion);

        if (updateResult.changes === 0) {
          results.failed.push({ id, order_no: order.order_no, reason: '并发冲突：已被他人修改，请刷新后重试', type: 'version_conflict' });
          continue;
        }

        db.prepare(`
          INSERT INTO after_sales_audit_logs 
          (order_id, action, operator, operator_role, remark, old_status, new_status, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, '批量归档完成', user.name, user.role, finalRemark, order.status, 'completed', order.version + 1);

        if (missingMaterials.length > 0) {
          results.warnings.push({
            id, order_no: order.order_no,
            warning: `归档完成，但仍缺${missingMaterials.length}项材料`
          });
        }
        results.success.push(id);
      }
    } catch (error) {
      results.failed.push({ id, reason: error.message, type: 'error' });
    }
  }

  return c.json({
    success: true,
    results,
    successCount: results.success.length,
    failedCount: results.failed.length,
    warningCount: results.warnings.length
  });
});

orders.post('/:id/evidence', async (c) => {
  const user = c.get('user');
  const { id } = c.req.param();
  const { evidenceType, evidenceContent } = await c.req.json();

  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  const existing = db.prepare(
    'SELECT * FROM after_sales_evidences WHERE order_id = ? AND evidence_type = ?'
  ).get(id, evidenceType);

  if (existing) {
    db.prepare(`
      UPDATE after_sales_evidences 
      SET evidence_content = ?, uploader = ?, upload_time = datetime('now')
      WHERE id = ?
    `).run(evidenceContent, user.name, existing.id);
  } else {
    db.prepare(`
      INSERT INTO after_sales_evidences (order_id, evidence_type, evidence_content, uploader)
      VALUES (?, ?, ?, ?)
    `).run(id, evidenceType, evidenceContent, user.name);
  }

  const typeMaterialMap = {
    'customer_visit': '%客服回访%',
    'warehouse_verify': '%仓库核实%',
    'refund_evidence': '%退款%'
  };

  if (typeMaterialMap[evidenceType]) {
    const material = db.prepare(
      'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_name LIKE ?'
    ).get(id, typeMaterialMap[evidenceType]);

    if (material && evidenceContent) {
      db.prepare(`
        UPDATE after_sales_materials 
        SET is_provided = 1, missing_reason = ''
        WHERE id = ?
      `).run(material.id);
    }
  }

  const evidenceNameMap = {
    'refund_evidence': '售后退款',
    'warehouse_verify': '仓库核实',
    'customer_visit': '客服回访'
  };

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, `补充${evidenceNameMap[evidenceType] || evidenceType}证据`, user.name, user.role, evidenceContent ? '已补充证据材料' : '');

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder)
  });
});

orders.post('/:id/materials/check', async (c) => {
  const { id } = c.req.param();
  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  const materials = db.prepare(
    'SELECT * FROM after_sales_materials WHERE order_id = ?'
  ).all(id);

  const requiredMissing = materials.filter(m => m.material_type === 'required' && m.is_provided === 0);

  return c.json({
    complete: requiredMissing.length === 0,
    missingMaterials: requiredMissing,
    allMaterials: materials
  });
});

export default orders;

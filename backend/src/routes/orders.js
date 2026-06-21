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
  supervisor: 'supervisor',
  reviewer: 'reviewer',
  live_ops: 'registrar',
  selector: 'supervisor',
  director: 'reviewer'
};

function getHandlerByRole(role) {
  return ROLE_HANDLER_MAP[role] || 'registrar';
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

  return {
    ...order,
    status_text: STATUS_MAP[order.status] || order.status,
    materials,
    evidences,
    audit_logs: auditLogs,
    missing_materials: missingMaterials,
    has_missing_materials: missingMaterials.length > 0
  };
}

orders.get('/', async (c) => {
  const user = c.get('user');
  const { status, keyword, page = 1, pageSize = 10, warningLevel } = c.req.query();

  const handler = getHandlerByRole(user.role);
  
  let whereConditions = [];
  let params = [];

  if (user.role === 'registrar' || user.role === 'live_ops') {
    whereConditions.push('current_handler = ?');
    params.push('registrar');
  } else if (user.role === 'supervisor' || user.role === 'selector') {
    whereConditions.push('current_handler = ?');
    params.push('supervisor');
  } else if (user.role === 'reviewer' || user.role === 'director') {
    whereConditions.push('current_handler = ?');
    params.push('reviewer');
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

  const whereSql = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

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
    pageSize: Number(pageSize)
  });
});

orders.get('/month-end-queue', async (c) => {
  const user = c.get('user');
  const { page = 1, pageSize = 10 } = c.req.query();

  const handler = getHandlerByRole(user.role);

  let whereConditions = ['status NOT IN (?, ?)'];
  let params = ['completed', 'archived'];

  if (user.role === 'reviewer' || user.role === 'director') {
  } else if (user.role === 'supervisor' || user.role === 'selector') {
    whereConditions.push('current_handler IN (?, ?)');
    params.push('supervisor', 'reviewer');
  } else {
    whereConditions.push('current_handler = ?');
    params.push(handler);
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

  const stats = db.prepare(`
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

  const resultList = list.map(order => buildOrderResponse(order));

  return c.json({
    list: resultList,
    total,
    stats,
    warningStats,
    page: Number(page),
    pageSize: Number(pageSize)
  });
});

orders.get('/stats', async (c) => {
  const user = c.get('user');
  const handler = getHandlerByRole(user.role);

  let whereConditions = [];
  let params = [];

  if (user.role === 'registrar' || user.role === 'live_ops') {
    whereConditions.push('current_handler = ?');
    params.push('registrar');
  } else if (user.role === 'supervisor' || user.role === 'selector') {
    whereConditions.push('current_handler = ?');
    params.push('supervisor');
  } else if (user.role === 'reviewer' || user.role === 'director') {
    whereConditions.push('current_handler = ?');
    params.push('reviewer');
  }

  const whereSql = whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : '';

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
    ${whereSql.length > 0 ? whereSql + ' AND ' : 'WHERE '}
    deadline < datetime('now') AND status NOT IN ('completed', 'archived')
  `).get(...params);

  return c.json({
    statusStats,
    warningStats,
    overdueCount: overdueCount.count
  });
});

orders.get('/:id', async (c) => {
  const { id } = c.req.param();
  const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  if (!order) {
    return c.json({ error: '售后处理单不存在' }, 404);
  }

  return c.json(buildOrderResponse(order));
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

  const handler = getHandlerByRole(user.role);
  if (order.current_handler !== handler) {
    return c.json({ error: '当前处理人不匹配，无法签收' }, 403);
  }

  if (order.status !== 'pending_receipt') {
    return c.json({ error: '只有待签收状态的单据才能签收' }, 400);
  }

  const materials = db.prepare(
    'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_type = ?'
  ).all(id, 'required');

  const missingMaterials = materials.filter(m => m.is_provided === 0);

  const newStatus = user.role === 'registrar' || user.role === 'live_ops' ? 'processing' : 
                    user.role === 'supervisor' || user.role === 'selector' ? 'pending_review' : 'completed';
  
  const newHandler = user.role === 'registrar' || user.role === 'live_ops' ? 'supervisor' :
                     user.role === 'supervisor' || user.role === 'selector' ? 'reviewer' : 'archived';

  const updateSql = `
    UPDATE after_sales_orders 
    SET status = ?, current_handler = ?, version = version + 1, updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `;

  const result = db.prepare(updateSql).run(newStatus, newHandler, id, version);

  if (result.changes === 0) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark, old_status, new_status, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, '签收完成', user.name, user.role, remark || '', order.status, newStatus, order.version + 1);

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder),
    warning: missingMaterials.length > 0 ? `存在${missingMaterials.length}项缺失材料` : null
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

  if (order.status === 'pending_receipt') {
    return c.json({ error: '待签收状态不能退回，请先签收' }, 400);
  }

  const prevHandler = user.role === 'supervisor' || user.role === 'selector' ? 'registrar' :
                      user.role === 'reviewer' || user.role === 'director' ? 'supervisor' : 'registrar';

  const updateSql = `
    UPDATE after_sales_orders 
    SET status = 'exception_return', current_handler = ?, version = version + 1, 
        audit_remark = ?, updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `;

  const result = db.prepare(updateSql).run(prevHandler, returnReason || remark, id, version);

  if (result.changes === 0) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark, old_status, new_status, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, '异常回传', user.name, user.role, returnReason || remark || '', order.status, 'exception_return', order.version + 1);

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

  if (user.role !== 'reviewer' && user.role !== 'director') {
    return c.json({ error: '只有复核负责人可以完成归档' }, 403);
  }

  if (order.status !== 'pending_review') {
    return c.json({ error: '只有待复核状态的单据才能完成归档' }, 400);
  }

  const updateSql = `
    UPDATE after_sales_orders 
    SET status = 'completed', current_handler = 'archived', version = version + 1, 
        updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `;

  const result = db.prepare(updateSql).run(id, version);

  if (result.changes === 0) {
    return c.json({ error: '版本冲突，请刷新页面后重试', type: 'version_conflict' }, 409);
  }

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark, old_status, new_status, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, '归档完成', user.name, user.role, remark || '', order.status, 'completed', order.version + 1);

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder)
  });
});

orders.post('/batch-action', async (c) => {
  const user = c.get('user');
  const { ids, action, remark } = await c.req.json();

  if (!ids || ids.length === 0) {
    return c.json({ error: '请选择要操作的单据' }, 400);
  }

  const results = {
    success: [],
    failed: []
  };

  for (const id of ids) {
    try {
      const order = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);
      
      if (!order) {
        results.failed.push({ id, reason: '单据不存在' });
        continue;
      }

      const handler = getHandlerByRole(user.role);
      if (order.current_handler !== handler) {
        results.failed.push({ id, reason: '当前处理人不匹配' });
        continue;
      }

      if (action === 'receipt') {
        if (order.status !== 'pending_receipt') {
          results.failed.push({ id, order_no: order.order_no, reason: '非待签收状态' });
          continue;
        }

        const newStatus = user.role === 'registrar' || user.role === 'live_ops' ? 'processing' : 
                          user.role === 'supervisor' || user.role === 'selector' ? 'pending_review' : 'completed';
        const newHandler = user.role === 'registrar' || user.role === 'live_ops' ? 'supervisor' :
                           user.role === 'supervisor' || user.role === 'selector' ? 'reviewer' : 'archived';

        db.prepare(`
          UPDATE after_sales_orders 
          SET status = ?, current_handler = ?, version = version + 1, updated_at = datetime('now')
          WHERE id = ?
        `).run(newStatus, newHandler, id);

        db.prepare(`
          INSERT INTO after_sales_audit_logs 
          (order_id, action, operator, operator_role, remark, old_status, new_status, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, '批量签收', user.name, user.role, remark || '', order.status, newStatus, order.version + 1);

        results.success.push(id);
      } else if (action === 'return') {
        const prevHandler = user.role === 'supervisor' || user.role === 'selector' ? 'registrar' :
                            user.role === 'reviewer' || user.role === 'director' ? 'supervisor' : 'registrar';

        db.prepare(`
          UPDATE after_sales_orders 
          SET status = 'exception_return', current_handler = ?, version = version + 1, 
              audit_remark = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(prevHandler, remark || '', id);

        db.prepare(`
          INSERT INTO after_sales_audit_logs 
          (order_id, action, operator, operator_role, remark, old_status, new_status, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, '批量退回', user.name, user.role, remark || '', order.status, 'exception_return', order.version + 1);

        results.success.push(id);
      }
    } catch (error) {
      results.failed.push({ id, reason: error.message });
    }
  }

  return c.json({
    success: true,
    results,
    successCount: results.success.length,
    failedCount: results.failed.length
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

  if (evidenceType === 'customer_visit') {
    const material = db.prepare(
      'SELECT * FROM after_sales_materials WHERE order_id = ? AND material_name LIKE ?'
    ).get(id, '%客服回访%');
    
    if (material) {
      db.prepare(`
        UPDATE after_sales_materials 
        SET is_provided = 1, missing_reason = ''
        WHERE id = ?
      `).run(material.id);
    }
  }

  db.prepare(`
    INSERT INTO after_sales_audit_logs 
    (order_id, action, operator, operator_role, remark)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, '补充证据', user.name, user.role, `补充了${evidenceType}证据`);

  const updatedOrder = db.prepare('SELECT * FROM after_sales_orders WHERE id = ?').get(id);

  return c.json({
    success: true,
    order: buildOrderResponse(updatedOrder)
  });
});

orders.post('/:id/materials/check', async (c) => {
  const user = c.get('user');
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

const Router = require('koa-router');
const db = require('../database/db');
const dayjs = require('dayjs');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');
const { getStatusName } = require('../utils/stateMachine');
const { addAuditLog, addProcessingRecord, executeOrderAction, persistBatchFailure } = require('../services/orderService');
const config = require('../config');

const router = new Router({ prefix: '/api/orders' });

router.get('/', authMiddleware, async (ctx) => {
  const user = ctx.state.user;
  const { 
    page = 1, 
    pageSize = 10, 
    status, 
    responsiblePerson, 
    priority,
    deadlineFrom,
    deadlineTo,
    keyword,
    venue,
    myTasks
  } = ctx.query;

  let where = [];
  let params = [];

  if (status) {
    where.push('status = ?');
    params.push(status);
  }

  if (responsiblePerson) {
    where.push('responsible_person = ?');
    params.push(responsiblePerson);
  }

  if (priority) {
    where.push('priority = ?');
    params.push(priority);
  }

  if (deadlineFrom) {
    where.push('deadline >= ?');
    params.push(deadlineFrom);
  }

  if (deadlineTo) {
    where.push('deadline <= ?');
    params.push(deadlineTo);
  }

  if (keyword) {
    where.push('(order_no LIKE ? OR title LIKE ? OR applicant LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  if (venue) {
    where.push('venue = ?');
    params.push(venue);
  }

  if (myTasks === 'true') {
    if (user.role === 'registrar') {
      where.push('(registrar = ? AND status IN (?, ?, ?, ?))');
      params.push(user.realName, 'draft', 'supplement_needed', 'pending_dispatch', 'processing');
    } else if (user.role === 'supervisor') {
      where.push('(supervisor = ? OR current_handler = ? OR status IN (?, ?))');
      params.push(user.realName, user.realName, 'pending_dispatch', 'processing');
    } else if (user.role === 'manager') {
      where.push('(manager = ? OR current_handler = ? OR status IN (?, ?, ?))');
      params.push(user.realName, user.realName, 'pending_review', 'completed', 'closed');
    }
  }

  const whereSql = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

  const countSql = `SELECT COUNT(*) as total FROM equipment_orders ${whereSql}`;
  const total = db.prepare(countSql).get(...params).total;

  const offset = (page - 1) * pageSize;
  const listSql = `
    SELECT * FROM equipment_orders 
    ${whereSql}
    ORDER BY 
      CASE priority 
        WHEN 'urgent' THEN 1 
        WHEN 'high' THEN 2 
        WHEN 'normal' THEN 3 
        WHEN 'low' THEN 4 
      END,
      created_at DESC
    LIMIT ? OFFSET ?
  `;
  
  const list = db.prepare(listSql).all(...params, Number(pageSize), offset);

  const formattedList = list.map(item => ({
    ...item,
    statusName: getStatusName(item.status)
  }));

  ctx.body = {
    code: 200,
    data: {
      list: formattedList,
      total,
      page: Number(page),
      pageSize: Number(pageSize)
    }
  };
});

router.get('/:id', authMiddleware, async (ctx) => {
  const { id } = ctx.params;

  const order = db.prepare('SELECT * FROM equipment_orders WHERE id = ? OR order_no = ?').get(id, id);
  
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '单据不存在' };
    return;
  }

  const items = db.prepare('SELECT * FROM equipment_items WHERE order_id = ? ORDER BY id').get(order.id);
  const itemsList = db.prepare('SELECT * FROM equipment_items WHERE order_id = ? ORDER BY id').all(order.id);

  const records = db.prepare(`
    SELECT * FROM processing_records 
    WHERE order_id = ? 
    ORDER BY processing_time DESC
  `).all(order.id);

  const auditLogs = db.prepare(`
    SELECT * FROM audit_logs 
    WHERE order_id = ? 
    ORDER BY operation_time DESC
  `).all(order.id);

  const exceptionLogs = db.prepare(`
    SELECT * FROM exception_logs 
    WHERE order_id = ? 
    ORDER BY created_at DESC
  `).all(order.id);

  const attachments = db.prepare(`
    SELECT * FROM attachments 
    WHERE order_id = ? 
    ORDER BY upload_time DESC
  `).all(order.id);

  const user = ctx.state.user;
  let allowedActions = [];
  
  const statusActions = {
    draft: [{ action: 'submit', label: '提交审核', roles: ['registrar'] }],
    pending_dispatch: [
      { action: 'dispatch', label: '派发处理', roles: ['supervisor', 'manager'] },
      { action: 'return_to_draft', label: '退回草稿', roles: ['supervisor', 'manager'] }
    ],
    processing: [
      { action: 'submit_review', label: '提交复核', roles: ['supervisor'] },
      { action: 'return_supplement', label: '退回补正', roles: ['supervisor'] },
      { action: 'return_to_draft', label: '退回草稿', roles: ['supervisor'] }
    ],
    supplement_needed: [
      { action: 'resubmit', label: '重新提交', roles: ['registrar'] },
      { action: 'return_to_draft', label: '转为草稿', roles: ['registrar'] }
    ],
    pending_review: [
      { action: 'approve', label: '复核通过', roles: ['manager'] },
      { action: 'reject', label: '复核驳回', roles: ['manager'] },
      { action: 'return_supplement', label: '退回补正', roles: ['manager'] }
    ],
    returned: [
      { action: 'resubmit', label: '重新提交复核', roles: ['supervisor'] },
      { action: 'return_to_draft', label: '退回草稿', roles: ['supervisor'] }
    ],
    completed: [
      { action: 'close', label: '关闭归档', roles: ['manager'] },
      { action: 'reopen', label: '重新打开', roles: ['manager'] }
    ],
    closed: [{ action: 'reopen', label: '重新打开', roles: ['manager'] }]
  };

  const actions = statusActions[order.status] || [];
  allowedActions = actions.filter(a => a.roles.includes(user.role));

  ctx.body = {
    code: 200,
    data: {
      ...order,
      statusName: getStatusName(order.status),
      items: itemsList,
      processingRecords: records,
      auditLogs,
      exceptionLogs,
      attachments,
      allowedActions
    }
  };
});

router.post('/', authMiddleware, roleMiddleware('registrar'), async (ctx) => {
  const user = ctx.state.user;
  const data = ctx.request.body;

  if (!data.title || !data.applicant || !data.venue || !data.borrow_date) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '必填项不能为空' };
    return;
  }

  const orderNo = 'EQ' + dayjs().format('YYYYMMDDHHmmss') + Math.floor(Math.random() * 1000).toString().padStart(3, '0');

  const insertOrder = db.prepare(`
    INSERT INTO equipment_orders 
    (order_no, title, applicant, applicant_dept, applicant_phone, venue, borrow_date, return_date, deadline, priority, status, current_handler, responsible_person, registrar, borrow_purpose, equipment_count, total_value, source, created_by, updated_by)
    VALUES 
    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, 'manual_create', ?, ?)
  `);

  const result = insertOrder.run(
    orderNo,
    data.title,
    data.applicant,
    data.applicant_dept || '',
    data.applicant_phone || '',
    data.venue,
    data.borrow_date,
    data.return_date || null,
    data.deadline || null,
    data.priority || 'normal',
    null,
    user.realName,
    user.realName,
    data.borrow_purpose || '',
    0,
    0,
    user.realName,
    user.realName
  );

  const orderId = result.lastInsertRowid;

  if (data.items && data.items.length > 0) {
    const insertItem = db.prepare(`
      INSERT INTO equipment_items 
      (order_id, order_no, equipment_name, equipment_code, specification, quantity, unit, unit_price, total_price, borrow_condition, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let totalQty = 0;
    let totalValue = 0;

    data.items.forEach(item => {
      const unitPrice = Number(item.unit_price) || 0;
      const qty = Number(item.quantity) || 0;
      const totalPrice = unitPrice * qty;
      
      insertItem.run(
        orderId,
        orderNo,
        item.equipment_name,
        item.equipment_code || '',
        item.specification || '',
        qty,
        item.unit || '',
        unitPrice,
        totalPrice,
        item.borrow_condition || '',
        item.remark || ''
      );
      
      totalQty += qty;
      totalValue += totalPrice;
    });

    db.prepare('UPDATE equipment_orders SET equipment_count = ?, total_value = ? WHERE id = ?')
      .run(totalQty, totalValue, orderId);
  }

  addProcessingRecord(orderId, orderNo, '创建单据', null, 'draft', user.realName, user.role, '手工创建', 1);
  addAuditLog(orderId, orderNo, '创建单据', user.realName, user.role, '创建器材借用单');

  ctx.body = {
    code: 200,
    message: '创建成功',
    data: { id: orderId, order_no: orderNo }
  };
});

router.put('/:id', authMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const user = ctx.state.user;
  const data = ctx.request.body;

  const order = db.prepare('SELECT * FROM equipment_orders WHERE id = ?').get(id);
  
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '单据不存在' };
    return;
  }

  if (order.status !== 'draft' && user.role === 'registrar') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '只有草稿状态的单据可以编辑' };
    return;
  }

  const updatableFields = [
    'title', 'applicant', 'applicant_dept', 'applicant_phone',
    'venue', 'borrow_date', 'return_date', 'deadline',
    'priority', 'borrow_purpose', 'responsible_person'
  ];

  const updateFields = [];
  const updateValues = [];

  updatableFields.forEach(field => {
    if (data[field] !== undefined) {
      updateFields.push(`${field} = ?`);
      updateValues.push(data[field]);
    }
  });

  if (updateFields.length > 0) {
    updateFields.push('updated_at = datetime("now", "localtime")');
    updateFields.push('updated_by = ?');
    updateValues.push(user.realName);
    updateValues.push(id);

    const sql = `UPDATE equipment_orders SET ${updateFields.join(', ')} WHERE id = ?`;
    db.prepare(sql).run(...updateValues, id);
  }

  if (data.items !== undefined) {
    db.prepare('DELETE FROM equipment_items WHERE order_id = ?').run(id);
    
    if (data.items.length > 0) {
      const insertItem = db.prepare(`
        INSERT INTO equipment_items 
        (order_id, order_no, equipment_name, equipment_code, specification, quantity, unit, unit_price, total_price, borrow_condition, return_condition, is_damaged, damage_description, loss_amount, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      let totalQty = 0;
      let totalValue = 0;

      data.items.forEach(item => {
        const unitPrice = Number(item.unit_price) || 0;
        const qty = Number(item.quantity) || 0;
        const totalPrice = unitPrice * qty;
        
        insertItem.run(
          id,
          order.order_no,
          item.equipment_name,
          item.equipment_code || '',
          item.specification || '',
          qty,
          item.unit || '',
          unitPrice,
          totalPrice,
          item.borrow_condition || '',
          item.return_condition || '',
          item.is_damaged || 0,
          item.damage_description || '',
          item.loss_amount || 0,
          item.remark || ''
        );
        
        totalQty += qty;
        totalValue += totalPrice;
      });

      db.prepare('UPDATE equipment_orders SET equipment_count = ?, total_value = ? WHERE id = ?')
        .run(totalQty, totalValue, id);
    }
  }

  addAuditLog(id, order.order_no, '编辑单据', user.realName, user.role, '修改单据信息');

  ctx.body = {
    code: 200,
    message: '更新成功'
  };
});

router.post('/:id/action', authMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const user = ctx.state.user;
  const { action, opinion, version, evidence, return_status, acceptance_result, loss_confirmation, has_loss, loss_amount, items } = ctx.request.body;

  const result = executeOrderAction(
    id, action, user,
    opinion, version, evidence,
    { return_status, acceptance_result, loss_confirmation, has_loss, loss_amount, items }
  );

  if (!result.success) {
    const codeMap = {
      'NOT_FOUND': 404,
      'PERMISSION_DENIED': 403,
      'HANDLER_MISMATCH': 403,
      'VERSION_CONFLICT': 409,
      'OPINION_REQUIRED': 400,
      'EVIDENCE_REQUIRED': 400,
      'RETURN_STATUS_REQUIRED': 400,
      'LOSS_CONFIRMATION_REQUIRED': 400,
      'INVALID_TRANSITION': 400
    };
    ctx.status = codeMap[result.validation.code] || 400;
    ctx.body = { 
      code: ctx.status, 
      message: result.validation.message,
      errorCode: result.validation.code,
      currentVersion: result.validation.currentVersion
    };
    return;
  }

  ctx.body = {
    code: 200,
    message: '操作成功',
    data: {
      id,
      order_no: result.order.order_no,
      status: result.nextStatus,
      statusName: result.statusName,
      version: result.newVersion,
      audit_remark: result.auditRemark
    }
  };
});

router.post('/batch/action', authMiddleware, async (ctx) => {
  const user = ctx.state.user;
  const {
    ids, action, opinion,
    return_status, acceptance_result, loss_confirmation,
    has_loss, loss_amount, evidence
  } = ctx.request.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '请选择要操作的单据' };
    return;
  }

  const batchNo = 'BATCH' + dayjs().format('YYYYMMDDHHmmss');
  const extra = {
    return_status, acceptance_result, loss_confirmation,
    has_loss, loss_amount
  };

  const results = [];
  let successCount = 0;
  let failCount = 0;

  for (const id of ids) {
    try {
      const result = executeOrderAction(
        id, action, user, opinion, undefined, evidence, extra
      );

      if (!result.success) {
        const order = result.validation?.order;
        persistBatchFailure(
          order, action, user, result.validation,
          { batchNo, opinion }
        );

        results.push({
          id,
          orderNo: order?.order_no,
          success: false,
          message: result.validation.message,
          errorCode: result.validation.code,
          batchNo,
          retryStatus: 'pending'
        });
        failCount++;
        continue;
      }

      results.push({
        id,
        orderNo: result.order.order_no,
        success: true,
        message: '操作成功',
        status: result.nextStatus,
        statusName: result.statusName,
        version: result.newVersion,
        auditRemark: result.auditRemark,
        batchNo
      });
      successCount++;

    } catch (err) {
      const order = db.prepare('SELECT * FROM equipment_orders WHERE id = ?').get(id);
      persistBatchFailure(
        order, action, user,
        { code: 'SYSTEM_ERROR', message: err.message || '系统错误' },
        { batchNo, opinion }
      );

      results.push({
        id,
        orderNo: order?.order_no,
        success: false,
        message: err.message || '系统错误',
        errorCode: 'SYSTEM_ERROR',
        batchNo,
        retryStatus: 'pending'
      });
      failCount++;
    }
  }

  ctx.body = {
    code: 200,
    message: `批量操作完成：成功${successCount}条，失败${failCount}条`,
    data: {
      batchNo,
      total: ids.length,
      successCount,
      failCount,
      results
    }
  };
});

router.get('/stats/summary', authMiddleware, async (ctx) => {
  const user = ctx.state.user;

  const stats = db.prepare(`
    SELECT 
      status,
      COUNT(*) as count
    FROM equipment_orders
    GROUP BY status
  `).all();

  const statusMap = {
    draft: '草稿',
    pending_dispatch: '待派发',
    processing: '处理中',
    supplement_needed: '需补正',
    pending_review: '待复核',
    returned: '已退回',
    completed: '已完成',
    closed: '已关闭'
  };

  const formattedStats = {};
  Object.keys(statusMap).forEach(key => {
    const item = stats.find(s => s.status === key);
    formattedStats[key] = {
      label: statusMap[key],
      count: item ? item.count : 0
    };
  });

  let myTaskCount = 0;
  if (user.role === 'registrar') {
    myTaskCount = db.prepare(`
      SELECT COUNT(*) as count FROM equipment_orders 
      WHERE registrar = ? AND status IN ('draft', 'supplement_needed')
    `).get(user.realName).count;
  } else if (user.role === 'supervisor') {
    myTaskCount = db.prepare(`
      SELECT COUNT(*) as count FROM equipment_orders 
      WHERE status IN ('pending_dispatch', 'processing')
    `).get().count;
  } else if (user.role === 'manager') {
    myTaskCount = db.prepare(`
      SELECT COUNT(*) as count FROM equipment_orders 
      WHERE status IN ('pending_review', 'completed')
    `).get().count;
  }

  const overdueCount = db.prepare(`
    SELECT COUNT(*) as count FROM equipment_orders
    WHERE status NOT IN ('completed', 'closed')
    AND deadline IS NOT NULL
    AND deadline < datetime('now', 'localtime')
  `).get().count;

  ctx.body = {
    code: 200,
    data: {
      statusStats: formattedStats,
      myTaskCount,
      overdueCount,
      totalCount: stats.reduce((sum, s) => sum + s.count, 0)
    }
  };
});

module.exports = router;

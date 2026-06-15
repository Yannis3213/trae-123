const Router = require('koa-router');
const db = require('../database/db');
const dayjs = require('dayjs');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');
const { validateStateTransition, getStatusName, getNextStatus, getRoleName, getAuditRemark, getActionLabel } = require('../utils/stateMachine');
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

  const validation = validateStateTransition(
    id, action, user.id, user.role, user.realName, 
    version, opinion, evidence,
    { return_status, acceptance_result, loss_confirmation, has_loss, loss_amount, items }
  );
  
  if (!validation.valid) {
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
    ctx.status = codeMap[validation.code] || 400;
    ctx.body = { 
      code: ctx.status, 
      message: validation.message,
      errorCode: validation.code,
      currentVersion: validation.currentVersion
    };
    return;
  }

  const order = validation.order;
  const actionConfig = validation.actionConfig;
  const nextStatus = validation.nextStatus;
  const newVersion = validation.currentVersion + 1;

  let currentHandler = null;
  let supervisor = order.supervisor;
  let manager = order.manager;
  let exceptionReason = order.exception_reason;

  if (actionConfig) {
    if (actionConfig.autoSetHandler) {
      if (actionConfig.autoSetHandler === 'supervisor') {
        currentHandler = order.supervisor;
      } else {
        currentHandler = actionConfig.autoSetHandler;
      }
    }
    if (actionConfig.setHandlerToCurrentUser) {
      currentHandler = user.realName;
    }
    if (actionConfig.setSupervisor) {
      supervisor = supervisor || '李主管';
    }
    if (actionConfig.setManager) {
      manager = manager || '王经理';
    }
    if (actionConfig.clearHandler) {
      currentHandler = null;
    }
    if (actionConfig.setExceptionReason && opinion) {
      exceptionReason = opinion;
    }
    if (actionConfig.clearException) {
      exceptionReason = '';
    }
  }

  const updateFields = [
    'status = ?',
    'version = ?',
    'current_handler = ?',
    'updated_at = datetime("now", "localtime")',
    'updated_by = ?'
  ];
  const updateValues = [nextStatus, newVersion, currentHandler, user.realName];

  if (supervisor) {
    updateFields.push('supervisor = ?');
    updateValues.push(supervisor);
  }
  if (manager) {
    updateFields.push('manager = ?');
    updateValues.push(manager);
  }
  if (exceptionReason !== undefined) {
    updateFields.push('exception_reason = ?');
    updateValues.push(exceptionReason || '');
  }

  if (return_status !== undefined) {
    updateFields.push('return_status = ?');
    updateValues.push(return_status);
  }
  if (acceptance_result !== undefined) {
    updateFields.push('acceptance_result = ?');
    updateValues.push(acceptance_result);
  }
  if (has_loss !== undefined) {
    updateFields.push('has_loss = ?');
    updateValues.push(has_loss);
  }
  if (loss_amount !== undefined) {
    updateFields.push('loss_amount = ?');
    updateValues.push(loss_amount);
  }
  if (loss_confirmation !== undefined) {
    updateFields.push('loss_confirmation = ?');
    updateValues.push(loss_confirmation);
  }
  if (opinion) {
    updateFields.push('handling_opinion = ?');
    updateValues.push(opinion);
  }

  updateValues.push(id);

  const sql = `UPDATE equipment_orders SET ${updateFields.join(', ')} WHERE id = ?`;
  db.prepare(sql).run(...updateValues);

  if (items && items.length > 0) {
    db.prepare('DELETE FROM equipment_items WHERE order_id = ?').run(id);
    
    const insertItem = db.prepare(`
      INSERT INTO equipment_items 
      (order_id, order_no, equipment_name, equipment_code, specification, quantity, unit, unit_price, total_price, borrow_condition, return_condition, is_damaged, damage_description, loss_amount, remark, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
    `);

    let totalQty = 0;
    let totalValue = 0;
    let totalLoss = 0;
    let hasDamage = 0;

    items.forEach(item => {
      const unitPrice = Number(item.unit_price) || 0;
      const qty = Number(item.quantity) || 0;
      const totalPrice = unitPrice * qty;
      const lossAmt = Number(item.loss_amount) || 0;
      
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
        lossAmt,
        item.remark || ''
      );
      
      totalQty += qty;
      totalValue += totalPrice;
      if (lossAmt > 0) totalLoss += lossAmt;
      if (item.is_damaged) hasDamage = 1;
    });

    db.prepare(`
      UPDATE equipment_orders 
      SET equipment_count = ?, total_value = ?, has_loss = ?, loss_amount = ?
      WHERE id = ?
    `).run(totalQty, totalValue, hasDamage, totalLoss, id);
  }

  addProcessingRecord(
    id, order.order_no, 
    getActionLabel(action), 
    order.status, nextStatus,
    user.realName, user.role,
    opinion || '',
    newVersion
  );

  const auditRemark = getAuditRemark(nextStatus);
  const oldAudit = order.audit_remark || '';
  const newAudit = oldAudit && auditRemark ? `${oldAudit} → ${auditRemark}` : (auditRemark || oldAudit);
  
  if (newAudit && newAudit !== oldAudit) {
    db.prepare('UPDATE equipment_orders SET audit_remark = ? WHERE id = ?')
      .run(newAudit, id);
  }

  addAuditLog(id, order.order_no, getActionLabel(action), user.realName, user.role, auditRemark || getActionLabel(action));

  if (action === 'return_supplement' || action === 'reject') {
    addExceptionLog(
      id, order.order_no,
      action === 'return_supplement' ? 'supplement_needed' : 'review_rejected',
      action === 'return_supplement' ? 'E001' : 'E004',
      opinion || getActionLabel(action),
      user.realName, user.role,
      'handling_evidence'
    );
  }

  if (validation.code === 'VERSION_CONFLICT') {
    addExceptionLog(id, order.order_no, 'version_conflict', 'E003', 
      `版本冲突：当前版本v${order.version}，提交版本v${version}`, 
      user.realName, user.role, 'version_check');
  }

  ctx.body = {
    code: 200,
    message: '操作成功',
    data: {
      id,
      order_no: order.order_no,
      status: nextStatus,
      statusName: getStatusName(nextStatus),
      version: newVersion,
      audit_remark: newAudit
    }
  };
});

router.post('/batch/action', authMiddleware, async (ctx) => {
  const user = ctx.state.user;
  const { ids, action, opinion } = ctx.request.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '请选择要操作的单据' };
    return;
  }

  const results = [];
  let successCount = 0;
  let failCount = 0;

  for (const id of ids) {
    try {
      const validation = validateStateTransition(
        id, action, user.id, user.role, user.realName,
        undefined, opinion, undefined
      );
      
      if (!validation.valid) {
        const order = validation.order;
        results.push({ 
          id, 
          orderNo: order?.order_no,
          success: false, 
          message: validation.message,
          errorCode: validation.code
        });
        failCount++;
        continue;
      }

      const order = validation.order;
      const actionConfig = validation.actionConfig;
      const nextStatus = validation.nextStatus;
      const newVersion = validation.currentVersion + 1;

      let currentHandler = null;
      let supervisor = order.supervisor;
      let manager = order.manager;
      let exceptionReason = order.exception_reason;

      if (actionConfig) {
        if (actionConfig.autoSetHandler) {
          if (actionConfig.autoSetHandler === 'supervisor') {
            currentHandler = order.supervisor;
          } else {
            currentHandler = actionConfig.autoSetHandler;
          }
        }
        if (actionConfig.setHandlerToCurrentUser) {
          currentHandler = user.realName;
        }
        if (actionConfig.setSupervisor) {
          supervisor = supervisor || '李主管';
        }
        if (actionConfig.setManager) {
          manager = manager || '王经理';
        }
        if (actionConfig.clearHandler) {
          currentHandler = null;
        }
        if (actionConfig.setExceptionReason && opinion) {
          exceptionReason = opinion;
        }
        if (actionConfig.clearException) {
          exceptionReason = '';
        }
      }

      const updateFields = [
        'status = ?',
        'version = ?',
        'current_handler = ?',
        'supervisor = ?',
        'manager = ?',
        'exception_reason = ?',
        'handling_opinion = ?',
        'updated_at = datetime("now", "localtime")',
        'updated_by = ?'
      ];
      const updateValues = [
        nextStatus, newVersion, currentHandler,
        supervisor || null, manager || null,
        exceptionReason || '', opinion || '',
        user.realName, id
      ];

      db.prepare(`
        UPDATE equipment_orders 
        SET ${updateFields.join(', ')}
        WHERE id = ?
      `).run(...updateValues);

      const auditRemark = getAuditRemark(nextStatus);
      const oldAudit = order.audit_remark || '';
      const newAudit = oldAudit && auditRemark ? `${oldAudit} → ${auditRemark}` : (auditRemark || oldAudit);
      
      if (newAudit && newAudit !== oldAudit) {
        db.prepare('UPDATE equipment_orders SET audit_remark = ? WHERE id = ?')
          .run(newAudit, id);
      }

      addProcessingRecord(
        id, order.order_no,
        `批量${getActionLabel(action)}`,
        order.status, nextStatus,
        user.realName, user.role,
        opinion || '批量操作',
        newVersion
      );

      addAuditLog(id, order.order_no, `批量${getActionLabel(action)}`, user.realName, user.role, '批量操作');

      if (action === 'return_supplement' || action === 'reject') {
        addExceptionLog(
          id, order.order_no,
          action === 'return_supplement' ? 'supplement_needed' : 'review_rejected',
          action === 'return_supplement' ? 'E001' : 'E004',
          opinion || `批量${getActionLabel(action)}`,
          user.realName, user.role,
          'batch_handling'
        );
      }

      results.push({
        id,
        orderNo: order.order_no,
        success: true,
        message: '操作成功',
        status: nextStatus,
        statusName: getStatusName(nextStatus),
        version: newVersion
      });
      successCount++;

    } catch (err) {
      results.push({ 
        id, 
        success: false, 
        message: err.message || '系统错误',
        errorCode: 'SYSTEM_ERROR'
      });
      failCount++;
    }
  }

  ctx.body = {
    code: 200,
    message: `批量操作完成：成功${successCount}条，失败${failCount}条`,
    data: {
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

function getActionLabel(action) {
  const actionMap = {
    submit: '提交审核',
    dispatch: '派发处理',
    submit_review: '提交复核',
    return_supplement: '退回补正',
    return_to_draft: '退回草稿',
    approve: '复核通过',
    reject: '复核驳回',
    resubmit: '重新提交',
    close: '关闭归档',
    reopen: '重新打开'
  };
  return actionMap[action] || action;
}

function addProcessingRecord(orderId, orderNo, action, fromStatus, toStatus, processor, processorRole, opinion, version) {
  db.prepare(`
    INSERT INTO processing_records 
    (order_id, order_no, action, from_status, to_status, processor, processor_role, processing_opinion, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(orderId, orderNo, action, fromStatus, toStatus, processor, processorRole, opinion, version);
}

function addAuditLog(orderId, orderNo, action, operator, operatorRole, remark) {
  db.prepare(`
    INSERT INTO audit_logs 
    (order_id, order_no, action, operator, operator_role, audit_remark)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(orderId, orderNo, action, operator, operatorRole, remark);
}

function addExceptionLog(orderId, orderNo, type, code, message, operator, operatorRole, evidence) {
  db.prepare(`
    INSERT INTO exception_logs 
    (order_id, order_no, exception_type, exception_code, exception_message, operator, operator_role, evidence_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(orderId, orderNo, type, code, message, operator, operatorRole, evidence);
}

module.exports = router;

const db = require('../database/db');
const {
  validateStateTransition,
  getStatusName,
  getActionLabel,
  getAuditRemark
} = require('../utils/stateMachine');

function addProcessingRecord(
  orderId, orderNo, action, fromStatus, toStatus,
  processor, processorRole, opinion, version,
  extra = {}
) {
  const {
    source, batchNo, success = 1, errorCode, errorMessage, retryStatus = 'done'
  } = extra;

  db.prepare(`
    INSERT INTO processing_records 
    (order_id, order_no, action, from_status, to_status, 
     processor, processor_role, processing_opinion, version,
     source, batch_no, success, error_code, error_message, retry_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId || null, orderNo || null, action, fromStatus || null, toStatus || null,
    processor, processorRole, opinion || null, version || null,
    source || null, batchNo || null, success ? 1 : 0,
    errorCode || null, errorMessage || null, retryStatus
  );
}

function addAuditLog(
  orderId, orderNo, action, operator, operatorRole, remark, batchNo,
  extra = {}
) {
  const { source, success = 1, errorCode, retryStatus = 'done' } = extra;

  db.prepare(`
    INSERT INTO audit_logs 
    (order_id, order_no, action, operator, operator_role, 
     audit_remark, batch_no, source, success, error_code, retry_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId || null, orderNo || null, action, operator, operatorRole || null,
    remark || null, batchNo || null, source || null,
    success ? 1 : 0, errorCode || null, retryStatus
  );
}

function addExceptionLog(
  orderId, orderNo, type, code, message,
  operator, operatorRole, evidence, batchNo,
  extra = {}
) {
  const {
    source, retryStatus = 'pending', retryCount = 0, lastRetryAt, exceptionDetail
  } = extra;

  db.prepare(`
    INSERT INTO exception_logs 
    (order_id, order_no, exception_type, exception_code, exception_message, exception_detail,
     operator, operator_role, evidence_type, evidence_content, batch_no, source,
     retry_status, retry_count, last_retry_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId || null, orderNo || null, type, code || null, message, exceptionDetail || null,
    operator || null, operatorRole || null, evidence || null, null, batchNo || null, source || null,
    retryStatus, retryCount, lastRetryAt || null
  );
}

function addImportFailure(failure) {
  const {
    batchNo, source, rowNo, rowIndex, orderId, orderNo, offlineLedgerNo,
    failureType, failureCode, failureMessage, failureDetail, rawData, evidenceType,
    retryStatus = 'pending', retryCount = 0, operator, operatorRole
  } = failure;

  const result = db.prepare(`
    INSERT INTO import_failures 
    (batch_no, source, row_no, row_index, order_id, order_no, offline_ledger_no,
     failure_type, failure_code, failure_message, failure_detail, raw_data,
     evidence_type, retry_status, retry_count, operator, operator_role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    batchNo, source || null, rowNo || null, rowIndex !== undefined ? rowIndex : null,
    orderId || null, orderNo || null, offlineLedgerNo || null,
    failureType, failureCode || null, failureMessage, failureDetail || null,
    rawData ? JSON.stringify(rawData) : null,
    evidenceType || null, retryStatus, retryCount,
    operator || null, operatorRole || null
  );

  return result.lastInsertRowid;
}

function computeHandlerFields(actionConfig, order, userName) {
  let currentHandler = null;
  let supervisor = order.supervisor;
  let manager = order.manager;
  let exceptionReason = order.exception_reason;

  if (actionConfig) {
    if (actionConfig.autoSetHandler) {
      currentHandler = actionConfig.autoSetHandler === 'supervisor'
        ? order.supervisor
        : actionConfig.autoSetHandler;
    }
    if (actionConfig.setHandlerToCurrentUser) {
      currentHandler = userName;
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
    if (actionConfig.clearException) {
      exceptionReason = '';
    }
  }

  return { currentHandler, supervisor, manager, exceptionReason };
}

function persistOrderUpdate(id, order, nextStatus, newVersion, handlerFields, extraFields) {
  const { currentHandler, supervisor, manager, exceptionReason } = handlerFields;
  const {
    opinion,
    return_status,
    acceptance_result,
    loss_confirmation,
    has_loss,
    loss_amount,
    items
  } = extraFields;

  const updateFields = [
    'status = ?',
    'version = ?',
    'current_handler = ?',
    'updated_at = datetime("now", "localtime")',
    'updated_by = ?'
  ];
  const updateValues = [nextStatus, newVersion, currentHandler, extraFields.operator];

  if (supervisor) { updateFields.push('supervisor = ?'); updateValues.push(supervisor); }
  if (manager) { updateFields.push('manager = ?'); updateValues.push(manager); }
  if (exceptionReason !== undefined) { updateFields.push('exception_reason = ?'); updateValues.push(exceptionReason || ''); }
  if (return_status !== undefined) { updateFields.push('return_status = ?'); updateValues.push(return_status); }
  if (acceptance_result !== undefined) { updateFields.push('acceptance_result = ?'); updateValues.push(acceptance_result); }
  if (has_loss !== undefined) { updateFields.push('has_loss = ?'); updateValues.push(has_loss); }
  if (loss_amount !== undefined) { updateFields.push('loss_amount = ?'); updateValues.push(loss_amount); }
  if (loss_confirmation !== undefined) { updateFields.push('loss_confirmation = ?'); updateValues.push(loss_confirmation); }
  if (opinion) { updateFields.push('handling_opinion = ?'); updateValues.push(opinion); }

  updateValues.push(id);
  db.prepare(`UPDATE equipment_orders SET ${updateFields.join(', ')} WHERE id = ?`).run(...updateValues);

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
        id, order.order_no,
        item.equipment_name, item.equipment_code || '', item.specification || '',
        qty, item.unit || '', unitPrice, totalPrice,
        item.borrow_condition || '', item.return_condition || '',
        item.is_damaged || 0, item.damage_description || '',
        lossAmt, item.remark || ''
      );

      totalQty += qty;
      totalValue += totalPrice;
      if (lossAmt > 0) totalLoss += lossAmt;
      if (item.is_damaged) hasDamage = 1;
    });

    db.prepare('UPDATE equipment_orders SET equipment_count = ?, total_value = ?, has_loss = ?, loss_amount = ? WHERE id = ?')
      .run(totalQty, totalValue, hasDamage, totalLoss, id);
  }
}

function persistAuditTrail(id, order, action, nextStatus, newVersion, user, opinion, prefix, batchNo) {
  const label = prefix ? `${prefix}${getActionLabel(action)}` : getActionLabel(action);

  addProcessingRecord(
    id, order.order_no, label,
    order.status, nextStatus,
    user.realName, user.role,
    opinion || label,
    newVersion,
    { batchNo }
  );

  const auditRemark = getAuditRemark(nextStatus);
  const oldAudit = order.audit_remark || '';
  const newAudit = oldAudit && auditRemark ? `${oldAudit} → ${auditRemark}` : (auditRemark || oldAudit);

  if (newAudit && newAudit !== oldAudit) {
    db.prepare('UPDATE equipment_orders SET audit_remark = ? WHERE id = ?').run(newAudit, id);
  }

  addAuditLog(id, order.order_no, label, user.realName, user.role, auditRemark || label, batchNo);

  if (action === 'return_supplement' || action === 'reject') {
    addExceptionLog(
      id, order.order_no,
      action === 'return_supplement' ? 'supplement_needed' : 'review_rejected',
      action === 'return_supplement' ? 'E001' : 'E004',
      opinion || label,
      user.realName, user.role,
      `${prefix || ''}handling_evidence`,
      batchNo
    );
  }
}

function persistBatchFailure(order, action, user, validation, extra = {}) {
  const { batchNo, opinion } = extra;
  const label = `批量${getActionLabel(action)}`;
  const errorCode = validation?.code || 'UNKNOWN';
  const errorMessage = validation?.message || '操作失败';
  const fromStatus = order?.status;

  addProcessingRecord(
    order?.id || null, order?.order_no || null, label,
    fromStatus, null,
    user.realName, user.role,
    opinion || label,
    order?.version,
    {
      batchNo,
      success: 0,
      errorCode,
      errorMessage,
      retryStatus: 'pending'
    }
  );

  addAuditLog(
    order?.id || null, order?.order_no || null, label,
    user.realName, user.role,
    `操作失败：${errorMessage}`,
    batchNo,
    {
      success: 0,
      errorCode,
      retryStatus: 'pending'
    }
  );

  addExceptionLog(
    order?.id || null, order?.order_no || null,
    'batch_action_failed',
    errorCode,
    errorMessage,
    user.realName, user.role,
    'batch_action_evidence',
    batchNo,
    {
      retryStatus: 'pending',
      retryCount: 0,
      exceptionDetail: opinion ? `处理意见：${opinion}` : null
    }
  );
}

function persistImportFailure(failure, user, batchNo, source) {
  const {
    rowNo, rowIndex, orderId, orderNo, offlineLedgerNo,
    type, code, message, evidence, rawData
  } = failure;

  addImportFailure({
    batchNo,
    source,
    rowNo,
    rowIndex,
    orderId,
    orderNo,
    offlineLedgerNo,
    failureType: type,
    failureCode: code,
    failureMessage: message,
    rawData,
    evidenceType: evidence,
    retryStatus: 'pending',
    retryCount: 0,
    operator: user?.realName,
    operatorRole: user?.role
  });

  addExceptionLog(
    orderId, orderNo, type, code, message,
    user?.realName, user?.role, evidence, batchNo,
    {
      source,
      retryStatus: 'pending',
      retryCount: 0,
      exceptionDetail: rawData ? `原始数据：${JSON.stringify(rawData)}` : null
    }
  );

  addProcessingRecord(
    orderId, orderNo, '导入失败', null, null,
    user?.realName || 'system', user?.role || 'system',
    `${code}: ${message}`, 1,
    {
      source,
      batchNo,
      success: 0,
      errorCode: code,
      errorMessage: message,
      retryStatus: 'pending'
    }
  );

  addAuditLog(
    orderId, orderNo, '导入异常',
    user?.realName || 'system', user?.role || 'system',
    message, batchNo,
    {
      source,
      success: 0,
      errorCode: code,
      retryStatus: 'pending'
    }
  );
}

function executeOrderAction(id, action, user, opinion, version, evidence, extra) {
  const validation = validateStateTransition(
    id, action, user.id, user.role, user.realName,
    version, opinion, evidence, extra
  );

  if (!validation.valid) {
    return { success: false, validation };
  }

  const order = validation.order;
  const actionConfig = validation.actionConfig;
  const nextStatus = validation.nextStatus;
  const newVersion = validation.currentVersion + 1;

  const handlerFields = computeHandlerFields(actionConfig, order, user.realName);
  if (actionConfig?.setExceptionReason && opinion) {
    handlerFields.exceptionReason = opinion;
  }

  persistOrderUpdate(id, order, nextStatus, newVersion, handlerFields, {
    operator: user.realName,
    opinion,
    return_status: extra?.return_status,
    acceptance_result: extra?.acceptance_result,
    loss_confirmation: extra?.loss_confirmation,
    has_loss: extra?.has_loss,
    loss_amount: extra?.loss_amount,
    items: extra?.items
  });

  persistAuditTrail(id, order, action, nextStatus, newVersion, user, opinion, '', undefined);

  return {
    success: true,
    validation,
    order,
    nextStatus,
    newVersion,
    statusName: getStatusName(nextStatus),
    auditRemark: getAuditRemark(nextStatus)
  };
}

module.exports = {
  addProcessingRecord,
  addAuditLog,
  addExceptionLog,
  addImportFailure,
  computeHandlerFields,
  persistOrderUpdate,
  persistAuditTrail,
  persistBatchFailure,
  persistImportFailure,
  executeOrderAction
};

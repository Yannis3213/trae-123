const db = require('../config/database');

function writeAuditLog({
  orderId = null,
  user,
  action,
  actionDetail = null,
  oldStatus = null,
  newStatus = null,
  oldStage = null,
  newStage = null,
  fieldName = null,
  oldValue = null,
  newValue = null,
  ipAddress = null
}) {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (
      order_id, user_id, user_name, user_role, action, action_detail,
      old_status, new_status, old_stage, new_stage,
      field_name, old_value, new_value, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    orderId,
    user?.id || null,
    user?.name || null,
    user?.role || null,
    action,
    actionDetail,
    oldStatus,
    newStatus,
    oldStage,
    newStage,
    fieldName,
    oldValue ? String(oldValue) : null,
    newValue ? String(newValue) : null,
    ipAddress
  );
}

function writeProcessRecord({
  orderId,
  stage,
  action,
  actionType,
  user,
  content = null,
  evidenceDescription = null,
  exceptionReason = null
}) {
  const stmt = db.prepare(`
    INSERT INTO process_records (
      order_id, stage, action, action_type, operator_id, operator_name,
      operator_role, content, evidence_description, exception_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    orderId,
    stage,
    action,
    actionType,
    user?.id || null,
    user?.name || null,
    user?.role || null,
    content,
    evidenceDescription,
    exceptionReason
  );
}

module.exports = { writeAuditLog, writeProcessRecord };

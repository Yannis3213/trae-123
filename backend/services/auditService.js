const { getDb } = require('../db')
const config = require('../config')

function createAuditLog({
  applicationId,
  applicationNo,
  operationType,
  module,
  statusBefore,
  statusAfter,
  handlerBefore,
  handlerAfter,
  operator,
  operatorName,
  operatorRole,
  failureReason,
  remark,
  ipAddress
}) {
  const db = getDb()
  const stmt = db.prepare(`
    INSERT INTO audit_logs (
      application_id, application_no, operation_type, module,
      status_before, status_after,
      handler_before, handler_after,
      operator, operator_name,
      operator_role, failure_reason, remark, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const result = stmt.run(
    applicationId,
    applicationNo,
    operationType,
    module,
    statusBefore,
    statusAfter,
    handlerBefore || null,
    handlerAfter || null,
    operator,
    operatorName,
    operatorRole,
    failureReason,
    remark,
    ipAddress
  )
  return result.lastInsertRowid
}

function getAuditLogsByApplicationId(applicationId) {
  const db = getDb()
  return db.prepare(`
    SELECT * FROM audit_logs
    WHERE application_id = ?
    ORDER BY created_at DESC, id DESC
  `).all(applicationId)
}

function getAuditLogs({ page = 1, pageSize = 20, filters = {} } = {}) {
  const db = getDb()
  const where = []
  const params = []

  if (filters.applicationNo) {
    where.push('application_no LIKE ?')
    params.push(`%${filters.applicationNo}%`)
  }
  if (filters.operator) {
    where.push('operator_name LIKE ?')
    params.push(`%${filters.operator}%`)
  }
  if (filters.operationType) {
    where.push('operation_type = ?')
    params.push(filters.operationType)
  }
  if (filters.module) {
    where.push('module = ?')
    params.push(filters.module)
  }
  if (filters.startDate) {
    where.push('DATE(created_at) >= ?')
    params.push(filters.startDate)
  }
  if (filters.endDate) {
    where.push('DATE(created_at) <= ?')
    params.push(filters.endDate)
  }

  const whereSql = where.length > 0 ? 'WHERE ' + where.join(' AND ') : ''
  const countStmt = db.prepare(`
    SELECT COUNT(*) as total FROM audit_logs ${whereSql}
  `)
  const { total } = countStmt.get(...params)

  const offset = (page - 1) * pageSize
  const listStmt = db.prepare(`
    SELECT * FROM audit_logs
    ${whereSql}
    ORDER BY created_at DESC, id DESC
    LIMIT ? OFFSET ?
  `)
  const list = listStmt.all(...params, pageSize, offset)

  return { list, total, page, pageSize }
}

module.exports = {
  createAuditLog,
  getAuditLogsByApplicationId,
  getAuditLogs
}

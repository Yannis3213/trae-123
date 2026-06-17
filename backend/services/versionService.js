const { getDb } = require('../db')

function createVersion({
  applicationId,
  applicationNo,
  version,
  dataSnapshot,
  changedFields,
  statusBefore,
  statusAfter,
  handlerBefore,
  handlerAfter,
  operator,
  operatorName,
  operationRemark,
  failureReason
}) {
  const db = getDb()
  const stmt = db.prepare(`
    INSERT INTO vehicle_application_versions (
      application_id, application_no, version, data_snapshot,
      changed_fields, status_before, status_after,
      handler_before, handler_after,
      operator, operator_name, operation_remark, failure_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const result = stmt.run(
    applicationId,
    applicationNo,
    version,
    JSON.stringify(dataSnapshot),
    changedFields ? JSON.stringify(changedFields) : null,
    statusBefore,
    statusAfter,
    handlerBefore || null,
    handlerAfter || null,
    operator,
    operatorName,
    operationRemark,
    failureReason || null
  )
  return result.lastInsertRowid
}

function getVersionsByApplicationId(applicationId) {
  const db = getDb()
  const rows = db.prepare(`
    SELECT * FROM vehicle_application_versions
    WHERE application_id = ?
    ORDER BY version DESC, created_at DESC
  `).all(applicationId)

  return rows.map(row => ({
    ...row,
    data_snapshot: row.data_snapshot ? JSON.parse(row.data_snapshot) : null,
    changed_fields: row.changed_fields ? JSON.parse(row.changed_fields) : null
  }))
}

function compareData(oldData, newData) {
  const changes = {}
  const allKeys = new Set([...Object.keys(oldData || {}), ...Object.keys(newData || {})])

  const ignoreFields = [
    'id', 'version', 'created_at', 'updated_at', 'current_handler',
    'current_handler_name', 'status', 'exception_type', 'exception_remark'
  ]

  for (const key of allKeys) {
    if (ignoreFields.includes(key)) continue
    const oldVal = oldData?.[key]
    const newVal = newData?.[key]
    if (oldVal !== newVal) {
      changes[key] = { old: oldVal, new: newVal }
    }
  }

  return Object.keys(changes).length > 0 ? changes : null
}

function getDiff(oldData, newData) {
  const diff = []
  const fieldLabels = {
    applicant_dept: '申请部门',
    applicant_name: '申请人',
    applicant_phone: '联系电话',
    use_date: '用车日期',
    start_time: '开始时间',
    end_time: '结束时间',
    start_location: '出发地',
    end_location: '目的地',
    passenger_count: '乘车人数',
    use_reason: '用车事由',
    vehicle_plate: '车牌号',
    driver_name: '驾驶员',
    dispatch_remark: '调度备注',
    dispatch_time: '调度时间',
    start_mileage: '起始里程',
    end_mileage: '结束里程',
    total_mileage: '总里程',
    mileage_evidence: '里程回写证据',
    toll_fee: '过路费',
    parking_fee: '停车费',
    other_fee: '其他费用',
    mileage_remark: '里程备注'
  }

  const changes = compareData(oldData, newData)
  if (!changes) return []

  for (const [field, values] of Object.entries(changes)) {
    diff.push({
      field,
      label: fieldLabels[field] || field,
      oldValue: values.old,
      newValue: values.new
    })
  }

  return diff
}

module.exports = {
  createVersion,
  getVersionsByApplicationId,
  compareData,
  getDiff
}

const { getDb } = require('../db')
const config = require('../config')
const { createAuditLog } = require('./auditService')
const { createVersion, compareData, getVersionsByApplicationId } = require('./versionService')
const { getAuditLogsByApplicationId } = require('./auditService')
const { validateApplication, checkConflict } = require('./validationService')

function getApplicationById(id) {
  const db = getDb()
  return db.prepare(`
    SELECT * FROM vehicle_applications WHERE id = ? AND is_deleted = 0
  `).get(id)
}

function getApplicationByNo(applicationNo) {
  const db = getDb()
  return db.prepare(`
    SELECT * FROM vehicle_applications WHERE application_no = ? AND is_deleted = 0
  `).get(applicationNo)
}

function getApplications({ page = 1, pageSize = 20, filters = {} } = {}) {
  const db = getDb()
  const where = ['is_deleted = 0']
  const params = []

  if (filters.applicationNo) {
    where.push('application_no LIKE ?')
    params.push(`%${filters.applicationNo}%`)
  }
  if (filters.applicantDept) {
    where.push('applicant_dept LIKE ?')
    params.push(`%${filters.applicantDept}%`)
  }
  if (filters.applicantName) {
    where.push('applicant_name LIKE ?')
    params.push(`%${filters.applicantName}%`)
  }
  if (filters.status) {
    where.push('status = ?')
    params.push(filters.status)
  }
  if (filters.exceptionType) {
    where.push('exception_type = ?')
    params.push(filters.exceptionType)
  }
  if (filters.currentHandler) {
    where.push('current_handler = ?')
    params.push(filters.currentHandler)
  }
  if (filters.useDateStart) {
    where.push('use_date >= ?')
    params.push(filters.useDateStart)
  }
  if (filters.useDateEnd) {
    where.push('use_date <= ?')
    params.push(filters.useDateEnd)
  }
  if (filters.hasException !== undefined) {
    if (filters.hasException) {
      where.push('exception_type IS NOT NULL')
    } else {
      where.push('exception_type IS NULL')
    }
  }

  const whereSql = 'WHERE ' + where.join(' AND ')
  const countStmt = db.prepare(`
    SELECT COUNT(*) as total FROM vehicle_applications ${whereSql}
  `)
  const { total } = countStmt.get(...params)

  const offset = (page - 1) * pageSize
  const listStmt = db.prepare(`
    SELECT * FROM vehicle_applications
    ${whereSql}
    ORDER BY created_at DESC, id DESC
    LIMIT ? OFFSET ?
  `)
  const list = listStmt.all(...params, pageSize, offset)

  return { list, total, page, pageSize }
}

function exportApplications(filters = {}) {
  const db = getDb()
  const where = ['is_deleted = 0']
  const params = []

  if (filters.applicationNo) {
    where.push('application_no LIKE ?')
    params.push(`%${filters.applicationNo}%`)
  }
  if (filters.applicantDept) {
    where.push('applicant_dept LIKE ?')
    params.push(`%${filters.applicantDept}%`)
  }
  if (filters.applicantName) {
    where.push('applicant_name LIKE ?')
    params.push(`%${filters.applicantName}%`)
  }
  if (filters.status) {
    where.push('status = ?')
    params.push(filters.status)
  }
  if (filters.exceptionType) {
    where.push('exception_type = ?')
    params.push(filters.exceptionType)
  }
  if (filters.currentHandler) {
    where.push('current_handler = ?')
    params.push(filters.currentHandler)
  }
  if (filters.useDateStart) {
    where.push('use_date >= ?')
    params.push(filters.useDateStart)
  }
  if (filters.useDateEnd) {
    where.push('use_date <= ?')
    params.push(filters.useDateEnd)
  }

  const whereSql = 'WHERE ' + where.join(' AND ')
  const stmt = db.prepare(`
    SELECT
      application_no as '用车申请单号',
      applicant_dept as '申请部门',
      applicant_name as '申请人',
      applicant_phone as '联系电话',
      use_date as '用车日期',
      start_time as '开始时间',
      end_time as '结束时间',
      start_location as '出发地',
      end_location as '目的地',
      passenger_count as '乘车人数',
      use_reason as '用车事由',
      vehicle_plate as '车牌号',
      driver_name as '驾驶员',
      dispatch_remark as '调度备注',
      start_mileage as '起始里程',
      end_mileage as '结束里程',
      total_mileage as '总里程(km)',
      toll_fee as '过路费(元)',
      parking_fee as '停车费(元)',
      other_fee as '其他费用(元)',
      status as '状态',
      exception_type as '异常类型',
      exception_remark as '异常说明',
      current_handler_name as '当前处理人',
      created_by_name as '创建人',
      created_at as '创建时间',
      updated_at as '更新时间'
    FROM vehicle_applications
    ${whereSql}
    ORDER BY created_at DESC, id DESC
  `)
  return stmt.all(...params)
}

function createApplication(data, operator) {
  const db = getDb()
  const validation = validateApplication(data)
  if (validation.errors.length > 0) {
    throw new Error(validation.errors.join('；'))
  }

  const existing = getApplicationByNo(data.application_no)
  if (existing) {
    throw new Error(`用车申请单号 ${data.application_no} 已存在`)
  }

  const exception = validation.exceptions.length > 0 ? validation.exceptions[0] : null
  const currentHandler = operator.username

  const stmt = db.prepare(`
    INSERT INTO vehicle_applications (
      application_no, applicant_dept, applicant_name, applicant_phone,
      use_date, start_time, end_time, start_location, end_location,
      passenger_count, use_reason, vehicle_plate, driver_name,
      dispatch_remark, dispatch_time, start_mileage, end_mileage,
      total_mileage, mileage_evidence, toll_fee, parking_fee, other_fee,
      mileage_remark, status, current_handler, current_handler_name,
      version, exception_type, exception_remark, created_by, created_by_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const result = stmt.run(
    data.application_no,
    data.applicant_dept,
    data.applicant_name,
    data.applicant_phone || null,
    data.use_date,
    data.start_time,
    data.end_time,
    data.start_location,
    data.end_location,
    data.passenger_count || null,
    data.use_reason || null,
    data.vehicle_plate || null,
    data.driver_name || null,
    data.dispatch_remark || null,
    data.dispatch_time || null,
    data.start_mileage !== undefined ? data.start_mileage : null,
    data.end_mileage !== undefined ? data.end_mileage : null,
    data.total_mileage !== undefined ? data.total_mileage : null,
    data.mileage_evidence || null,
    data.toll_fee !== undefined ? data.toll_fee : null,
    data.parking_fee !== undefined ? data.parking_fee : null,
    data.other_fee !== undefined ? data.other_fee : null,
    data.mileage_remark || null,
    config.status.DRAFT,
    currentHandler,
    operator.name,
    1,
    exception ? exception.type : null,
    exception ? exception.message : null,
    operator.username,
    operator.name
  )

  const applicationId = result.lastInsertRowid
  const newApp = getApplicationById(applicationId)

  createVersion({
    applicationId,
    applicationNo: data.application_no,
    version: 1,
    dataSnapshot: newApp,
    operator: operator.username,
    operatorName: operator.name,
    operationRemark: '创建用车申请单'
  })

  createAuditLog({
    applicationId,
    applicationNo: data.application_no,
    operationType: '创建',
    module: config.modules.VEHICLE_APPLICATION,
    statusBefore: null,
    statusAfter: config.status.DRAFT,
    operator: operator.username,
    operatorName: operator.name,
    operatorRole: operator.role,
    remark: '创建用车申请单' + (exception ? '，存在异常：' + exception.message : '')
  })

  return newApp
}

function updateApplication(id, updates, operator, { expectedVersion = null } = {}) {
  const db = getDb()
  const existing = getApplicationById(id)
  if (!existing) {
    throw new Error('用车申请单不存在')
  }

  if (expectedVersion !== null) {
    const conflict = checkConflict(existing.version, expectedVersion)
    if (conflict.hasConflict) {
      throw new Error(conflict.message)
    }
  }

  const newData = { ...existing, ...updates }
  const validation = validateApplication(newData, { isUpdate: true, existingData: existing })
  if (validation.errors.length > 0) {
    throw new Error(validation.errors.join('；'))
  }

  const changedFields = compareData(existing, updates)
  if (!changedFields) {
    return existing
  }

  const exception = validation.exceptions.length > 0 ? validation.exceptions[0] : null
  const newVersion = existing.version + 1

  const updateStmt = db.prepare(`
    UPDATE vehicle_applications SET
      applicant_dept = COALESCE(?, applicant_dept),
      applicant_name = COALESCE(?, applicant_name),
      applicant_phone = COALESCE(?, applicant_phone),
      use_date = COALESCE(?, use_date),
      start_time = COALESCE(?, start_time),
      end_time = COALESCE(?, end_time),
      start_location = COALESCE(?, start_location),
      end_location = COALESCE(?, end_location),
      passenger_count = COALESCE(?, passenger_count),
      use_reason = COALESCE(?, use_reason),
      vehicle_plate = COALESCE(?, vehicle_plate),
      driver_name = COALESCE(?, driver_name),
      dispatch_remark = COALESCE(?, dispatch_remark),
      dispatch_time = COALESCE(?, dispatch_time),
      start_mileage = COALESCE(?, start_mileage),
      end_mileage = COALESCE(?, end_mileage),
      total_mileage = COALESCE(?, total_mileage),
      mileage_evidence = COALESCE(?, mileage_evidence),
      toll_fee = COALESCE(?, toll_fee),
      parking_fee = COALESCE(?, parking_fee),
      other_fee = COALESCE(?, other_fee),
      mileage_remark = COALESCE(?, mileage_remark),
      audit_remark = COALESCE(?, audit_remark),
      exception_type = ?,
      exception_remark = ?,
      version = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `)

  updateStmt.run(
    updates.applicant_dept !== undefined ? updates.applicant_dept : existing.applicant_dept,
    updates.applicant_name !== undefined ? updates.applicant_name : existing.applicant_name,
    updates.applicant_phone !== undefined ? updates.applicant_phone : existing.applicant_phone,
    updates.use_date !== undefined ? updates.use_date : existing.use_date,
    updates.start_time !== undefined ? updates.start_time : existing.start_time,
    updates.end_time !== undefined ? updates.end_time : existing.end_time,
    updates.start_location !== undefined ? updates.start_location : existing.start_location,
    updates.end_location !== undefined ? updates.end_location : existing.end_location,
    updates.passenger_count !== undefined ? updates.passenger_count : existing.passenger_count,
    updates.use_reason !== undefined ? updates.use_reason : existing.use_reason,
    updates.vehicle_plate !== undefined ? updates.vehicle_plate : existing.vehicle_plate,
    updates.driver_name !== undefined ? updates.driver_name : existing.driver_name,
    updates.dispatch_remark !== undefined ? updates.dispatch_remark : existing.dispatch_remark,
    updates.dispatch_time !== undefined ? updates.dispatch_time : existing.dispatch_time,
    updates.start_mileage !== undefined ? updates.start_mileage : existing.start_mileage,
    updates.end_mileage !== undefined ? updates.end_mileage : existing.end_mileage,
    updates.total_mileage !== undefined ? updates.total_mileage : existing.total_mileage,
    updates.mileage_evidence !== undefined ? updates.mileage_evidence : existing.mileage_evidence,
    updates.toll_fee !== undefined ? updates.toll_fee : existing.toll_fee,
    updates.parking_fee !== undefined ? updates.parking_fee : existing.parking_fee,
    updates.other_fee !== undefined ? updates.other_fee : existing.other_fee,
    updates.mileage_remark !== undefined ? updates.mileage_remark : existing.mileage_remark,
    updates.audit_remark !== undefined ? updates.audit_remark : existing.audit_remark,
    exception ? exception.type : existing.exception_type,
    exception ? exception.message : existing.exception_remark,
    newVersion,
    id
  )

  const updated = getApplicationById(id)

  createVersion({
    applicationId: id,
    applicationNo: existing.application_no,
    version: newVersion,
    dataSnapshot: updated,
    changedFields,
    operator: operator.username,
    operatorName: operator.name,
    operationRemark: updates.audit_remark || '修改用车申请单'
  })

  createAuditLog({
    applicationId: id,
    applicationNo: existing.application_no,
    operationType: '修改',
    module: config.modules.VEHICLE_APPLICATION,
    statusBefore: existing.status,
    statusAfter: updated.status,
    operator: operator.username,
    operatorName: operator.name,
    operatorRole: operator.role,
    remark: '修改字段：' + Object.keys(changedFields).join('、') + (exception ? '；异常：' + exception.message : '')
  })

  return updated
}

function updateStatus(id, targetStatus, operator, { remark = '', expectedVersion = null } = {}) {
  const db = getDb()
  const existing = getApplicationById(id)
  if (!existing) {
    throw new Error('用车申请单不存在')
  }

  if (expectedVersion !== null) {
    const conflict = checkConflict(existing.version, expectedVersion)
    if (conflict.hasConflict) {
      throw new Error(conflict.message)
    }
  }

  const statusFlow = {
    [config.status.DRAFT]: [config.status.PENDING_REVIEW],
    [config.status.PENDING_REVIEW]: [config.status.ARCHIVED, config.status.DRAFT]
  }

  const allowedTransitions = statusFlow[existing.status] || []
  if (!allowedTransitions.includes(targetStatus)) {
    throw new Error(`无法从「${existing.status}」变更为「${targetStatus}」`)
  }

  if (targetStatus === config.status.PENDING_REVIEW && existing.exception_type === config.exceptionTypes.MISSING_MATERIALS) {
    if (!existing.mileage_evidence) {
      throw new Error('缺少里程回写证据，无法提交复核。请补充油费发票、高速通行记录等证明材料')
    }
  }

  let currentHandler = null
  let currentHandlerName = null
  let operationType = ''
  let module = config.modules.VEHICLE_APPLICATION

  const handlerMap = {
    [config.roles.ADMIN_STAFF]: 'admin_staff_01',
    [config.roles.LOGISTICS_SUPERVISOR]: 'logistics_sup_01',
    [config.roles.ADMIN_MANAGER]: 'admin_mgr_01'
  }

  const handlerNameMap = {
    [config.roles.ADMIN_STAFF]: '张专员',
    [config.roles.LOGISTICS_SUPERVISOR]: '李主管',
    [config.roles.ADMIN_MANAGER]: '王经理'
  }

  switch (targetStatus) {
    case config.status.PENDING_REVIEW:
      currentHandler = handlerMap[config.roles.LOGISTICS_SUPERVISOR]
      currentHandlerName = handlerNameMap[config.roles.LOGISTICS_SUPERVISOR]
      operationType = '提交复核'
      break
    case config.status.ARCHIVED:
      operationType = '归档确认'
      module = config.modules.MILEAGE_WRITEBACK
      break
    case config.status.DRAFT:
      currentHandler = handlerMap[config.roles.ADMIN_STAFF]
      currentHandlerName = handlerNameMap[config.roles.ADMIN_STAFF]
      if (existing.status === config.status.PENDING_REVIEW && remark) {
        operationType = '复核退回'
        module = config.modules.VEHICLE_DISPATCH
      } else {
        operationType = '重新编辑'
      }
      break
  }

  let newExceptionType = existing.exception_type
  let newExceptionRemark = existing.exception_remark

  if (targetStatus === config.status.ARCHIVED) {
    newExceptionType = null
    newExceptionRemark = null
  }

  if (targetStatus === config.status.DRAFT && existing.status === config.status.PENDING_REVIEW && remark) {
    newExceptionType = config.exceptionTypes.RETURNED
    newExceptionRemark = remark
  }

  if (targetStatus === config.status.PENDING_REVIEW) {
    newExceptionType = null
    newExceptionRemark = null
  }

  const newVersion = existing.version + 1
  const updateStmt = db.prepare(`
    UPDATE vehicle_applications SET
      status = ?,
      current_handler = ?,
      current_handler_name = ?,
      exception_type = ?,
      exception_remark = ?,
      audit_remark = ?,
      version = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `)

  updateStmt.run(
    targetStatus,
    currentHandler,
    currentHandlerName,
    newExceptionType,
    newExceptionRemark,
    remark,
    newVersion,
    id
  )

  const updated = getApplicationById(id)

  let versionRemark = operationType
  if (targetStatus === config.status.DRAFT && existing.status === config.status.PENDING_REVIEW && remark) {
    versionRemark = `复核退回：${remark}`
  } else if (targetStatus === config.status.ARCHIVED && remark) {
    versionRemark = `归档确认：${remark}`
  } else if (remark) {
    versionRemark = `${operationType}：${remark}`
  }

  createVersion({
    applicationId: id,
    applicationNo: existing.application_no,
    version: newVersion,
    dataSnapshot: updated,
    statusBefore: existing.status,
    statusAfter: targetStatus,
    handlerBefore: existing.current_handler_name || existing.current_handler,
    handlerAfter: currentHandlerName || null,
    operator: operator.username,
    operatorName: operator.name,
    operationRemark: versionRemark
  })

  createAuditLog({
    applicationId: id,
    applicationNo: existing.application_no,
    operationType,
    module,
    statusBefore: existing.status,
    statusAfter: targetStatus,
    handlerBefore: existing.current_handler_name || existing.current_handler,
    handlerAfter: currentHandlerName || null,
    operator: operator.username,
    operatorName: operator.name,
    operatorRole: operator.role,
    remark: remark || null
  })

  return updated
}

function batchSubmitForReview(ids, operator, options = {}) {
  const db = getDb()
  const results = []
  const { createVersion } = require('./versionService')
  const { createAuditLog } = require('./auditService')
  const { checkConflict } = require('./validationService')

  const tx = db.transaction(() => {
    for (const id of ids) {
      try {
        const existing = getApplicationById(id)
        if (!existing) {
          throw new Error('用车申请单不存在')
        }

        if (operator.role !== config.roles.ADMIN_STAFF) {
          throw new Error('仅行政专员可以提交复核')
        }
        if (existing.current_handler !== operator.username) {
          throw new Error('仅当前处理人（行政专员）可以操作')
        }
        if (existing.status !== config.status.DRAFT) {
          throw new Error(`状态不允许：当前「${existing.status}」，仅草稿可以提交复核`)
        }

        const expectedVersion = options.expectedVersions?.[id]
        if (expectedVersion === undefined || expectedVersion === null) {
          throw Object.assign(new Error('缺少预期版本号，请刷新页面后重试'), {
            __failType: 'version_missing'
          })
        }

        const conflict = checkConflict(existing.version, expectedVersion)
        if (conflict.hasConflict) {
          throw Object.assign(new Error(conflict.message), {
            __failType: 'version_conflict',
            __versionBefore: expectedVersion,
            __versionCurrent: existing.version
          })
        }

        const app = updateStatus(id, config.status.PENDING_REVIEW, operator, {
          expectedVersion
        })
        results.push({
          id,
          success: true,
          applicationNo: app.application_no,
          statusAfter: app.status,
          versionAfter: app.version
        })
      } catch (err) {
        const existing = getApplicationById(id)
        const failureReason = err.message
        const failType = err.__failType
        const versionBefore = err.__versionBefore
        const versionCurrent = err.__versionCurrent
        results.push({
          id,
          success: false,
          failType,
          error: failureReason,
          applicationNo: existing?.application_no,
          statusBefore: existing?.status,
          versionBefore,
          versionCurrent
        })

        if (existing) {
          createVersion({
            applicationId: id,
            applicationNo: existing.application_no,
            version: existing.version,
            dataSnapshot: existing,
            statusBefore: existing.status,
            statusAfter: existing.status,
            handlerBefore: existing.current_handler_name || existing.current_handler,
            handlerAfter: existing.current_handler_name || existing.current_handler,
            operator: operator.username,
            operatorName: operator.name,
            operationRemark: failType === 'version_missing'
              ? `批量提交复核失败[版本缺失]：${failureReason}`
              : failType === 'version_conflict'
                ? `批量提交复核失败[并发冲突]：${failureReason}`
                : `批量提交复核失败：${failureReason}`,
            failureReason
          })
        }

        createAuditLog({
          applicationId: id,
          applicationNo: existing?.application_no || null,
          operationType: failType === 'version_conflict'
            ? '批量提交复核失败(并发冲突)'
            : failType === 'version_missing'
              ? '批量提交复核失败(版本缺失)'
              : '批量提交复核失败',
          module: config.modules.VEHICLE_APPLICATION,
          statusBefore: existing?.status || null,
          statusAfter: existing?.status || null,
          handlerBefore: existing?.current_handler_name || existing?.current_handler || null,
          handlerAfter: existing?.current_handler_name || existing?.current_handler || null,
          operator: operator.username,
          operatorName: operator.name,
          operatorRole: operator.role,
          failureReason,
          remark: failType === 'version_conflict'
            ? `并发冲突：页面版本v${versionBefore}，当前版本v${versionCurrent} — ${failureReason}`
            : failureReason
        })
      }
    }
  })

  tx()
  return results
}

function batchArchive(ids, operator, options = {}) {
  const db = getDb()
  const results = []
  const { createVersion } = require('./versionService')
  const { createAuditLog } = require('./auditService')
  const { checkConflict } = require('./validationService')

  const tx = db.transaction(() => {
    for (const id of ids) {
      try {
        const existing = getApplicationById(id)
        if (!existing) {
          throw new Error('用车申请单不存在')
        }

        if (operator.role !== config.roles.ADMIN_MANAGER) {
          throw new Error('仅行政经理可以归档')
        }
        if (existing.current_handler !== operator.username) {
          throw new Error('仅当前处理人（行政经理）可以归档，请先由后勤主管送审后再操作')
        }
        if (existing.status !== config.status.PENDING_REVIEW) {
          throw new Error(`状态不允许：当前「${existing.status}」，仅待复核可以归档`)
        }

        const expectedVersion = options.expectedVersions?.[id]
        if (expectedVersion === undefined || expectedVersion === null) {
          throw Object.assign(new Error('缺少预期版本号，请刷新页面后重试'), {
            __failType: 'version_missing'
          })
        }

        const conflict = checkConflict(existing.version, expectedVersion)
        if (conflict.hasConflict) {
          throw Object.assign(new Error(conflict.message), {
            __failType: 'version_conflict',
            __versionBefore: expectedVersion,
            __versionCurrent: existing.version
          })
        }

        const app = updateStatus(id, config.status.ARCHIVED, operator, {
          remark: options.remarks?.[id] || options.remark || '',
          expectedVersion
        })
        results.push({
          id,
          success: true,
          applicationNo: app.application_no,
          statusAfter: app.status,
          versionAfter: app.version
        })
      } catch (err) {
        const existing = getApplicationById(id)
        const failureReason = err.message
        const failType = err.__failType
        const versionBefore = err.__versionBefore
        const versionCurrent = err.__versionCurrent
        results.push({
          id,
          success: false,
          failType,
          error: failureReason,
          applicationNo: existing?.application_no,
          statusBefore: existing?.status,
          currentHandler: existing?.current_handler_name,
          versionBefore,
          versionCurrent
        })

        if (existing) {
          createVersion({
            applicationId: id,
            applicationNo: existing.application_no,
            version: existing.version,
            dataSnapshot: existing,
            statusBefore: existing.status,
            statusAfter: existing.status,
            handlerBefore: existing.current_handler_name || existing.current_handler,
            handlerAfter: existing.current_handler_name || existing.current_handler,
            operator: operator.username,
            operatorName: operator.name,
            operationRemark: failType === 'version_missing'
              ? `批量归档失败[版本缺失]：${failureReason}`
              : failType === 'version_conflict'
                ? `批量归档失败[并发冲突]：${failureReason}`
                : `批量归档失败：${failureReason}`,
            failureReason
          })
        }

        createAuditLog({
          applicationId: id,
          applicationNo: existing?.application_no || null,
          operationType: failType === 'version_conflict'
            ? '批量归档失败(并发冲突)'
            : failType === 'version_missing'
              ? '批量归档失败(版本缺失)'
              : '批量归档失败',
          module: config.modules.MILEAGE_WRITEBACK,
          statusBefore: existing?.status || null,
          statusAfter: existing?.status || null,
          handlerBefore: existing?.current_handler_name || existing?.current_handler || null,
          handlerAfter: existing?.current_handler_name || existing?.current_handler || null,
          operator: operator.username,
          operatorName: operator.name,
          operatorRole: operator.role,
          failureReason,
          remark: failType === 'version_conflict'
            ? `并发冲突：页面版本v${versionBefore}，当前版本v${versionCurrent} — ${failureReason}`
            : failureReason
        })
      }
    }
  })

  tx()
  return results
}

function getApplicationDetail(id) {
  const application = getApplicationById(id)
  if (!application) return null

  const versions = getVersionsByApplicationId(id)
  const auditLogs = getAuditLogsByApplicationId(id)

  let importDiff = null
  if (application.import_batch_no && application.application_no) {
    const db = getDb()
    const importRecord = db.prepare(`
      SELECT diff_fields, import_data, online_data FROM import_records
      WHERE batch_no = ? AND application_no = ?
    `).get(application.import_batch_no, application.application_no)

    if (importRecord) {
      importDiff = {
        diffFields: importRecord.diff_fields ? JSON.parse(importRecord.diff_fields) : null,
        importData: importRecord.import_data ? JSON.parse(importRecord.import_data) : null,
        onlineData: importRecord.online_data ? JSON.parse(importRecord.online_data) : null
      }
    }
  }

  return {
    application,
    versions,
    auditLogs,
    importDiff
  }
}

module.exports = {
  getApplicationById,
  getApplicationByNo,
  getApplications,
  exportApplications,
  createApplication,
  updateApplication,
  updateStatus,
  batchSubmitForReview,
  batchArchive,
  getApplicationDetail
}

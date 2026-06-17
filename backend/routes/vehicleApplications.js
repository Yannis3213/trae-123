const Router = require('koa-router')
const xlsx = require('xlsx')
const config = require('../config')
const { authMiddleware } = require('../middleware/auth')
const {
  getApplications,
  getApplicationById,
  getApplicationDetail,
  createApplication,
  updateApplication,
  updateStatus,
  batchSubmitForReview,
  batchArchive,
  exportApplications
} = require('../services/vehicleApplicationService')

const router = new Router({ prefix: '/api/vehicle-applications' })

router.use(authMiddleware)

router.get('/', async (ctx) => {
  const { page = 1, pageSize = 20, ...filters } = ctx.query
  const result = getApplications({
    page: parseInt(page),
    pageSize: parseInt(pageSize),
    filters
  })
  ctx.body = { success: true, data: result }
})

router.get('/export', async (ctx) => {
  const filters = ctx.query
  const data = exportApplications(filters)
  const exportTime = new Date().toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai'
  }).replace(/[/:]/g, '-').replace(/ /g, '_')
  const fileName = `用车申请单_${exportTime}.xlsx`
  const worksheet = xlsx.utils.json_to_sheet(data)
  const workbook = xlsx.utils.book_new()
  xlsx.utils.book_append_sheet(workbook, worksheet, '用车申请单')
  const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' })
  ctx.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  ctx.set('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`)
  ctx.body = buffer
})

router.post('/batch/submit', async (ctx) => {
  try {
    const { ids, expectedVersions = {}, remarks = {} } = ctx.request.body
    const operator = ctx.state.user
    if (operator.role !== config.roles.ADMIN_STAFF) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅行政专员可以批量提交复核' }
      return
    }
    if (!Array.isArray(ids) || ids.length === 0) {
      ctx.status = 400
      ctx.body = { success: false, error: '请选择要提交的用车申请单' }
      return
    }
    const results = batchSubmitForReview(ids, operator, { expectedVersions, remarks })
    ctx.body = { success: true, data: results }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/batch/archive', async (ctx) => {
  try {
    const { ids, expectedVersions = {}, remarks = {}, remark = '' } = ctx.request.body
    const operator = ctx.state.user
    if (operator.role !== config.roles.ADMIN_MANAGER) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅行政经理可以批量归档' }
      return
    }
    if (!Array.isArray(ids) || ids.length === 0) {
      ctx.status = 400
      ctx.body = { success: false, error: '请选择要归档的用车申请单' }
      return
    }
    const results = batchArchive(ids, operator, { expectedVersions, remarks, remark })
    ctx.body = { success: true, data: results }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.get('/:id', async (ctx) => {
  const { id } = ctx.params
  const detail = getApplicationDetail(parseInt(id))
  if (!detail) {
    ctx.status = 404
    ctx.body = { success: false, error: '用车申请单不存在' }
    return
  }
  ctx.body = { success: true, data: detail }
})

router.post('/', async (ctx) => {
  try {
    const data = ctx.request.body
    const operator = ctx.state.user
    if (operator.role !== config.roles.ADMIN_STAFF) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅行政专员可以创建用车申请单' }
      return
    }
    const app = createApplication(data, operator)
    ctx.body = { success: true, data: app }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.put('/:id', async (ctx) => {
  try {
    const { id } = ctx.params
    const updates = ctx.request.body
    const operator = ctx.state.user
    const existing = getApplicationById(parseInt(id))
    if (!existing) {
      ctx.status = 404
      ctx.body = { success: false, error: '用车申请单不存在' }
      return
    }
    if (operator.role !== config.roles.ADMIN_STAFF) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅行政专员可以修改用车申请单' }
      return
    }
    if (existing.status !== config.status.DRAFT) {
      ctx.status = 400
      ctx.body = { success: false, error: '仅草稿状态的申请单可以修改' }
      return
    }
    const expectedVersion = ctx.headers['x-expected-version']
      ? parseInt(ctx.headers['x-expected-version'])
      : null
    const app = updateApplication(parseInt(id), updates, operator, { expectedVersion })
    ctx.body = { success: true, data: app }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/:id/submit', async (ctx) => {
  try {
    const { id } = ctx.params
    const operator = ctx.state.user
    if (operator.role !== config.roles.ADMIN_STAFF) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅行政专员可以提交复核' }
      return
    }
    const existing = getApplicationById(parseInt(id))
    if (!existing) {
      ctx.status = 404
      ctx.body = { success: false, error: '用车申请单不存在' }
      return
    }
    if (existing.current_handler !== operator.username) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅当前处理人可以操作此申请单' }
      return
    }
    const { remark, expectedVersion } = ctx.request.body
    const app = updateStatus(parseInt(id), config.status.PENDING_REVIEW, operator, {
      remark,
      expectedVersion
    })
    ctx.body = { success: true, data: app }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/:id/forward', async (ctx) => {
  try {
    const { id } = ctx.params
    const operator = ctx.state.user
    if (operator.role !== config.roles.LOGISTICS_SUPERVISOR) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅后勤主管可以送审给行政经理' }
      return
    }
    const existing = getApplicationById(parseInt(id))
    if (!existing) {
      ctx.status = 404
      ctx.body = { success: false, error: '用车申请单不存在' }
      return
    }
    if (existing.status !== config.status.PENDING_REVIEW) {
      ctx.status = 400
      ctx.body = { success: false, error: '仅待复核状态的申请单可以送审' }
      return
    }
    if (existing.current_handler !== operator.username) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅当前处理人可以操作此申请单' }
      return
    }
    const { remark, expectedVersion } = ctx.request.body

    if (expectedVersion !== undefined && expectedVersion !== null) {
      const { checkConflict } = require('../services/validationService')
      const conflict = checkConflict(existing.version, expectedVersion)
      if (conflict.hasConflict) {
        ctx.status = 409
        ctx.body = { success: false, error: conflict.message }
        return
      }
    }

    const db = require('../db').getDb()
    const newVersion = existing.version + 1
    db.prepare(`
      UPDATE vehicle_applications SET
        current_handler = ?,
        current_handler_name = ?,
        audit_remark = COALESCE(?, audit_remark),
        version = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run('admin_mgr_01', '王经理', remark || null, newVersion, id)

    const updated = getApplicationById(parseInt(id))

    const { createVersion } = require('../services/versionService')
    createVersion({
      applicationId: parseInt(id),
      applicationNo: existing.application_no,
      version: newVersion,
      dataSnapshot: updated,
      statusBefore: existing.status,
      statusAfter: existing.status,
      handlerBefore: existing.current_handler_name || existing.current_handler,
      handlerAfter: '王经理',
      operator: operator.username,
      operatorName: operator.name,
      operationRemark: remark || '后勤主管核对完成，送审给行政经理'
    })

    const { createAuditLog } = require('../services/auditService')
    createAuditLog({
      applicationId: parseInt(id),
      applicationNo: existing.application_no,
      operationType: '送审',
      module: config.modules.VEHICLE_DISPATCH,
      statusBefore: existing.status,
      statusAfter: existing.status,
      handlerBefore: existing.current_handler_name,
      handlerAfter: '王经理',
      operator: operator.username,
      operatorName: operator.name,
      operatorRole: operator.role,
      remark: remark || '后勤主管核对完成，送审给行政经理'
    })

    ctx.body = { success: true, data: updated }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/:id/review', async (ctx) => {
  try {
    const { id } = ctx.params
    const operator = ctx.state.user
    const { action, remark, expectedVersion } = ctx.request.body

    const existing = getApplicationById(parseInt(id))
    if (!existing) {
      ctx.status = 404
      ctx.body = { success: false, error: '用车申请单不存在' }
      return
    }
    if (existing.current_handler !== operator.username) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅当前处理人可以操作此申请单' }
      return
    }

    if (action === 'archive') {
      if (operator.role !== config.roles.ADMIN_MANAGER) {
        ctx.status = 403
        ctx.body = { success: false, error: '仅行政经理可以归档' }
        return
      }
    } else if (action === 'return') {
      if (operator.role !== config.roles.LOGISTICS_SUPERVISOR && operator.role !== config.roles.ADMIN_MANAGER) {
        ctx.status = 403
        ctx.body = { success: false, error: '仅后勤主管或行政经理可以退回' }
        return
      }
      if (!remark || !remark.trim()) {
        ctx.status = 400
        ctx.body = { success: false, error: '退回时必须填写退回原因' }
        return
      }
    } else if (action === 'submit') {
      if (operator.role !== config.roles.ADMIN_STAFF) {
        ctx.status = 403
        ctx.body = { success: false, error: '仅行政专员可以提交复核' }
        return
      }
    } else {
      ctx.status = 400
      ctx.body = { success: false, error: '无效的操作类型' }
      return
    }

    let targetStatus
    if (action === 'archive') {
      targetStatus = config.status.ARCHIVED
    } else if (action === 'return') {
      targetStatus = config.status.DRAFT
    } else if (action === 'submit') {
      targetStatus = config.status.PENDING_REVIEW
    }

    const app = updateStatus(parseInt(id), targetStatus, operator, {
      remark,
      expectedVersion
    })
    ctx.body = { success: true, data: app }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/:id/redraft', async (ctx) => {
  try {
    const { id } = ctx.params
    const operator = ctx.state.user
    if (operator.role !== config.roles.ADMIN_STAFF) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅行政专员可以重新编辑' }
      return
    }
    const existing = getApplicationById(parseInt(id))
    if (!existing) {
      ctx.status = 404
      ctx.body = { success: false, error: '用车申请单不存在' }
      return
    }
    if (existing.current_handler !== operator.username) {
      ctx.status = 403
      ctx.body = { success: false, error: '仅当前处理人可以操作此申请单' }
      return
    }
    if (existing.status !== config.status.DRAFT) {
      ctx.status = 400
      ctx.body = { success: false, error: '仅草稿状态可以重新编辑' }
      return
    }
    const { remark, expectedVersion } = ctx.request.body

    if (expectedVersion !== undefined && expectedVersion !== null) {
      const { checkConflict } = require('../services/validationService')
      const conflict = checkConflict(existing.version, expectedVersion)
      if (conflict.hasConflict) {
        ctx.status = 409
        ctx.body = { success: false, error: conflict.message }
        return
      }
    }

    const db = require('../db').getDb()
    const newVersion = existing.version + 1
    db.prepare(`
      UPDATE vehicle_applications SET
        exception_type = NULL,
        exception_remark = NULL,
        audit_remark = COALESCE(?, audit_remark),
        version = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(remark || null, newVersion, id)

    const updated = getApplicationById(parseInt(id))

    const { createVersion } = require('../services/versionService')
    createVersion({
      applicationId: parseInt(id),
      applicationNo: existing.application_no,
      version: newVersion,
      dataSnapshot: updated,
      statusBefore: existing.status,
      statusAfter: existing.status,
      handlerBefore: existing.current_handler_name || existing.current_handler,
      handlerAfter: existing.current_handler_name || existing.current_handler,
      operator: operator.username,
      operatorName: operator.name,
      operationRemark: remark || '清除退回异常，重新编辑'
    })

    const { createAuditLog } = require('../services/auditService')
    createAuditLog({
      applicationId: parseInt(id),
      applicationNo: existing.application_no,
      operationType: '重新编辑',
      module: config.modules.VEHICLE_APPLICATION,
      statusBefore: existing.status,
      statusAfter: existing.status,
      handlerBefore: existing.current_handler_name || existing.current_handler,
      handlerAfter: existing.current_handler_name || existing.current_handler,
      operator: operator.username,
      operatorName: operator.name,
      operatorRole: operator.role,
      remark: remark || '清除退回异常，重新编辑'
    })

    ctx.body = { success: true, data: updated }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

module.exports = router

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

router.post('/:id/review', async (ctx) => {
  try {
    const { id } = ctx.params
    const operator = ctx.state.user
    const { action, remark, expectedVersion } = ctx.request.body

    let targetStatus
    if (action === 'archive') {
      targetStatus = config.status.ARCHIVED
    } else if (action === 'return') {
      targetStatus = config.status.RETURNED
    } else {
      ctx.status = 400
      ctx.body = { success: false, error: '无效的操作类型' }
      return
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
    const { remark, expectedVersion } = ctx.request.body
    const app = updateStatus(parseInt(id), config.status.DRAFT, operator, {
      remark,
      expectedVersion
    })
    ctx.body = { success: true, data: app }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/batch/submit', async (ctx) => {
  try {
    const { ids } = ctx.request.body
    const operator = ctx.state.user
    const results = batchSubmitForReview(ids, operator)
    ctx.body = { success: true, data: results }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

router.post('/batch/archive', async (ctx) => {
  try {
    const { ids } = ctx.request.body
    const operator = ctx.state.user
    const results = batchArchive(ids, operator)
    ctx.body = { success: true, data: results }
  } catch (err) {
    ctx.status = 400
    ctx.body = { success: false, error: err.message }
  }
})

module.exports = router

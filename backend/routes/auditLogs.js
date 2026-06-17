const Router = require('koa-router')
const { authMiddleware } = require('../middleware/auth')
const { getAuditLogs, getAuditLogsByApplicationId } = require('../services/auditService')

const router = new Router({ prefix: '/api/audit-logs' })

router.use(authMiddleware)

router.get('/', async (ctx) => {
  const { page = 1, pageSize = 20, ...filters } = ctx.query
  const result = getAuditLogs({
    page: parseInt(page),
    pageSize: parseInt(pageSize),
    filters
  })
  ctx.body = { success: true, data: result }
})

router.get('/application/:applicationId', async (ctx) => {
  const { applicationId } = ctx.params
  const logs = getAuditLogsByApplicationId(parseInt(applicationId))
  ctx.body = { success: true, data: logs }
})

module.exports = router

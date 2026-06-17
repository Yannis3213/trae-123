const Koa = require('koa')
const cors = require('@koa/cors')
const bodyParser = require('koa-bodyparser')
const config = require('./config')
const { initDatabase } = require('./scripts/init-db')

const usersRouter = require('./routes/users')
const vehicleApplicationsRouter = require('./routes/vehicleApplications')
const batchImportsRouter = require('./routes/batchImports')
const auditLogsRouter = require('./routes/auditLogs')

const app = new Koa()

app.use(cors({
  origin: config.cors.origin,
  credentials: config.cors.credentials,
  allowHeaders: ['Content-Type', 'X-User-Username', 'X-Expected-Version']
}))

app.use(bodyParser())

app.use(async (ctx, next) => {
  try {
    await next()
  } catch (err) {
    console.error('Server error:', err)
    ctx.status = err.status || 500
    ctx.body = {
      success: false,
      error: err.message || '服务器内部错误'
    }
  }
})

app.use(async (ctx, next) => {
  if (ctx.path === '/api/health') {
    ctx.body = { success: true, data: { status: 'ok', timestamp: new Date().toISOString() } }
    return
  }
  if (ctx.path === '/api/config') {
    ctx.body = {
      success: true,
      data: {
        status: config.status,
        roles: config.roles,
        exceptionTypes: config.exceptionTypes,
        modules: config.modules
      }
    }
    return
  }
  await next()
})

app.use(usersRouter.routes()).use(usersRouter.allowedMethods())
app.use(vehicleApplicationsRouter.routes()).use(vehicleApplicationsRouter.allowedMethods())
app.use(batchImportsRouter.routes()).use(batchImportsRouter.allowedMethods())
app.use(auditLogsRouter.routes()).use(auditLogsRouter.allowedMethods())

initDatabase()

app.listen(config.port, () => {
  console.log(`🚀 行政后勤中心-批量导入后校验用车申请单系统`)
  console.log(`📍 后端服务已启动: http://localhost:${config.port}`)
  console.log(`📁 数据库路径: ${config.dbPath}`)
  console.log(`🌐 前端地址: http://localhost:3009`)
  console.log('')
  console.log('👤 演示账号：')
  console.log('   行政专员：admin_staff_01 / 张专员')
  console.log('   后勤主管：logistics_sup_01 / 李主管')
  console.log('   行政经理：admin_mgr_01 / 王经理')
})

module.exports = app

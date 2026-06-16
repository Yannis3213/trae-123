import Fastify from 'fastify'
import cors from '@fastify/cors'
import { ensureDbReady, getAllUsers, getUserByUsername, getEventList, getEventDetail, getAuditLogs, processEvent, batchProcess, getBatchFailsByEvent, getRecentBatches } from './services'
import type { Role, EventStatus } from './types'

const PORT = 8009
const FRONTEND_ORIGIN = 'http://localhost:3009'

const fastify = Fastify({ logger: true })

fastify.register(cors, {
  origin: [FRONTEND_ORIGIN, 'http://127.0.0.1:3009'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
})

ensureDbReady()

fastify.get('/api/health', async () => {
  return { status: 'ok', timestamp: new Date().toISOString(), service: '街道办事处-月底集中处理网格事件单系统' }
})

fastify.get('/api/users', async () => {
  return { code: 0, data: getAllUsers() }
})

fastify.post<{ Body: { username: string } }>('/api/login', async (req, reply) => {
  const { username } = req.body
  if (!username) {
    return reply.code(400).send({ code: 400, message: '用户名必填' })
  }
  const user = getUserByUsername(username)
  if (!user) {
    return reply.code(404).send({ code: 404, message: '用户不存在，请使用演示账号登录' })
  }
  return { code: 0, data: user, message: '登录成功' }
})

fastify.get<{
  Querystring: {
    role?: Role
    userId?: string
    status?: EventStatus
    keyword?: string
    priority?: string
    overdue?: string
  }
}>('/api/events', async (req) => {
  const result = getEventList(req.query)
  return { code: 0, data: result }
})

fastify.get<{ Params: { id: string } }>('/api/events/:id', async (req, reply) => {
  const data = getEventDetail(req.params.id)
  if (!data) return reply.code(404).send({ code: 404, message: '事件单不存在' })
  const audits = getAuditLogs(req.params.id)
  return { code: 0, data: { event: data, audits } }
})

fastify.post<{
  Body: {
    eventId: string
    operatorId: string
    action: 'sign' | 'return' | 'complete' | 'dispatch'
    result?: string
    returnReason?: string
    auditRemark?: string
    targetUserId?: string
  }
}>('/api/events/process', async (req, reply) => {
  const { eventId, operatorId, action, ...rest } = req.body
  if (!eventId || !operatorId || !action) {
    return reply.code(400).send({ code: 400, message: '参数缺失' })
  }
  const operator = getAllUsers().find(u => u.id === operatorId)
  if (!operator) return reply.code(404).send({ code: 404, message: '操作人不存在' })

  const r = processEvent({ eventId, operator, action, ...rest })
  return { code: r.success ? 0 : 500, message: r.message, data: r.data }
})

fastify.post<{
  Body: {
    eventIds: string[]
    operatorId: string
    action: 'sign' | 'return' | 'complete'
    result?: string
    returnReason?: string
    auditRemark?: string
  }
}>('/api/events/batch', async (req, reply) => {
  const { eventIds, operatorId, action, ...rest } = req.body
  if (!eventIds || !eventIds.length || !operatorId || !action) {
    return reply.code(400).send({ code: 400, message: '参数缺失' })
  }
  const operator = getAllUsers().find(u => u.id === operatorId)
  if (!operator) return reply.code(404).send({ code: 404, message: '操作人不存在' })

  const r = batchProcess({ eventIds, operator, action, ...rest })
  return { code: 0, data: r }
})

fastify.get<{ Params: { eventId: string } }>('/api/events/:eventId/batch-fails', async (req) => {
  return { code: 0, data: getBatchFailsByEvent(req.params.eventId) }
})

fastify.get('/api/batches/recent', async (req) => {
  const limit = parseInt((req.query as any)?.limit || '10', 10)
  return { code: 0, data: getRecentBatches(limit) }
})

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' })
    console.log('\n============================================')
    console.log('  街道办事处-月底集中处理网格事件单系统')
    console.log('  后端服务已启动  ✅')
    console.log(`  接口地址:  http://localhost:${PORT}`)
    console.log(`  CORS来源:  ${FRONTEND_ORIGIN}`)
    console.log('  健康检查:  http://localhost:' + PORT + '/api/health')
    console.log('============================================\n')
  } catch (err) {
    fastify.log.error(err)
    process.exit(1)
  }
}

start()

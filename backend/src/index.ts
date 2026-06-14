import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serve } from '@hono/node-server'
import { getDb, closeDb } from './db.js'
import authRoutes from './routes/auth.js'
import recordRoutes from './routes/records.js'
import batchRoutes from './routes/batch.js'
import auditRoutes from './routes/audit.js'

const app = new Hono()

app.use('*', cors({
  origin: ['http://localhost:3008', 'http://127.0.0.1:3008'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'x-session-token'],
  credentials: true,
}))

app.get('/api/health', (c) => c.json({ ok: true, timestamp: new Date().toISOString() }))

app.route('/api/auth', authRoutes)
app.route('/api/records', recordRoutes)
app.route('/api/batch', batchRoutes)
app.route('/api/audit', auditRoutes)

app.notFound((c) => c.json({ error: '接口不存在' }, 404))

app.onError((err, c) => {
  console.error('Server error:', err)
  return c.json({ error: '服务器内部错误' }, 500)
})

const PORT = parseInt(process.env.PORT || '8008')

console.log(`中央厨房留样记录系统后端启动中...`)
console.log(`端口: ${PORT}`)
console.log(`CORS白名单: http://localhost:3008, http://127.0.0.1:3008`)

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`后端服务已启动: http://localhost:${info.port}`)
})

process.on('SIGINT', () => {
  closeDb()
  process.exit(0)
})

process.on('SIGTERM', () => {
  closeDb()
  process.exit(0)
})

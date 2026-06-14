import Fastify from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import { CONFIG } from './config.js'

import authRoutes from './routes/auth.js'
import ticketRoutes from './routes/tickets.js'
import importRoutes from './routes/imports.js'

const fastify = Fastify({ logger: true })

await fastify.register(cors, {
  origin: CONFIG.CORS_ORIGINS,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
})

await fastify.register(multipart)

fastify.get('/health', async () => ({ status: 'ok', ts: Date.now() }))

await fastify.register(authRoutes)
await fastify.register(ticketRoutes)
await fastify.register(importRoutes)

fastify.setErrorHandler((error, request, reply) => {
  fastify.log.error(error)
  reply.code(error.statusCode || 500).send({
    code: error.statusCode || 500,
    message: error.message || '服务端错误'
  })
})

try {
  await fastify.listen({ port: CONFIG.PORT, host: CONFIG.HOST })
  console.log(`后端服务启动成功 http://localhost:${CONFIG.PORT}`)
} catch (err) {
  fastify.log.error(err)
  process.exit(1)
}

import bcrypt from 'bcryptjs'
import { db } from '../db.js'
import { signToken } from '../utils.js'

export default async function (fastify) {
  fastify.post('/api/auth/login', async (request, reply) => {
    const { username, password } = request.body
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username)
    if (!user) {
      return reply.code(400).send({ code: 400, message: '用户名或密码错误' })
    }
    const ok = bcrypt.compareSync(password, user.password)
    if (!ok) {
      return reply.code(400).send({ code: 400, message: '用户名或密码错误' })
    }
    const token = signToken(user)
    return {
      code: 0,
      data: {
        token,
        user: { id: user.id, username: user.username, name: user.name, role: user.role }
      }
    }
  })

  fastify.get('/api/auth/me', async (request, reply) => {
    const authHeader = request.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({ code: 401, message: '未登录' })
    }
    const { verifyToken } = await import('../utils.js')
    const decoded = verifyToken(authHeader.slice(7))
    if (!decoded) {
      return reply.code(401).send({ code: 401, message: 'Token无效' })
    }
    const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(decoded.id)
    if (!user) {
      return reply.code(401).send({ code: 401, message: '用户不存在' })
    }
    return { code: 0, data: user }
  })
}

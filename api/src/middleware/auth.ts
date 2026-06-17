import { createMiddleware } from 'hono/factory'
import { db } from '../db/index.js'
import type { User } from '../types/index.js'

declare module 'hono' {
  interface ContextVariableMap {
    user: User
  }
}

export const authMiddleware = createMiddleware(async (c, next) => {
  let token = c.req.header('Authorization') || ''
  if (token.startsWith('Bearer ')) {
    token = token.slice(7)
  }
  if (!token || !token.startsWith('user_')) {
    return c.json({ error: '未提供认证信息' }, 401)
  }

  const userId = token.replace('user_', '')
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any

  if (!row) {
    return c.json({ error: '用户不存在' }, 401)
  }

  const user: User = {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    name: row.name,
    role: row.role,
    branch: row.branch,
  }

  c.set('user', user)
  await next()
})

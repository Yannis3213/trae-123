import { Hono } from 'hono'
import { db } from '../db/index.js'
import { authMiddleware } from '../middleware/auth.js'
import type { LoginRequest, LoginResponse } from '../types/index.js'

const auth = new Hono()

auth.post('/login', (c) => {
  const body = c.req.json() as Promise<LoginRequest>

  return body.then((data) => {
    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(data.username) as any

    if (!row) {
      return c.json({ error: '用户名或密码错误' }, 401)
    }

    if (row.password_hash !== `hashed_${data.password}`) {
      return c.json({ error: '用户名或密码错误' }, 401)
    }

    const token = `user_${row.id}`
    const response: LoginResponse = {
      token,
      user: {
        id: row.id,
        username: row.username,
        name: row.name,
        role: row.role,
        branch: row.branch,
      },
    }

    return c.json(response)
  })
})

auth.get('/me', authMiddleware, (c) => {
  const user = c.get('user')
  return c.json({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    branch: user.branch,
  })
})

export default auth

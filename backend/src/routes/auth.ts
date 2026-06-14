import { Hono } from 'hono'
import { getDb } from '../db.js'
import { v4 as uuid } from 'uuid'
import { compareSync } from 'bcryptjs'
import { getSession } from '../middleware/auth.js'

const auth = new Hono()

auth.post('/login', async (c) => {
  const { username, password } = await c.req.json() as { username: string; password: string }
  if (!username || !password) {
    return c.json({ error: '用户名和密码不能为空' }, 400)
  }

  const db = getDb()
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any
  if (!user || !compareSync(password, user.password_hash)) {
    return c.json({ error: '用户名或密码错误' }, 401)
  }

  const token = uuid()
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ')
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, user.id, expiresAt)

  return c.json({
    token,
    user: { id: user.id, username: user.username, role: user.role, displayName: user.display_name },
  })
})

auth.post('/logout', (c) => {
  const session = getSession(c)
  if (session) {
    const token = c.req.header('x-session-token')
    if (token) {
      getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token)
    }
  }
  return c.json({ ok: true })
})

auth.get('/me', (c) => {
  const session = getSession(c)
  if (!session) {
    return c.json({ error: '未登录' }, 401)
  }
  return c.json({
    id: session.userId,
    username: session.username,
    role: session.role,
    displayName: session.displayName,
  })
})

export default auth

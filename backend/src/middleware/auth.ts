import { Context, Next } from 'hono'
import { getDb } from '../db.js'
import type { Role, SessionData } from '../types.js'

const TOKEN_HEADER = 'x-session-token'

export function getSession(c: Context): SessionData | null {
  const token = c.req.header(TOKEN_HEADER)
  if (!token) return null

  const db = getDb()
  const row = db.prepare(`
    SELECT s.user_id, s.expires_at, u.username, u.role, u.display_name
    FROM sessions s JOIN users u ON s.user_id = u.id
    WHERE s.token = ?
  `).get(token) as any

  if (!row) return null
  if (new Date(row.expires_at) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
    return null
  }

  return {
    userId: row.user_id,
    username: row.username,
    role: row.role as Role,
    displayName: row.display_name,
  }
}

export function authMiddleware() {
  return async (c: Context, next: Next) => {
    const session = getSession(c)
    if (!session) {
      return c.json({ error: '未登录或会话已过期' }, 401)
    }
    c.set('session', session)
    await next()
  }
}

export function roleMiddleware(...allowedRoles: Role[]) {
  return async (c: Context, next: Next) => {
    const session = c.get('session') as SessionData | undefined
    if (!session) {
      return c.json({ error: '未登录' }, 401)
    }
    if (!allowedRoles.includes(session.role)) {
      return c.json({ error: `角色 ${session.displayName} 无权执行此操作` }, 403)
    }
    await next()
  }
}

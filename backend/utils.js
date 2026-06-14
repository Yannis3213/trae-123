import { nanoid } from 'nanoid'
import dayjs from 'dayjs'
import jwt from 'jsonwebtoken'
import { CONFIG, STATUS, ROLES, STATUS_FLOW, MODULE_KEYS, MODULE_LABELS } from './config.js'
import { db } from './db.js'

export const genId = (prefix = '') => prefix + nanoid(12)

export const now = () => dayjs().format('YYYY-MM-DD HH:mm:ss')

export const genTicketCode = () => 'REQ' + dayjs().format('YYYYMMDDHHmmss') + nanoid(4).toUpperCase()

export const signToken = (user) => {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    CONFIG.JWT_SECRET,
    { expiresIn: CONFIG.JWT_EXPIRES_IN }
  )
}

export const verifyToken = (token) => {
  try {
    return jwt.verify(token, CONFIG.JWT_SECRET)
  } catch (e) {
    return null
  }
}

export const parseBool = (v) => v === 1 || v === true || v === 'true' || v === '1'

export const checkModuleCompleteness = (ticketId) => {
  const missing = []
  const modules = db.prepare('SELECT module_key, status, content, evidence FROM ticket_modules WHERE ticket_id = ?').all(ticketId)
  const map = Object.fromEntries(modules.map(m => [m.module_key, m]))
  
  if (!map[MODULE_KEYS.FEEDBACK] || map[MODULE_KEYS.FEEDBACK].status !== 'done') {
    missing.push(MODULE_KEYS.FEEDBACK)
  }
  if (!map[MODULE_KEYS.REVIEW] || map[MODULE_KEYS.REVIEW].status !== 'done') {
    missing.push(MODULE_KEYS.REVIEW)
  }
  if (!map[MODULE_KEYS.VISIT] || map[MODULE_KEYS.VISIT].status !== 'done') {
    missing.push(MODULE_KEYS.VISIT)
  }
  return missing
}

export const validateTicketAction = (ticket, user, payload) => {
  const errors = []

  if (!ticket) {
    return { ok: false, errors: ['需求跟踪单不存在'] }
  }

  if (payload.version === undefined || payload.version === null || payload.version === '') {
    errors.push('缺少必填参数：version（当前单据版本号）')
  } else if (Number(payload.version) !== ticket.version) {
    errors.push(`版本冲突：当前版本 v${ticket.version}，提交版本 v${payload.version}`)
  }

  if (ticket.current_role !== user.role) {
    errors.push(`越权操作：当前应由 ${ticket.current_role} 角色处理`)
  }

  if (ticket.current_handler && ticket.current_handler !== user.id) {
    errors.push('越权操作：该单据已分配给其他处理人')
  } else if (!ticket.current_handler) {
    ticket.current_handler = user.id
  }

  const flow = STATUS_FLOW[user.role]
  if (flow && !flow.from.includes(ticket.status)) {
    errors.push(`状态冲突：当前状态 ${ticket.status} 不允许此操作`)
  }

  if (payload.action === 'pass' || payload.action === 'complete') {
    const missing = checkModuleCompleteness(ticket.id)
    if (missing.length > 0) {
      errors.push('缺少必填模块材料：' + missing.map(k => MODULE_LABELS[k]).join('、'))
    }
    const modules = db.prepare('SELECT module_key, evidence FROM ticket_modules WHERE ticket_id = ?').all(ticket.id)
    for (const m of modules) {
      if (!m.evidence) {
        errors.push(`${MODULE_LABELS[m.module_key]}缺少证据材料`)
      }
    }
  }

  return { ok: errors.length === 0, errors }
}

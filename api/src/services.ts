import { db, initTables, getDbPath } from './db'
import { runInit } from './scripts/init-db'
import type { GridEvent, AuditLog, User, Role, EventStatus, BatchResult } from './types'
import dayjs from 'dayjs'
import fs from 'fs'
import crypto from 'crypto'

function uid(): string {
  return crypto.randomUUID()
}

export function ensureDbReady() {
  initTables()
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c
  if (userCount === 0) {
    console.log('检测到数据库为空，开始初始化...')
    runInit()
  } else {
    console.log('数据库已就绪，路径:', getDbPath())
  }
}

function parseJsonField<T>(raw: string, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function rowToEvent(row: any): GridEvent {
  return {
    ...row,
    abnormal_tags: row.abnormal_tags,
    attachments: row.attachments,
    is_overdue: row.is_overdue === 1 || dayjs(row.deadline).isBefore(dayjs())
  }
}

export function getAllUsers(): User[] {
  return db.prepare('SELECT * FROM users ORDER BY role, name').all() as User[]
}

export function getUserByUsername(username: string): User | undefined {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username) as User | undefined
}

export function getUserById(id: string): User | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined
}

export interface ListQuery {
  role?: Role
  userId?: string
  status?: EventStatus
  keyword?: string
  priority?: string
  overdue?: string
}

export function getEventList(query: ListQuery): { list: GridEvent[]; total: number; stats: Record<string, number> } {
  const where: string[] = ['1=1']
  const params: any[] = []

  if (query.role && query.userId) {
    where.push('(current_handler_role = ? AND current_handler_id = ?)')
    params.push(query.role, query.userId)
  } else if (query.role) {
    where.push('current_handler_role = ?')
    params.push(query.role)
  }

  if (query.status) {
    where.push('status = ?')
    params.push(query.status)
  }

  if (query.keyword) {
    where.push('(title LIKE ? OR event_no LIKE ? OR location LIKE ? OR responsible_person LIKE ?)')
    const kw = `%${query.keyword}%`
    params.push(kw, kw, kw, kw)
  }

  if (query.priority) {
    where.push('priority = ?')
    params.push(query.priority)
  }

  if (query.overdue === '1') {
    where.push('(is_overdue = 1 OR deadline < ?)')
    params.push(dayjs().format('YYYY-MM-DD HH:mm:ss'))
  }

  const whereSql = where.join(' AND ')

  const totalRow = db.prepare(`SELECT COUNT(*) as c FROM grid_events WHERE ${whereSql}`).get(...params) as { c: number }

  const list = (db.prepare(`
    SELECT * FROM grid_events
    WHERE ${whereSql}
    ORDER BY
      CASE status WHEN 'pending_receipt' THEN 1 WHEN 'abnormal_return' THEN 2 ELSE 3 END,
      CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      deadline ASC,
      created_at DESC
  `).all(...params) as any[]).map(rowToEvent)

  const statsRows = db.prepare(`
    SELECT status, COUNT(*) as c FROM grid_events WHERE ${whereSql} GROUP BY status
  `).all(...params) as { status: string; c: number }[]

  const stats: Record<string, number> = {
    total: totalRow.c,
    pending_receipt: 0,
    abnormal_return: 0,
    receipt_completed: 0
  }
  for (const r of statsRows) {
    stats[r.status] = r.c
  }

  return { list, total: totalRow.c, stats }
}

export function getEventDetail(id: string): GridEvent | null {
  const row = db.prepare('SELECT * FROM grid_events WHERE id = ?').get(id)
  if (!row) return null
  return rowToEvent(row)
}

export function getAuditLogs(eventId: string): AuditLog[] {
  return db.prepare(`
    SELECT * FROM audit_logs WHERE event_id = ? ORDER BY created_at DESC
  `).all(eventId) as AuditLog[]
}

export function createAudit(
  eventId: string,
  action: string,
  operator: User,
  oldStatus: string,
  newStatus: string,
  remark: string
) {
  db.prepare(`
    INSERT INTO audit_logs (id, event_id, action, operator_id, operator_name, operator_role, old_status, new_status, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid(), eventId, action, operator.id, operator.name, operator.role,
    oldStatus, newStatus, remark, dayjs().format('YYYY-MM-DD HH:mm:ss')
  )
}

export interface ProcessEventParams {
  eventId: string
  operator: User
  action: 'sign' | 'return' | 'complete' | 'dispatch'
  result?: string
  returnReason?: string
  auditRemark?: string
  targetUserId?: string
}

export function processEvent(params: ProcessEventParams): { success: boolean; message: string; data?: GridEvent } {
  const ev = getEventDetail(params.eventId)
  if (!ev) return { success: false, message: '事件单不存在' }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  const oldStatus = ev.status
  let newStatus = ev.status
  const updates: string[] = []
  const vals: any[] = []

  switch (params.action) {
    case 'sign': {
      if (ev.status !== 'pending_receipt') {
        return { success: false, message: `当前状态[${ev.status}]不可签收` }
      }
      newStatus = 'receipt_completed'
      if (params.result) {
        updates.push('result = ?'); vals.push(params.result)
      }
      if (params.auditRemark) {
        updates.push('audit_remark = ?'); vals.push(params.auditRemark)
      }
      break
    }
    case 'return': {
      if (ev.status === 'receipt_completed') {
        return { success: false, message: '已签收完成的单据不可退回' }
      }
      newStatus = 'abnormal_return'
      if (!params.returnReason) {
        return { success: false, message: '退回原因必填' }
      }
      updates.push('return_reason = ?'); vals.push(params.returnReason)
      break
    }
    case 'complete': {
      if (ev.status !== 'abnormal_return' && ev.status !== 'pending_receipt') {
        return { success: false, message: `当前状态[${ev.status}]不可提交结果` }
      }
      if (!params.result) {
        return { success: false, message: '处置结果必填' }
      }
      updates.push('result = ?'); vals.push(params.result)
      updates.push('return_reason = ?'); vals.push('')
      updates.push('abnormal_tags = ?'); vals.push('[]')
      break
    }
    case 'dispatch': {
      if (!params.targetUserId) {
        return { success: false, message: '目标处理人必填' }
      }
      const target = getUserById(params.targetUserId)
      if (!target) return { success: false, message: '目标处理人不存在' }
      updates.push('current_handler_id = ?'); vals.push(target.id)
      updates.push('current_handler_name = ?'); vals.push(target.name)
      updates.push('current_handler_role = ?'); vals.push(target.role)
      break
    }
  }

  updates.push('status = ?'); vals.push(newStatus)
  updates.push('updated_at = ?'); vals.push(now)
  vals.push(params.eventId)

  db.prepare(`UPDATE grid_events SET ${updates.join(', ')} WHERE id = ?`).run(...vals)

  const actionName = {
    sign: '签收完成',
    return: '异常回传',
    complete: '补正提交',
    dispatch: '处置派单'
  }[params.action]

  createAudit(params.eventId, actionName, params.operator, oldStatus, newStatus,
    params.returnReason || params.result || params.auditRemark || actionName)

  const updated = getEventDetail(params.eventId)!
  return { success: true, message: `${actionName}成功`, data: updated }
}

export interface BatchParams {
  eventIds: string[]
  operator: User
  action: 'sign' | 'return' | 'complete'
  result?: string
  returnReason?: string
  auditRemark?: string
}

export function batchProcess(params: BatchParams): { results: BatchResult[]; allSuccess: boolean; summary: string } {
  const results: BatchResult[] = []
  let successCount = 0

  for (const eid of params.eventIds) {
    const ev = getEventDetail(eid)
    const eventNo = ev?.event_no || eid.slice(-8)

    if (ev && ev.is_overdue && params.action === 'sign') {
      results.push({
        event_id: eid,
        event_no: eventNo,
        success: false,
        message: '逾期单据不能整批放行，请单独处理并填写延期说明'
      })
      continue
    }

    const r = processEvent({
      eventId: eid,
      operator: params.operator,
      action: params.action,
      result: params.result,
      returnReason: params.returnReason,
      auditRemark: params.auditRemark
    })
    if (r.success) successCount++
    results.push({
      event_id: eid,
      event_no: eventNo,
      success: r.success,
      message: r.message
    })
  }

  const allSuccess = successCount === results.length
  const summary = `批量操作完成：成功${successCount}条，失败${results.length - successCount}条，共${results.length}条`
  return { results, allSuccess, summary }
}

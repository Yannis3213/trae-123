import { db, initTables, getDbPath } from './db'
import { runInit } from './scripts/init-db'
import type { GridEvent, AuditLog, User, Role, EventStatus, BatchResult } from './types'
import dayjs from 'dayjs'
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

export function parseJsonField<T>(raw: string, fallback: T): T {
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
  remark: string,
  target?: User
) {
  db.prepare(`
    INSERT INTO audit_logs (id, event_id, action, operator_id, operator_name, operator_role, old_status, new_status, remark, target_handler_id, target_handler_name, target_handler_role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid(), eventId, action, operator.id, operator.name, operator.role,
    oldStatus, newStatus, remark,
    target?.id || '', target?.name || '', target?.role || '',
    dayjs().format('YYYY-MM-DD HH:mm:ss')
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

const STATUS_TRANSITION: Record<string, EventStatus[]> = {
  dispatch: ['pending_receipt', 'abnormal_return'],
  sign: ['pending_receipt'],
  return: ['pending_receipt', 'abnormal_return'],
  complete: ['abnormal_return', 'pending_receipt']
}

export function processEvent(params: ProcessEventParams): { success: boolean; message: string; data?: GridEvent } {
  const ev = getEventDetail(params.eventId)
  if (!ev) return { success: false, message: '事件单不存在' }

  const { operator, action } = params
  const isExactHandler = operator.id === ev.current_handler_id && operator.role === ev.current_handler_role
  const isSubmitter = operator.id === ev.submitter_id && operator.role === 'community_worker'

  switch (action) {
    case 'dispatch': {
      if (operator.role !== 'street_clerk') {
        return { success: false, message: '【越权】仅街道科员可执行处置派单' }
      }
      if (!isExactHandler) {
        return { success: false, message: `【越权】此单据当前处理人是[${ev.current_handler_name}]，仅该处理人可派单` }
      }
      if (!params.targetUserId) {
        return { success: false, message: '目标处理人必填' }
      }
      const target = getUserById(params.targetUserId)
      if (!target) return { success: false, message: '目标处理人不存在' }
      if (target.role === 'street_clerk') {
        return { success: false, message: '【流转限制】禁止派给其他街道科员，请选择社区专干补正或分管领导复核' }
      }
      const hasResult = !!ev.result && ev.result.trim().length > 0
      if (hasResult) {
        if (target.role !== 'leader') {
          return { success: false, message: `【流转限制】此单据已有处置结果(${ev.result.slice(0,12)}...)，禁止派给${target.role === 'community_worker' ? '社区专干绕开复核' : '同角色内部流转'}，仅可报送分管领导复核关闭` }
        }
      } else {
        if (target.role !== 'community_worker') {
          return { success: false, message: '【流转限制】尚未填写处置结果时，请先派给社区专干补正材料，不可直接报送领导' }
        }
      }
      break
    }
    case 'sign': {
      if (operator.role !== 'leader') {
        return { success: false, message: `【越权】仅分管领导可执行复核关闭，${operator.role === 'street_clerk' ? '街道科员请通过处置派单流转至领导复核' : '请补正提交后由领导复核关闭'}` }
      }
      if (!isExactHandler) {
        return { success: false, message: `【越权】此单据当前分管领导是[${ev.current_handler_name}]，仅该领导可复核关闭` }
      }
      break
    }
    case 'return': {
      if (operator.role === 'community_worker') {
        if (!isSubmitter) {
          return { success: false, message: '【越权】社区专干仅可退回自己发起的单据' }
        }
        if (!isExactHandler) {
          return { success: false, message: `【越权】此单据当前不在您的待办队列（当前处理人：${ev.current_handler_name}）` }
        }
      } else {
        if (!isExactHandler) {
          return { success: false, message: `【越权】此单据当前处理人是[${ev.current_handler_name}]，仅该处理人可发起异常回传` }
        }
      }
      if (!params.returnReason || !params.returnReason.trim()) {
        return { success: false, message: '退回原因必填，用于留痕审计' }
      }
      break
    }
    case 'complete': {
      if (operator.role !== 'community_worker') {
        return { success: false, message: '【越权】仅社区专干可对单据进行补正提交处置结果' }
      }
      if (!isSubmitter) {
        return { success: false, message: '【越权】仅发起人（社区专干）可补正提交本单据' }
      }
      if (!isExactHandler) {
        return { success: false, message: `【越权】此单据当前不在您的补正队列（当前处理人：${ev.current_handler_name}）` }
      }
      if (!params.result || !params.result.trim()) {
        return { success: false, message: '处置结果必填' }
      }
      break
    }
  }

  const allowed = STATUS_TRANSITION[action]
  if (!allowed || !allowed.includes(ev.status)) {
    return { success: false, message: `动作[${action}]不可在状态[${ev.status}]上执行` }
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  const oldStatus = ev.status
  let newStatus = ev.status
  const updates: string[] = []
  const vals: any[] = []

  switch (action) {
    case 'dispatch': {
      const target = getUserById(params.targetUserId!)!
      newStatus = 'pending_receipt'
      updates.push('current_handler_id = ?'); vals.push(target.id)
      updates.push('current_handler_name = ?'); vals.push(target.name)
      updates.push('current_handler_role = ?'); vals.push(target.role)
      break
    }

    case 'sign': {
      newStatus = 'receipt_completed'
      if (params.result) {
        updates.push('result = ?'); vals.push(params.result)
      }
      updates.push('audit_remark = ?')
      vals.push(params.auditRemark || '分管领导复核通过，月底集中处理闭环')
      break
    }

    case 'return': {
      newStatus = 'abnormal_return'
      updates.push('return_reason = ?'); vals.push(params.returnReason!)
      const abnormal = parseJsonField<string[]>(ev.abnormal_tags, [])
      if (!abnormal.includes('异常回传')) abnormal.push('异常回传')
      updates.push('abnormal_tags = ?'); vals.push(JSON.stringify(abnormal))
      if (operator.role !== 'community_worker') {
        updates.push('current_handler_id = ?'); vals.push(ev.submitter_id)
        updates.push('current_handler_name = ?'); vals.push(ev.submitter_name)
        updates.push('current_handler_role = ?'); vals.push('community_worker')
      }
      break
    }

    case 'complete': {
      newStatus = 'pending_receipt'
      updates.push('result = ?'); vals.push(params.result!)
      updates.push('return_reason = ?'); vals.push('')
      updates.push('abnormal_tags = ?'); vals.push('[]')
      const leader = getAllUsers().find(u => u.role === 'leader')
      if (leader) {
        updates.push('current_handler_id = ?'); vals.push(leader.id)
        updates.push('current_handler_name = ?'); vals.push(leader.name)
        updates.push('current_handler_role = ?'); vals.push(leader.role)
      }
      break
    }
  }

  if (params.auditRemark && !updates.some(u => u.startsWith('audit_remark'))) {
    updates.push('audit_remark = ?'); vals.push(params.auditRemark)
  }

  updates.push('status = ?'); vals.push(newStatus)
  updates.push('updated_at = ?'); vals.push(now)
  vals.push(params.eventId)

  db.prepare(`UPDATE grid_events SET ${updates.join(', ')} WHERE id = ?`).run(...vals)

  const actionName = {
    sign: '分管领导确认关闭',
    return: '异常回传',
    complete: '补正提交',
    dispatch: '处置派单'
  }[action]

  const combinedRemark = [params.returnReason, params.result, params.auditRemark].filter(Boolean).join(' | ') || actionName
  let targetUser: User | undefined
  if (action === 'dispatch' && params.targetUserId) {
    targetUser = getUserById(params.targetUserId) || undefined
  } else if (action === 'complete') {
    targetUser = getAllUsers().find(u => u.role === 'leader')
  }
  createAudit(params.eventId, actionName, operator, oldStatus, newStatus, combinedRemark, targetUser)

  const updated = getEventDetail(params.eventId)!
  return { success: true, message: `${actionName}成功，状态已持久化`, data: updated }
}

export interface BatchParams {
  eventIds: string[]
  operator: User
  action: 'sign' | 'return' | 'complete'
  result?: string
  returnReason?: string
  auditRemark?: string
}

export function batchProcess(params: BatchParams): { results: BatchResult[]; allSuccess: boolean; summary: string; batchId?: string } {
  const results: BatchResult[] = []
  let successCount = 0
  const failDetails: any[] = []
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  const batchId = uid()

  for (const eid of params.eventIds) {
    const ev = getEventDetail(eid)
    const eventNo = ev?.event_no || eid.slice(-8)

    let r: { success: boolean; message: string }
    if (ev && ev.is_overdue && params.action === 'sign') {
      r = { success: false, message: '逾期单据不能整批放行，请单独处理并填写延期说明' }
    } else {
      r = processEvent({
        eventId: eid,
        operator: params.operator,
        action: params.action,
        result: params.result,
        returnReason: params.returnReason,
        auditRemark: params.auditRemark
      })
    }

    if (r.success) {
      successCount++
    } else {
      failDetails.push({
        id: uid(),
        batch_id: batchId,
        event_id: eid,
        event_no: eventNo,
        reason: r.message,
        operator_id: params.operator.id,
        operator_role: params.operator.role,
        action: params.action,
        current_handler_id: ev?.current_handler_id || '',
        current_handler_role: ev?.current_handler_role || '',
        event_status: ev?.status || '',
        target_handler_id: params.action === 'dispatch' && (params as any).targetUserId ? (params as any).targetUserId : '',
        target_handler_name: params.action === 'dispatch' && (params as any).targetUserId ? getUserById((params as any).targetUserId)?.name || '' : '',
        target_handler_role: params.action === 'dispatch' && (params as any).targetUserId ? getUserById((params as any).targetUserId)?.role || '' : '',
        created_at: now
      })
    }
    results.push({
      event_id: eid,
      event_no: eventNo,
      success: r.success,
      message: r.message
    })
  }

  const allSuccess = successCount === results.length
  const summary = `批量操作完成：成功${successCount}条，失败${results.length - successCount}条，共${results.length}条`

  const insertBatch = db.prepare(`
    INSERT INTO batch_operations (id, operator_id, operator_name, operator_role, action, total_count, success_count, fail_count, result_summary, result_json, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertBatch.run(
    batchId, params.operator.id, params.operator.name, params.operator.role, params.action,
    results.length, successCount, results.length - successCount, summary,
    JSON.stringify(results),
    [params.returnReason, params.result, params.auditRemark].filter(Boolean).join(' | ') || '',
    now
  )

  if (failDetails.length > 0) {
    const insertFail = db.prepare(`
      INSERT INTO batch_fail_details (id, batch_id, event_id, event_no, reason, operator_id, operator_role, action, current_handler_id, current_handler_role, event_status, target_handler_id, target_handler_name, target_handler_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const tx = db.transaction(() => {
      for (const fd of failDetails) {
        insertFail.run(fd.id, fd.batch_id, fd.event_id, fd.event_no, fd.reason,
          fd.operator_id, fd.operator_role, fd.action,
          fd.current_handler_id, fd.current_handler_role, fd.event_status,
          fd.target_handler_id, fd.target_handler_name, fd.target_handler_role,
          fd.created_at)
      }
    })
    tx()
  }

  return { results, allSuccess, summary, batchId }
}

export function getBatchFailsByEvent(eventId: string): any[] {
  return db.prepare(`
    SELECT * FROM batch_fail_details WHERE event_id = ? ORDER BY created_at DESC
  `).all(eventId)
}

export function getRecentBatches(limit = 10): any[] {
  return db.prepare(`
    SELECT * FROM batch_operations ORDER BY created_at DESC LIMIT ?
  `).all(limit)
}

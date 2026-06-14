import fs from 'fs'
import path from 'path'
import { db } from '../db.js'
import { CONFIG, STATUS, ROLES, STATUS_FLOW, MODULE_KEYS, MODULE_LABELS, ROLE_LABELS, STATUS_LABELS } from '../config.js'
import { authHook } from '../middleware/auth.js'
import { genId, now, genTicketCode, checkModuleCompleteness, validateTicketAction } from '../utils.js'

export default async function (fastify) {
  fastify.addHook('preHandler', authHook)

  fastify.get('/api/tickets', async (request) => {
    const { page = 1, pageSize = 20, status, keyword, role, current_handler, is_overdue } = request.query
    const user = request.user

    let where = []
    let params = []

    if (role === 'mine') {
      where.push('(current_role = ? AND (current_handler IS NULL OR current_handler = ?))')
      params.push(user.role, user.id)
    }

    if (status) {
      where.push('status = ?')
      params.push(status)
    }
    if (is_overdue !== undefined) {
      where.push('is_overdue = ?')
      params.push(is_overdue)
    }
    if (keyword) {
      where.push('(code LIKE ? OR title LIKE ? OR customer_name LIKE ?)')
      const kw = `%${keyword}%`
      params.push(kw, kw, kw)
    }

    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : ''
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM tickets ${whereSql}`).get(...params).cnt
    const rows = db.prepare(`SELECT * FROM tickets ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, Number(pageSize), (Number(page) - 1) * Number(pageSize))

    const stats = db.prepare(`
      SELECT status, COUNT(*) as cnt FROM tickets
      WHERE current_role = ? OR current_handler = ?
      GROUP BY status
    `).all(user.role, user.id)
    const statMap = Object.fromEntries(stats.map(s => [s.status, s.cnt]))

    return {
      code: 0,
      data: {
        list: rows,
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        stats: {
          pending_verify: statMap[STATUS.PENDING_VERIFY] || 0,
          verify_failed: statMap[STATUS.VERIFY_FAILED] || 0,
          verify_done: statMap[STATUS.VERIFY_DONE] || 0,
          total
        },
        enums: { STATUS, STATUS_LABELS, ROLES, ROLE_LABELS, MODULE_KEYS, MODULE_LABELS }
      }
    }
  })

  fastify.get('/api/tickets/:id', async (request, reply) => {
    const { id } = request.params
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
    if (!ticket) return reply.code(404).send({ code: 404, message: '单据不存在' })

    const modules = db.prepare('SELECT * FROM ticket_modules WHERE ticket_id = ? ORDER BY module_key').all(id)
    const attachments = db.prepare('SELECT * FROM attachments WHERE ticket_id = ? ORDER BY uploaded_at DESC').all(id)
    const records = db.prepare('SELECT * FROM process_records WHERE ticket_id = ? ORDER BY created_at DESC').all(id)
    const notes = db.prepare('SELECT * FROM audit_notes WHERE ticket_id = ? ORDER BY created_at DESC').all(id)

    const handlers = db.prepare("SELECT id, name, role FROM users WHERE role = ?").all(ticket.current_role)
    const previousOpinion = records.length > 0 ? records[0].opinion : ''

    return {
      code: 0,
      data: {
        ticket,
        modules,
        attachments,
        records,
        notes,
        handlers,
        previousOpinion,
        enums: { STATUS, STATUS_LABELS, ROLES, ROLE_LABELS, MODULE_KEYS, MODULE_LABELS }
      }
    }
  })

  fastify.post('/api/tickets', async (request) => {
    const user = request.user
    const data = request.body
    const id = genId('t_')
    const code = genTicketCode()
    const nowTime = now()
    db.prepare(`INSERT INTO tickets (id, code, title, customer_name, product_line, priority, status, current_role, current_handler, submitter, version, deadline, created_at, updated_at, is_overdue, feedback_status, review_status, visit_status, exception_reason, import_batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, code, data.title, data.customer_name, data.product_line || 'CRM标准版', data.priority || 'medium',
      STATUS.PENDING_VERIFY, ROLES.CSM, null, user.id, 1, data.deadline, nowTime, nowTime, 0,
      'pending', 'pending', 'pending', null, data.import_batch_id || null
    )
    const t = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
    return { code: 0, data: t }
  })

  fastify.put('/api/tickets/:id/modules', async (request) => {
    const { id } = request.params
    const { modules } = request.body
    const user = request.user
    const tx = db.transaction(() => {
      for (const m of modules) {
        const existing = db.prepare('SELECT id FROM ticket_modules WHERE ticket_id = ? AND module_key = ?').get(id, m.module_key)
        if (existing) {
          db.prepare('UPDATE ticket_modules SET content = ?, evidence = ?, status = ?, updated_at = ? WHERE id = ?').run(m.content || null, m.evidence || null, m.status || 'pending', now(), existing.id)
        } else {
          db.prepare('INSERT INTO ticket_modules (id, ticket_id, module_key, content, evidence, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(genId('m_'), id, m.module_key, m.content || null, m.evidence || null, m.status || 'pending', now(), now())
        }
        const statusField = `${m.module_key}_status`
        db.prepare(`UPDATE tickets SET ${statusField} = ?, updated_at = ? WHERE id = ?`).run(m.status || 'pending', now(), id)
      }
    })
    tx()
    return { code: 0, message: '模块数据已更新' }
  })

  fastify.post('/api/tickets/:id/action', async (request, reply) => {
    const { id } = request.params
    const payload = request.body
    const user = request.user

    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
    const validation = validateTicketAction(ticket, user, payload)
    if (!validation.ok) {
      const recordId = genId('pr_')
      db.prepare('INSERT INTO process_records (id, ticket_id, handler_id, handler_name, handler_role, from_status, to_status, action, opinion, is_exception, exception_reason, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        recordId, id, user.id, user.name, user.role, ticket.status, ticket.status, payload.action || 'exception',
        payload.opinion || null, 1, validation.errors.join('；'), ticket.version, now()
      )
      db.prepare('UPDATE tickets SET exception_reason = ?, updated_at = ? WHERE id = ?').run(validation.errors.join('；'), now(), id)
      return reply.code(400).send({ code: 400, message: validation.errors.join('；'), errors: validation.errors })
    }

    const flow = STATUS_FLOW[user.role]
    let newStatus = ticket.status
    let newRole = ticket.current_role
    let newHandler = payload.next_handler || null

    if (payload.action === 'pass' || payload.action === 'submit') {
      if (ticket.status === STATUS.VERIFY_FAILED) {
        newStatus = STATUS.PENDING_VERIFY
      }
      if (flow.nextRole) {
        newRole = flow.nextRole
      }
      newHandler = payload.next_handler || null
    } else if (payload.action === 'complete') {
      newStatus = STATUS.VERIFY_DONE
      newRole = null
      newHandler = null
    } else if (payload.action === 'reject') {
      newStatus = STATUS.VERIFY_FAILED
      newRole = ROLES.CONSULTANT
      newHandler = null
    } else if (payload.action === 'return') {
      newStatus = STATUS.VERIFY_FAILED
      newRole = ROLES.CSM
      newHandler = ticket.submitter
    }

    const newVersion = ticket.version + 1
    const tx = db.transaction(() => {
      db.prepare('UPDATE tickets SET status = ?, current_role = ?, current_handler = ?, version = ?, updated_at = ?, exception_reason = NULL WHERE id = ?').run(
        newStatus, newRole, newHandler, newVersion, now(), id
      )
      db.prepare('INSERT INTO process_records (id, ticket_id, handler_id, handler_name, handler_role, from_status, to_status, action, opinion, is_exception, exception_reason, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        genId('pr_'), id, user.id, user.name, user.role, ticket.status, newStatus, payload.action,
        payload.opinion || null, 0, null, newVersion, now()
      )
    })
    tx()

    return { code: 0, message: '操作成功', data: { status: newStatus, version: newVersion } }
  })

  fastify.post('/api/tickets/:id/notes', async (request) => {
    const { id } = request.params
    const { content } = request.body
    const user = request.user
    const nid = genId('n_')
    db.prepare('INSERT INTO audit_notes (id, ticket_id, author_id, author_name, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      nid, id, user.id, user.name, content, now()
    )
    return { code: 0, data: { id: nid } }
  })

  fastify.post('/api/tickets/batch-action', async (request) => {
    const { ids, action, opinion, next_handler } = request.body
    const user = request.user

    const batchId = genId('ba_')
    const batchNo = 'BATCH' + Date.now()
    const results = []
    let successCount = 0
    let failedCount = 0

    db.prepare(`INSERT INTO batch_audits (id, batch_no, action, opinion, total_count, success_count, failed_count, operator_id, operator_name, operator_role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      batchId, batchNo, action, opinion || null, ids.length, 0, 0,
      user.id, user.name, user.role, now()
    )

    const classifyError = (msg) => {
      if (!msg) return 'exception'
      if (msg.indexOf('不存在') >= 0) return 'empty'
      if (msg.indexOf('越权') >= 0) return 'permission'
      if (msg.indexOf('证据') >= 0 || msg.indexOf('缺少必填模块') >= 0) return 'missing_evidence'
      if (msg.indexOf('状态冲突') >= 0) return 'status_conflict'
      if (msg.indexOf('版本冲突') >= 0) return 'version_conflict'
      if (msg.indexOf('缺少必填参数') >= 0) return 'missing_param'
      return 'exception'
    }

    const insertFailItem = (ticketId, ticketCode, errorType, reason, isValidTicket) => {
      db.prepare(`INSERT INTO batch_fail_items (id, batch_id, ticket_id, ticket_code, error_type, reason, is_valid_ticket, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
        genId('fi_'), batchId, ticketId, ticketCode, errorType, reason, isValidTicket ? 1 : 0, now()
      )
    }

    const insertProcessRecord = (ticketId, fromStatus, toStatus, isException, exceptionReason, version) => {
      db.prepare(`INSERT INTO process_records (id, ticket_id, batch_id, handler_id, handler_name, handler_role, from_status, to_status, action, opinion, is_exception, exception_reason, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        genId('pr_'), ticketId, batchId, user.id, user.name, user.role,
        fromStatus, toStatus, 'batch_' + action, opinion || null,
        isException ? 1 : 0, exceptionReason || null, version, now()
      )
    }

    for (const id of ids) {
      let ticket = null
      try {
        ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)

        if (!ticket) {
          const errMsg = '需求跟踪单不存在'
          const errorType = classifyError(errMsg)
          insertFailItem(id, null, errorType, errMsg, false)
          failedCount++
          results.push({
            id, code: null, success: false,
            error_type: errorType, reason: errMsg, is_valid_ticket: false
          })
          continue
        }

        const validation = validateTicketAction(ticket, user, { action, version: ticket.version })
        if (!validation.ok) {
          const errMsg = validation.errors.join('；')
          const errorType = classifyError(errMsg)
          insertProcessRecord(ticket.id, ticket.status, ticket.status, 1, errMsg, ticket.version)
          insertFailItem(ticket.id, ticket.code, errorType, errMsg, true)
          db.prepare('UPDATE tickets SET exception_reason = ?, updated_at = ? WHERE id = ?').run(errMsg, now(), id)
          failedCount++
          results.push({
            id, code: ticket.code, success: false,
            error_type: errorType, reason: errMsg, is_valid_ticket: true
          })
          continue
        }

        const flow = STATUS_FLOW[user.role]
        let newStatus = ticket.status
        let newRole = ticket.current_role
        let newHandler = next_handler || null

        if (action === 'pass' || action === 'submit') {
          if (ticket.status === STATUS.VERIFY_FAILED) {
            newStatus = STATUS.PENDING_VERIFY
          }
          if (flow.nextRole) newRole = flow.nextRole
        } else if (action === 'complete') {
          newStatus = STATUS.VERIFY_DONE
          newRole = null
          newHandler = null
        } else if (action === 'reject') {
          newStatus = STATUS.VERIFY_FAILED
          newRole = ROLES.CONSULTANT
        }

        const newVersion = ticket.version + 1
        const tx = db.transaction(() => {
          db.prepare('UPDATE tickets SET status = ?, current_role = ?, current_handler = ?, version = ?, updated_at = ?, exception_reason = NULL WHERE id = ?').run(
            newStatus, newRole, newHandler, newVersion, now(), id
          )
          insertProcessRecord(ticket.id, ticket.status, newStatus, 0, null, newVersion)
        })
        tx()
        successCount++
        results.push({
          id, code: ticket.code, success: true,
          error_type: '', reason: '', is_valid_ticket: true
        })
      } catch (e) {
        const errorType = classifyError(e.message)
        if (ticket) {
          insertProcessRecord(ticket.id, ticket.status || 'unknown', ticket.status || 'unknown', 1, e.message, ticket.version || 0)
          insertFailItem(ticket.id, ticket.code, errorType, e.message, true)
        } else {
          insertFailItem(id, null, errorType, e.message, false)
        }
        failedCount++
        results.push({
          id, code: ticket ? ticket.code : null, success: false,
          error_type: errorType, reason: e.message, is_valid_ticket: !!ticket
        })
      }
    }

    db.prepare('UPDATE batch_audits SET success_count = ?, failed_count = ? WHERE id = ?').run(successCount, failedCount, batchId)

    const failItems = db.prepare('SELECT * FROM batch_fail_items WHERE batch_id = ? ORDER BY created_at').all(batchId)

    return {
      code: 0,
      data: {
        batch_id: batchId,
        batch_no: batchNo,
        total: ids.length,
        success: successCount,
        failed: failedCount,
        results,
        fail_items: failItems
      }
    }
  })

  fastify.get('/api/batch-audits/:id/fail-items', async (request, reply) => {
    const { id } = request.params
    const batch = db.prepare('SELECT * FROM batch_audits WHERE id = ?').get(id)
    if (!batch) return reply.code(404).send({ code: 404, message: '批量审计记录不存在' })
    const failItems = db.prepare('SELECT * FROM batch_fail_items WHERE batch_id = ? ORDER BY created_at').all(id)
    const retryableItems = failItems.filter(fi => fi.is_valid_ticket === 1 && fi.ticket_id)
    return {
      code: 0,
      data: {
        batch,
        fail_items: failItems,
        retryable_ids: retryableItems.map(fi => fi.ticket_id)
      }
    }
  })

  fastify.get('/api/tickets/:id/attachments', async (request) => {
    const { id } = request.params
    const list = db.prepare('SELECT * FROM attachments WHERE ticket_id = ? ORDER BY uploaded_at DESC').all(id)
    return { code: 0, data: { list } }
  })

  fastify.post('/api/tickets/:id/attachments', async (request, reply) => {
    const { id } = request.params
    const user = request.user
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
    if (!ticket) return reply.code(404).send({ code: 404, message: '单据不存在' })

    const parts = request.parts()
    const saved = []
    for await (const part of parts) {
      if (part.file) {
        const safeName = part.filename || 'attachment'
        const ext = (safeName.split('.').pop() || '').toLowerCase()
        const storedName = genId('att_') + (ext ? '.' + ext : '')
        const filePath = path.join(CONFIG.UPLOAD_DIR, storedName)
        const fileBuff = await part.toBuffer()
        fs.writeFileSync(filePath, fileBuff)
        const attId = genId('a_')
        db.prepare('INSERT INTO attachments (id, ticket_id, module_key, file_name, file_path, file_size, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          attId, id, null, safeName, filePath, fileBuff.length, user.id, now()
        )
        saved.push({ id: attId, file_name: safeName, file_size: fileBuff.length, uploaded_at: now() })
      }
    }
    return { code: 0, data: { saved } }
  })

  fastify.get('/api/attachments/:id/download', async (request, reply) => {
    const { id } = request.params
    const authHeader = request.headers.authorization
    const q = request.query || {}
    const queryToken = q.token
    let token = null
    if (authHeader && typeof authHeader === 'string' && authHeader.indexOf('Bearer ') === 0) {
      token = authHeader.slice(7)
    } else {
      token = queryToken
    }
    const { verifyToken } = await import('../utils.js')
    if (!token || !verifyToken(token)) {
      return reply.code(401).send({ code: 401, message: '未登录或登录已过期' })
    }
    const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id)
    if (!att) return reply.code(404).send({ code: 404, message: '附件不存在' })
    if (!fs.existsSync(att.file_path)) return reply.code(404).send({ code: 404, message: '文件已丢失' })
    reply.header('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(att.file_name))
    return fs.createReadStream(att.file_path)
  })
}

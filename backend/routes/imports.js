import { db } from '../db.js'
import { authHook } from '../middleware/auth.js'
import { genId, now, genTicketCode } from '../utils.js'
import { STATUS, ROLES, MODULE_KEYS } from '../config.js'

export default async function (fastify) {
  fastify.addHook('preHandler', authHook)

  fastify.get('/api/import/batches', async (request) => {
    const { page = 1, pageSize = 20 } = request.query
    const total = db.prepare('SELECT COUNT(*) as cnt FROM import_batches').get().cnt
    const list = db.prepare('SELECT * FROM import_batches ORDER BY imported_at DESC LIMIT ? OFFSET ?').all(Number(pageSize), (Number(page) - 1) * Number(pageSize))
    return { code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } }
  })

  fastify.get('/api/import/batches/:id/records', async (request) => {
    const { id } = request.params
    const list = db.prepare('SELECT * FROM import_records WHERE batch_id = ? ORDER BY created_at').all(id)
    return { code: 0, data: { list } }
  })

  fastify.post('/api/import/upload', async (request) => {
    const user = request.user
    const data = request.body
    const rows = data.rows || []
    const source = data.source || '手动导入'
    const overwrite = data.overwrite || false

    const batchId = genId('b_')
    const batchNo = 'BATCH' + Date.now()
    const totalCount = rows.length
    let successCount = 0
    let failedCount = 0
    let conflictCount = 0
    const results = []

    db.prepare('INSERT INTO import_batches (id, batch_no, source, total_count, success_count, failed_count, conflict_count, status, imported_by, imported_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      batchId, batchNo, source, totalCount, 0, 0, 0, 'processing', user.id, now()
    )

    const tx = db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        try {
          const existing = db.prepare('SELECT * FROM tickets WHERE code = ?').get(row.code)
          if (existing && !overwrite) {
            conflictCount++
            db.prepare('INSERT INTO import_records (id, batch_id, ticket_id, row_data, status, reason, diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
              genId('ir_'), batchId, existing.id, JSON.stringify(row), 'conflict',
              '重复回填：单据编号已存在，如需覆盖请启用覆盖模式', JSON.stringify({ online: existing.code, offline: row.code }), now()
            )
            results.push({ rowIndex: i + 1, success: false, status: 'conflict', reason: '重复回填：单据编号已存在', code: row.code })
            continue
          }

          if (existing && overwrite) {
            const diff = {}
            if (existing.title !== row.title) diff.title = { old: existing.title, new: row.title }
            if (existing.customer_name !== row.customer_name) diff.customer_name = { old: existing.customer_name, new: row.customer_name }
            if (Object.keys(diff).length > 0) {
              db.prepare('INSERT INTO import_records (id, batch_id, ticket_id, row_data, status, reason, diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
                genId('ir_'), batchId, existing.id, JSON.stringify(row), 'conflict',
                '线上线下冲突：检测到数据差异，已按覆盖请求更新', JSON.stringify(diff), now()
              )
              db.prepare('UPDATE tickets SET title = ?, customer_name = ?, product_line = ?, updated_at = ? WHERE id = ?').run(
                row.title || existing.title, row.customer_name || existing.customer_name, row.product_line || existing.product_line, now(), existing.id
              )
              conflictCount++
              successCount++
              results.push({ rowIndex: i + 1, success: true, status: 'overwritten', reason: '已覆盖存在的差异数据', code: row.code })
            } else {
              db.prepare('INSERT INTO import_records (id, batch_id, ticket_id, row_data, status, reason, diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
                genId('ir_'), batchId, existing.id, JSON.stringify(row), 'duplicate',
                '重复回填：数据完全一致，无需更新', null, now()
              )
              conflictCount++
              results.push({ rowIndex: i + 1, success: false, status: 'duplicate', reason: '重复回填：数据完全一致', code: row.code })
            }
            continue
          }

          if (!row.title || !row.customer_name) {
            failedCount++
            db.prepare('INSERT INTO import_records (id, batch_id, ticket_id, row_data, status, reason, diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
              genId('ir_'), batchId, null, JSON.stringify(row), 'failed',
              '缺少必填字段：标题或客户名称', null, now()
            )
            results.push({ rowIndex: i + 1, success: false, status: 'failed', reason: '缺少必填字段', code: row.code })
            continue
          }

          const tid = genId('t_')
          const code = row.code || genTicketCode()
          db.prepare(`INSERT INTO tickets (id, code, title, customer_name, product_line, priority, status, current_role, current_handler, submitter, version, deadline, created_at, updated_at, is_overdue, feedback_status, review_status, visit_status, exception_reason, import_batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
            tid, code, row.title, row.customer_name, row.product_line || 'CRM标准版', row.priority || 'medium',
            STATUS.PENDING_VERIFY, ROLES.CSM, null, user.id, 1, row.deadline || null, now(), now(), 0,
            row.feedback_status || 'pending', row.review_status || 'pending', row.visit_status || 'pending', null, batchId
          )
          successCount++
          db.prepare('INSERT INTO import_records (id, batch_id, ticket_id, row_data, status, reason, diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
            genId('ir_'), batchId, tid, JSON.stringify(row), 'success', null, null, now()
          )
          results.push({ rowIndex: i + 1, success: true, status: 'success', reason: '', code })
        } catch (e) {
          failedCount++
          db.prepare('INSERT INTO import_records (id, batch_id, ticket_id, row_data, status, reason, diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
            genId('ir_'), batchId, null, JSON.stringify(row), 'failed', e.message, null, now()
          )
          results.push({ rowIndex: i + 1, success: false, status: 'failed', reason: e.message, code: row.code })
        }
      }
    })
    tx()

    db.prepare('UPDATE import_batches SET success_count = ?, failed_count = ?, conflict_count = ?, status = ? WHERE id = ?').run(
      successCount, failedCount, conflictCount, 'done', batchId
    )

    return {
      code: 0,
      data: {
        batch_id: batchId,
        batch_no: batchNo,
        total: totalCount,
        success: successCount,
        failed: failedCount,
        conflict: conflictCount,
        results
      }
    }
  })

  fastify.post('/api/import/batches/:id/retry', async (request) => {
    const { id } = request.params
    const user = request.user
    const records = db.prepare("SELECT * FROM import_records WHERE batch_id = ? AND status IN ('failed', 'conflict')").all(id)
    const results = []
    let retrySuccess = 0
    let retryFailed = 0

    for (const rec of records) {
      try {
        const row = JSON.parse(rec.row_data || '{}')
        const existing = rec.ticket_id ? db.prepare('SELECT * FROM tickets WHERE id = ?').get(rec.ticket_id) : null

        if (!row.title || !row.customer_name) {
          retryFailed++
          results.push({ id: rec.id, success: false, reason: '仍缺少必填字段' })
          continue
        }

        if (existing) {
          db.prepare('UPDATE tickets SET title = ?, customer_name = ?, product_line = ?, updated_at = ? WHERE id = ?').run(
            row.title || existing.title, row.customer_name || existing.customer_name, row.product_line || existing.product_line, now(), existing.id
          )
          db.prepare('UPDATE import_records SET status = ?, reason = ? WHERE id = ?').run('success', '重试成功', rec.id)
          retrySuccess++
          results.push({ id: rec.id, success: true })
          continue
        }

        const tid = genId('t_')
        const code = row.code || genTicketCode()
        db.prepare(`INSERT INTO tickets (id, code, title, customer_name, product_line, priority, status, current_role, current_handler, submitter, version, deadline, created_at, updated_at, is_overdue, feedback_status, review_status, visit_status, exception_reason, import_batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          tid, code, row.title, row.customer_name, row.product_line || 'CRM标准版', row.priority || 'medium',
          STATUS.PENDING_VERIFY, ROLES.CSM, null, user.id, 1, row.deadline || null, now(), now(), 0,
          'pending', 'pending', 'pending', null, id
        )
        db.prepare('UPDATE import_records SET status = ?, reason = ?, ticket_id = ? WHERE id = ?').run('success', '重试成功', tid, rec.id)
        retrySuccess++
        results.push({ id: rec.id, success: true, code })
      } catch (e) {
        retryFailed++
        db.prepare('UPDATE import_records SET reason = ? WHERE id = ?').run('重试失败：' + e.message, rec.id)
        results.push({ id: rec.id, success: false, reason: e.message })
      }
    }

    const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(id)
    db.prepare('UPDATE import_batches SET success_count = ?, failed_count = ?, conflict_count = ? WHERE id = ?').run(
      batch.success_count + retrySuccess,
      Math.max(0, batch.failed_count - retrySuccess),
      Math.max(0, batch.conflict_count - (retrySuccess)),
      id
    )

    return { code: 0, data: { retrySuccess, retryFailed, results } }
  })
}

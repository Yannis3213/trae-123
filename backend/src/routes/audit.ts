import { Hono } from 'hono'
import { getDb } from '../db.js'
import { v4 as uuid } from 'uuid'
import { authMiddleware } from '../middleware/auth.js'
import type { SessionData } from '../types.js'

const audit = new Hono()

audit.use('/*', authMiddleware())

audit.get('/record/:id', (c) => {
  const db = getDb()
  const recordId = c.req.param('id')

  const record = db.prepare('SELECT id FROM sample_records WHERE id = ?').get(recordId) as any
  if (!record) {
    return c.json({ error: '记录不存在' }, 404)
  }

  const logs = db.prepare(`
    SELECT pl.*, u.display_name as operator_name
    FROM process_logs pl LEFT JOIN users u ON pl.operator_id = u.id
    WHERE pl.record_id = ? ORDER BY pl.created_at ASC
  `).all(recordId) as any[]

  const notes = db.prepare(`
    SELECT an.*, u.display_name as author_name
    FROM audit_notes an LEFT JOIN users u ON an.author_id = u.id
    WHERE an.record_id = ? ORDER BY an.created_at ASC
  `).all(recordId) as any[]

  return c.json({
    processLogs: logs.map(l => ({
      id: l.id,
      action: l.action,
      fromStatus: l.from_status,
      toStatus: l.to_status,
      operatorId: l.operator_id,
      operatorName: l.operator_name,
      operatorRole: l.operator_role,
      remark: l.remark,
      createdAt: l.created_at,
    })),
    auditNotes: notes.map(n => ({
      id: n.id,
      note: n.note,
      authorId: n.author_id,
      authorName: n.author_name,
      authorRole: n.author_role,
      createdAt: n.created_at,
    })),
  })
})

audit.post('/note', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const body = await c.req.json() as { recordId: string; note: string }

  if (!body.recordId || !body.note) {
    return c.json({ error: '记录ID和备注内容不能为空' }, 400)
  }

  const record = db.prepare('SELECT id FROM sample_records WHERE id = ?').get(body.recordId) as any
  if (!record) {
    return c.json({ error: '记录不存在' }, 404)
  }

  const id = uuid()
  db.prepare(`
    INSERT INTO audit_notes (id, record_id, note, author_id, author_role)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, body.recordId, body.note, session.userId, session.role)

  return c.json({ id, ok: true }, 201)
})

audit.get('/stats', (c) => {
  const db = getDb()

  const totalRecords = (db.prepare('SELECT COUNT(*) as cnt FROM sample_records').get() as any).cnt
  const draftCount = (db.prepare("SELECT COUNT(*) as cnt FROM sample_records WHERE status = 'draft'").get() as any).cnt
  const pendingCount = (db.prepare("SELECT COUNT(*) as cnt FROM sample_records WHERE status = 'pending_review'").get() as any).cnt
  const archivedCount = (db.prepare("SELECT COUNT(*) as cnt FROM sample_records WHERE status = 'archived'").get() as any).cnt

  const anomalyCount = (db.prepare('SELECT COUNT(*) as cnt FROM anomaly_disposals WHERE has_anomaly = 1').get() as any).cnt
  const tempAbnormalCount = (db.prepare('SELECT COUNT(*) as cnt FROM temperature_records WHERE is_normal = 0').get() as any).cnt

  const importCount = (db.prepare('SELECT COUNT(*) as cnt FROM batch_imports').get() as any).cnt
  const importedRecordCount = (db.prepare("SELECT COUNT(*) as cnt FROM batch_import_details WHERE status = 'success'").get() as any).cnt

  return c.json({
    totalRecords,
    draftCount,
    pendingCount,
    archivedCount,
    anomalyCount,
    tempAbnormalCount,
    importCount,
    importedRecordCount,
  })
})

export default audit

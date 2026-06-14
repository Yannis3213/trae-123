import { Hono } from 'hono'
import { getDb } from '../db.js'
import { v4 as uuid } from 'uuid'
import { authMiddleware, roleMiddleware } from '../middleware/auth.js'
import type { SessionData, ProcessingStage } from '../types.js'

const records = new Hono()

records.use('/*', authMiddleware())

type Session = { userId: string; username: string; role: 'production_clerk' | 'qc_supervisor' | 'production_manager'; displayName: string }

function insertProcessLog(
  db: any, recordId: string, action: string,
  fromStatus: string | null, toStatus: string | null,
  fromStage: ProcessingStage | null, toStage: ProcessingStage | null,
  opId: string, opRole: string, remark: string, version: number | null,
) {
  db.prepare(`
    INSERT INTO process_logs (id, record_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuid(), recordId, action, fromStatus, toStatus, fromStage, toStage, opId, opRole, remark, version)
}

function calcSlaDeadline(fromTime: string, hours: number): string {
  const d = new Date(fromTime)
  d.setHours(d.getHours() + hours)
  return d.toISOString().slice(0, 19).replace('T', ' ')
}

function checkOverdue(deadline: string | null): boolean {
  if (!deadline) return false
  return new Date(deadline) < new Date()
}

function validateRequiredEvidence(db: any, recordId: string): string | null {
  const food = db.prepare('SELECT sample_name, sample_amount, sample_time, keeper FROM food_samples WHERE record_id = ?').get(recordId) as any
  if (!food || !food.sample_name || !food.sample_amount || !food.sample_time || !food.keeper) {
    return '缺少食品留样信息（品名、数量、时间、留样人必填）'
  }

  const temp = db.prepare('SELECT temp_value, recorded_at, recorder FROM temperature_records WHERE record_id = ?').get(recordId) as any
  if (!temp || !temp.recorded_at || !temp.recorder) {
    return '缺少温度记录信息（温度值、记录时间、记录人必填）'
  }

  const anomaly = db.prepare('SELECT has_anomaly, disposal_method FROM anomaly_disposals WHERE record_id = ?').get(recordId) as any
  if (!anomaly) {
    return '缺少异常处置信息'
  }
  if (anomaly.has_anomaly && !anomaly.disposal_method) {
    return '存在异常但未填写处置方式，异常只允许补正或退回'
  }

  return null
}

function getProcessingStage(db: any, recordId: string): ProcessingStage | null {
  const row = db.prepare('SELECT processing_stage FROM sample_records WHERE id = ?').get(recordId) as any
  return row?.processing_stage as ProcessingStage || null
}

records.get('/', (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const { status, batch_no, role: roleFilter, stage, overdue, page = '1', pageSize = '20' } = c.req.query()

  let sql = `
    SELECT r.*, u.display_name as creator_name,
      fs.sample_name, fs.sample_amount, fs.sample_time,
      tr.temp_value, tr.unit as temp_unit, tr.is_normal as temp_normal,
      ad.has_anomaly
    FROM sample_records r
    LEFT JOIN users u ON r.created_by = u.id
    LEFT JOIN food_samples fs ON r.id = fs.record_id
    LEFT JOIN temperature_records tr ON r.id = tr.record_id
    LEFT JOIN anomaly_disposals ad ON r.id = ad.record_id
    WHERE 1=1
  `
  const params: any[] = []

  if (status) { sql += ' AND r.status = ?'; params.push(status) }
  if (batch_no) { sql += ' AND r.batch_no LIKE ?'; params.push(`%${batch_no}%`) }
  if (stage) { sql += ' AND r.processing_stage = ?'; params.push(stage) }
  if (overdue === '1') { sql += ' AND r.is_overdue = 1' }
  if (roleFilter === 'mine') {
    sql += ' AND (r.assigned_to = ? OR r.created_by = ?)'
    params.push(session.userId, session.userId)
  }

  const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM (${sql})`).get(...params) as any
  const total = countRow.cnt

  const offset = (parseInt(page) - 1) * parseInt(pageSize)
  sql += ' ORDER BY r.is_overdue DESC, r.updated_at DESC LIMIT ? OFFSET ?'
  params.push(parseInt(pageSize), offset)

  const rows = db.prepare(sql).all(...params) as any[]

  const items = rows.map(r => ({
    id: r.id,
    batchNo: r.batch_no,
    source: r.source,
    status: r.status,
    version: r.version,
    currentStep: r.current_step,
    processingStage: r.processing_stage,
    assignedTo: r.assigned_to,
    assignedRole: r.assigned_role,
    createdBy: r.created_by,
    creatorName: r.creator_name,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    slaDeadline: r.sla_deadline,
    isOverdue: !!r.is_overdue,
    returnedCount: r.returned_count || 0,
    foodSample: r.sample_name ? {
      sampleName: r.sample_name,
      sampleAmount: r.sample_amount,
      sampleTime: r.sample_time,
    } : null,
    temperature: r.temp_value !== null ? {
      tempValue: r.temp_value,
      unit: r.temp_unit,
      isNormal: !!r.temp_normal,
    } : null,
    hasAnomaly: !!r.has_anomaly,
  }))

  return c.json({ items, total, page: parseInt(page), pageSize: parseInt(pageSize) })
})

records.get('/:id', (c) => {
  const db = getDb()
  const id = c.req.param('id')

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)

  if (record.sla_deadline && !record.is_overdue && checkOverdue(record.sla_deadline)) {
    db.prepare('UPDATE sample_records SET is_overdue = 1 WHERE id = ?').run(id)
    record.is_overdue = 1
  }

  const foodSample = db.prepare('SELECT * FROM food_samples WHERE record_id = ?').get(id) as any
  const temperature = db.prepare('SELECT * FROM temperature_records WHERE record_id = ?').get(id) as any
  const anomaly = db.prepare('SELECT * FROM anomaly_disposals WHERE record_id = ?').get(id) as any
  const anomalyReasons = db.prepare(`
    SELECT ar.*, u.display_name as author_name
    FROM anomaly_reasons ar LEFT JOIN users u ON ar.created_by = u.id
    WHERE ar.record_id = ? ORDER BY ar.created_at ASC
  `).all(id) as any[]
  const attachments = db.prepare(`
    SELECT a.*, u.display_name as uploader_name
    FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.record_id = ? ORDER BY a.uploaded_at ASC
  `).all(id) as any[]
  const logs = db.prepare(`
    SELECT pl.*, u.display_name as operator_name
    FROM process_logs pl LEFT JOIN users u ON pl.operator_id = u.id
    WHERE pl.record_id = ? ORDER BY pl.created_at ASC
  `).all(id) as any[]
  const notes = db.prepare(`
    SELECT an.*, u.display_name as author_name
    FROM audit_notes an LEFT JOIN users u ON an.author_id = u.id
    WHERE an.record_id = ? ORDER BY an.created_at ASC
  `).all(id) as any[]

  return c.json({
    id: record.id,
    batchNo: record.batch_no,
    source: record.source,
    status: record.status,
    version: record.version,
    currentStep: record.current_step,
    processingStage: record.processing_stage,
    assignedTo: record.assigned_to,
    assignedRole: record.assigned_role,
    createdBy: record.created_by,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    slaDeadline: record.sla_deadline,
    isOverdue: !!record.is_overdue,
    returnedCount: record.returned_count || 0,
    foodSample: foodSample ? {
      id: foodSample.id,
      sampleName: foodSample.sample_name,
      sampleAmount: foodSample.sample_amount,
      sampleTime: foodSample.sample_time,
      sampleMethod: foodSample.sample_method,
      keeper: foodSample.keeper,
      storageLocation: foodSample.storage_location,
    } : null,
    temperature: temperature ? {
      id: temperature.id,
      tempValue: temperature.temp_value,
      unit: temperature.unit,
      recordedAt: temperature.recorded_at,
      recorder: temperature.recorder,
      equipment: temperature.equipment,
      isNormal: !!temperature.is_normal,
    } : null,
    anomaly: anomaly ? {
      id: anomaly.id,
      hasAnomaly: !!anomaly.has_anomaly,
      anomalyType: anomaly.anomaly_type,
      anomalyDesc: anomaly.anomaly_desc,
      disposalMethod: anomaly.disposal_method,
      disposalResult: anomaly.disposal_result,
      handler: anomaly.handler,
      handledAt: anomaly.handled_at,
    } : null,
    anomalyReasons: anomalyReasons.map(ar => ({
      id: ar.id,
      reasonCode: ar.reason_code,
      reasonText: ar.reason_text,
      severity: ar.severity,
      createdBy: ar.created_by,
      authorName: ar.author_name,
      createdAt: ar.created_at,
    })),
    attachments: attachments.map(a => ({
      id: a.id,
      fileName: a.file_name,
      fileType: a.file_type,
      fileSize: a.file_size,
      fileUrl: a.file_url,
      evidenceType: a.evidence_type,
      uploadedBy: a.uploaded_by,
      uploaderName: a.uploader_name,
      uploadedAt: a.uploaded_at,
    })),
    processLogs: logs.map(l => ({
      id: l.id,
      action: l.action,
      fromStatus: l.from_status,
      toStatus: l.to_status,
      fromStage: l.from_stage,
      toStage: l.to_stage,
      operatorId: l.operator_id,
      operatorName: l.operator_name,
      operatorRole: l.operator_role,
      remark: l.remark,
      version: l.version,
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

records.post('/', roleMiddleware('production_clerk'), async (c) => {
  const session = c.get('session') as Session
  const body = await c.req.json() as { batch_no?: string; source?: string }
  const db = getDb()

  const batchNo = body.batch_no || `LS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`
  const source = body.source || 'manual'
  const id = uuid()
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const deadline = calcSlaDeadline(now, 24)

  db.prepare(`
    INSERT INTO sample_records (id, batch_no, source, status, version, current_step, processing_stage,
      assigned_to, assigned_role, created_by, created_at, updated_at, sla_deadline, is_overdue)
    VALUES (?, ?, ?, 'draft', 1, 'food_sample', 'clerk',
      ?, 'production_clerk', ?, ?, ?, ?, 0)
  `).run(id, batchNo, source, session.userId, session.userId, now, now, deadline)

  db.prepare(`INSERT INTO food_samples (id, record_id) VALUES (?, ?)`).run(uuid(), id)
  db.prepare(`INSERT INTO anomaly_disposals (id, record_id) VALUES (?, ?)`).run(uuid(), id)
  insertProcessLog(db, id, 'create', null, 'draft', null, 'clerk',
    session.userId, session.role, '创建留样记录', 1)

  return c.json({ id, batchNo, status: 'draft', processingStage: 'clerk' }, 201)
})

records.put('/:id', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { version?: number; batch_no?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'draft') return c.json({ error: '只有草稿状态可编辑' }, 400)
  if (record.assigned_to !== session.userId && record.created_by !== session.userId) {
    return c.json({ error: '只有当前处理人可编辑' }, 403)
  }
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突，请刷新后重试', currentVersion: record.version }, 409)
  }
  if (body.batch_no) {
    db.prepare('UPDATE sample_records SET batch_no = ?, version = version + 1, updated_at = datetime("now") WHERE id = ?')
      .run(body.batch_no, id)
  }
  return c.json({ ok: true })
})

records.post('/:id/submit', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { version?: number; remark?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突，请刷新后重试', currentVersion: record.version }, 409)
  }

  if (record.status === 'draft') {
    if (session.role !== 'production_clerk') return c.json({ error: '只有排产文员可提交草稿' }, 403)
    if (record.assigned_to !== session.userId) return c.json({ error: '只有当前处理人可提交' }, 403)

    const evErr = validateRequiredEvidence(db, id)
    if (evErr) return c.json({ error: evErr }, 400)

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
    const deadline = calcSlaDeadline(now, 12)

    db.prepare(`
      UPDATE sample_records SET status = 'pending_review', processing_stage = 'qc_review',
        version = version + 1, assigned_to = NULL, assigned_role = 'qc_supervisor',
        updated_at = ?, sla_deadline = ?, is_overdue = 0
      WHERE id = ?
    `).run(now, deadline, id)

    insertProcessLog(db, id, 'submit', 'draft', 'pending_review', 'clerk', 'qc_review',
      session.userId, session.role, body.remark || '文员提交复核', record.version + 1)

    return c.json({ ok: true, status: 'pending_review', processingStage: 'qc_review' })
  }

  if (record.status === 'pending_review') {
    if (session.role !== 'production_manager') return c.json({ error: '只有生产经理可归档' }, 403)
    if (record.processing_stage !== 'manager_approval') {
      return c.json({ error: '须先由品控主管转交经理后才能归档' }, 400)
    }
    if (record.assigned_role !== 'production_manager' || record.assigned_to) {
      // assigned_to 允许 null，manager 群体可处理
    }

    const evErr = validateRequiredEvidence(db, id)
    if (evErr) return c.json({ error: evErr }, 400)

    const anomaly = db.prepare('SELECT has_anomaly, disposal_method FROM anomaly_disposals WHERE record_id = ?').get(id) as any
    if (anomaly?.has_anomaly && anomaly.disposal_method === 'return') {
      return c.json({ error: '异常处置方式为退回，须退回补正后再归档' }, 400)
    }

    db.prepare(`
      UPDATE sample_records SET status = 'archived', processing_stage = 'completed',
        version = version + 1, assigned_to = NULL, assigned_role = NULL,
        updated_at = datetime("now"), sla_deadline = NULL, is_overdue = 0
      WHERE id = ?
    `).run(id)

    insertProcessLog(db, id, 'archive', 'pending_review', 'archived', 'manager_approval', 'completed',
      session.userId, session.role, body.remark || '经理最终归档', record.version + 1)

    return c.json({ ok: true, status: 'archived', processingStage: 'completed' })
  }

  return c.json({ error: `当前状态 ${record.status} 不可提交` }, 400)
})

records.post('/:id/qc-approve', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as {
    version?: number; remark?: string
    attachReasons?: { reason_code: string; reason_text: string; severity?: string }[]
  }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'pending_review') return c.json({ error: '只可处理待复核记录' }, 400)
  if (record.processing_stage !== 'qc_review') return c.json({ error: '非品控处理阶段' }, 400)
  if (session.role !== 'qc_supervisor') return c.json({ error: '只有品控主管可执行品控审核' }, 403)
  if (record.assigned_to && record.assigned_to !== session.userId) {
    return c.json({ error: '非当前品控处理人' }, 403)
  }
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突', currentVersion: record.version }, 409)
  }

  const evErr = validateRequiredEvidence(db, id)
  if (evErr) return c.json({ error: `品控复核未通过：${evErr}` }, 400)

  const anomaly = db.prepare('SELECT has_anomaly, disposal_method FROM anomaly_disposals WHERE record_id = ?').get(id) as any
  if (anomaly?.has_anomaly && anomaly.disposal_method === 'return') {
    return c.json({ error: '异常处置方式为退回，不可审核通过' }, 400)
  }

  if (body.attachReasons?.length) {
    const insertReason = db.prepare(`
      INSERT INTO anomaly_reasons (id, record_id, reason_code, reason_text, severity, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    for (const r of body.attachReasons) {
      insertReason.run(uuid(), id, r.reason_code, r.reason_text || '', r.severity || 'medium', session.userId)
    }
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const deadline = calcSlaDeadline(now, 8)

  db.prepare(`
    UPDATE sample_records SET processing_stage = 'manager_approval', version = version + 1,
      assigned_role = 'production_manager', assigned_to = NULL, updated_at = ?,
      sla_deadline = ?, is_overdue = 0
    WHERE id = ?
  `).run(now, deadline, id)

  insertProcessLog(db, id, 'qc_approve', 'pending_review', 'pending_review', 'qc_review', 'manager_approval',
    session.userId, session.role, body.remark || '品控审核通过，转交经理', record.version + 1)

  return c.json({ ok: true, processingStage: 'manager_approval' })
})

records.post('/:id/forward-manager', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { version?: number; remark?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'pending_review') return c.json({ error: '只可转交待复核记录' }, 400)
  if (record.processing_stage !== 'qc_review') return c.json({ error: '仅品控阶段可转交' }, 400)
  if (session.role !== 'qc_supervisor') return c.json({ error: '只有品控主管可转交经理' }, 403)
  if (record.assigned_to && record.assigned_to !== session.userId) {
    return c.json({ error: '非当前品控处理人' }, 403)
  }
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突', currentVersion: record.version }, 409)
  }

  const evErr = validateRequiredEvidence(db, id)
  if (evErr) return c.json({ error: `转交前校验未通过：${evErr}` }, 400)

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const deadline = calcSlaDeadline(now, 8)

  db.prepare(`
    UPDATE sample_records SET processing_stage = 'manager_approval', version = version + 1,
      assigned_role = 'production_manager', assigned_to = NULL, updated_at = ?,
      sla_deadline = ?, is_overdue = 0
    WHERE id = ?
  `).run(now, deadline, id)

  insertProcessLog(db, id, 'forward_manager', 'pending_review', 'pending_review', 'qc_review', 'manager_approval',
    session.userId, session.role, body.remark || '品控转交生产经理审批', record.version + 1)

  return c.json({ ok: true, processingStage: 'manager_approval' })
})

records.post('/:id/return', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as {
    version?: number; remark?: string
    attachReasons?: { reason_code: string; reason_text: string; severity?: string }[]
  }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'pending_review') return c.json({ error: `当前状态 ${record.status} 不可退回` }, 400)

  const isQcReturn = session.role === 'qc_supervisor' && record.processing_stage === 'qc_review'
  const isMgrReturn = session.role === 'production_manager' &&
    (record.processing_stage === 'manager_approval' || record.processing_stage === 'qc_review')

  if (!isQcReturn && !isMgrReturn) {
    return c.json({ error: '仅品控主管或生产经理可退回' }, 403)
  }

  if (record.assigned_to && record.assigned_role === session.role && record.assigned_to !== session.userId) {
    return c.json({ error: '非当前处理人' }, 403)
  }

  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突', currentVersion: record.version }, 409)
  }

  if (body.attachReasons?.length) {
    const insertReason = db.prepare(`
      INSERT INTO anomaly_reasons (id, record_id, reason_code, reason_text, severity, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    for (const r of body.attachReasons) {
      insertReason.run(uuid(), id, r.reason_code, r.reason_text || '', r.severity || 'medium', session.userId)
    }
  }

  const creator = db.prepare('SELECT created_by FROM sample_records WHERE id = ?').get(id) as any
  const fromStage = record.processing_stage

  db.prepare(`
    UPDATE sample_records SET status = 'draft', processing_stage = 'clerk',
      version = version + 1, assigned_to = ?, assigned_role = 'production_clerk',
      updated_at = datetime("now"), returned_count = returned_count + 1,
      sla_deadline = datetime('now', '+24 hours'), is_overdue = 0
    WHERE id = ?
  `).run(creator.created_by, id)

  insertProcessLog(db, id, 'return', 'pending_review', 'draft', fromStage, 'clerk',
    session.userId, session.role, body.remark || '退回补正', record.version + 1)

  return c.json({ ok: true, status: 'draft', processingStage: 'clerk', returnedCount: (record.returned_count || 0) + 1 })
})

records.put('/:id/food-sample', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as any

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'draft') return c.json({ error: '只有草稿状态可编辑食品留样' }, 400)
  if (record.assigned_to !== session.userId) return c.json({ error: '只有当前处理人可编辑' }, 403)
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突', currentVersion: record.version }, 409)
  }

  db.prepare(`
    UPDATE food_samples SET sample_name = ?, sample_amount = ?, sample_time = ?,
      sample_method = ?, keeper = ?, storage_location = ?, updated_at = datetime("now")
    WHERE record_id = ?
  `).run(body.sampleName, body.sampleAmount, body.sampleTime, body.sampleMethod, body.keeper, body.storageLocation, id)

  if (record.current_step === 'food_sample') {
    db.prepare(`UPDATE sample_records SET current_step = 'temperature', version = version + 1, updated_at = datetime("now") WHERE id = ?`).run(id)
  }

  return c.json({ ok: true, currentStep: record.current_step === 'food_sample' ? 'temperature' : record.current_step })
})

records.put('/:id/temperature', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as any

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'draft') return c.json({ error: '只有草稿状态可编辑温度记录' }, 400)
  if (record.assigned_to !== session.userId) return c.json({ error: '只有当前处理人可编辑' }, 403)
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突', currentVersion: record.version }, 409)
  }

  const existing = db.prepare('SELECT id FROM temperature_records WHERE record_id = ?').get(id) as any
  if (existing) {
    db.prepare(`
      UPDATE temperature_records SET temp_value = ?, unit = ?, recorded_at = ?,
        recorder = ?, equipment = ?, is_normal = ?, updated_at = datetime("now")
      WHERE record_id = ?
    `).run(body.tempValue, body.unit, body.recordedAt, body.recorder, body.equipment, body.isNormal ? 1 : 0, id)
  } else {
    db.prepare(`
      INSERT INTO temperature_records (id, record_id, temp_value, unit, recorded_at, recorder, equipment, is_normal)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuid(), id, body.tempValue, body.unit, body.recordedAt, body.recorder, body.equipment, body.isNormal ? 1 : 0)
  }

  if (record.current_step === 'temperature') {
    db.prepare(`UPDATE sample_records SET current_step = 'anomaly', version = version + 1, updated_at = datetime("now") WHERE id = ?`).run(id)
  }

  return c.json({ ok: true, currentStep: record.current_step === 'temperature' ? 'anomaly' : record.current_step })
})

records.put('/:id/anomaly', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as any

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'draft') return c.json({ error: '只有草稿状态可编辑异常处置' }, 400)
  if (record.assigned_to !== session.userId) return c.json({ error: '只有当前处理人可编辑' }, 403)
  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突', currentVersion: record.version }, 409)
  }
  if (body.hasAnomaly && !body.disposalMethod) {
    return c.json({ error: '异常只允许补正或退回，必须填写处置方式' }, 400)
  }

  const existing = db.prepare('SELECT id FROM anomaly_disposals WHERE record_id = ?').get(id) as any
  if (existing) {
    db.prepare(`
      UPDATE anomaly_disposals SET has_anomaly = ?, anomaly_type = ?, anomaly_desc = ?,
        disposal_method = ?, disposal_result = ?, handler = ?, handled_at = ?, updated_at = datetime("now")
      WHERE record_id = ?
    `).run(body.hasAnomaly ? 1 : 0, body.anomalyType, body.anomalyDesc, body.disposalMethod,
         body.disposalResult, body.handler, body.handledAt, id)
  } else {
    db.prepare(`
      INSERT INTO anomaly_disposals (id, record_id, has_anomaly, anomaly_type, anomaly_desc, disposal_method, disposal_result, handler, handled_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuid(), id, body.hasAnomaly ? 1 : 0, body.anomalyType, body.anomalyDesc, body.disposalMethod,
           body.disposalResult, body.handler, body.handledAt)
  }

  db.prepare(`UPDATE sample_records SET version = version + 1, updated_at = datetime("now") WHERE id = ?`).run(id)
  return c.json({ ok: true })
})

records.post('/:id/anomaly-reason', roleMiddleware('qc_supervisor', 'production_manager'), async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { reason_code: string; reason_text: string; severity?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (record.status !== 'pending_review') return c.json({ error: '仅待复核时可登记异常原因' }, 400)
  if (!body.reason_code) return c.json({ error: '原因编码必填' }, 400)

  const rid = uuid()
  db.prepare(`
    INSERT INTO anomaly_reasons (id, record_id, reason_code, reason_text, severity, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(rid, id, body.reason_code, body.reason_text || '', body.severity || 'medium', session.userId)

  return c.json({ id: rid, ok: true }, 201)
})

records.post('/:id/attachment', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as {
    file_name: string; file_type: string; file_size?: number; file_url?: string
    evidence_type?: 'food_sample' | 'temperature' | 'anomaly' | 'signature' | 'audit' | 'other'
  }

  const record = db.prepare('SELECT id FROM sample_records WHERE id = ?').get(id) as any
  if (!record) return c.json({ error: '记录不存在' }, 404)
  if (!body.file_name || !body.file_type) return c.json({ error: '文件名与类型必填' }, 400)

  const aid = uuid()
  db.prepare(`
    INSERT INTO attachments (id, record_id, file_name, file_type, file_size, file_url, stored_path, evidence_type, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(aid, id, body.file_name, body.file_type, body.file_size || 0, body.file_url || '',
        '', body.evidence_type || 'other', session.userId)

  return c.json({ id: aid, ok: true }, 201)
})

records.delete('/:id/attachment/:aid', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const id = c.req.param('id')
  const aid = c.req.param('aid')

  const att = db.prepare('SELECT * FROM attachments WHERE id = ? AND record_id = ?').get(aid, id) as any
  if (!att) return c.json({ error: '附件不存在' }, 404)
  if (att.uploaded_by !== session.userId) return c.json({ error: '仅上传人可删除' }, 403)

  db.prepare('DELETE FROM attachments WHERE id = ?').run(aid)
  return c.json({ ok: true })
})

records.post('/batch-action', async (c) => {
  const session = c.get('session') as Session
  const db = getDb()
  const body = await c.req.json() as {
    ids: string[]
    action: 'submit' | 'return' | 'archive' | 'qc_approve' | 'forward_manager'
    remark?: string
  }

  const ALLOWED_ACTIONS: readonly string[] = [
    'submit', 'return', 'archive', 'qc_approve', 'forward_manager'
  ] as const

  if (!body.ids?.length) return c.json({ error: '缺少记录ID' }, 400)
  if (!body.action) return c.json({ error: '缺少操作类型' }, 400)
  if (!ALLOWED_ACTIONS.includes(body.action)) {
    return c.json({ error: `非法操作类型 ${body.action}，允许值: ${ALLOWED_ACTIONS.join(',')}` }, 400)
  }

  const auditId = uuid()
  const results: { id: string; success: boolean; error?: string }[] = []

  const applyBatch = db.transaction((ids: string[]) => {
    const details: { id: string; recordId: string; result: 'success' | 'failed'; err?: string }[] = []
    const act = body.action
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ')

    for (const id of ids) {
      const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
      if (!record) {
        results.push({ id, success: false, error: '记录不存在' })
        details.push({ id: uuid(), recordId: id, result: 'failed', err: '记录不存在' })
        continue
      }

      let actOK = false
      let actErr = ''

      if (act === 'submit') {
        if (record.status !== 'draft') actErr = `状态 ${record.status} 不可提交`
        else if (session.role !== 'production_clerk') actErr = '只有排产文员可提交'
        else if (record.assigned_to !== session.userId) actErr = '非当前处理人'
        else {
          const ev = validateRequiredEvidence(db, id)
          if (ev) actErr = ev
          else {
            const deadline = calcSlaDeadline(now, 12)
            db.prepare(`
              UPDATE sample_records SET status='pending_review', processing_stage='qc_review',
                version=version+1, assigned_to=NULL, assigned_role='qc_supervisor',
                updated_at=?, sla_deadline=?, is_overdue=0 WHERE id=?
            `).run(now, deadline, id)
            insertProcessLog(db, id, 'submit', 'draft', 'pending_review', 'clerk', 'qc_review',
              session.userId, session.role, body.remark || '批量提交复核', record.version + 1)
            actOK = true
          }
        }
      } else if (act === 'qc_approve') {
        if (record.status !== 'pending_review') actErr = `状态 ${record.status} 不可品控审核`
        else if (record.processing_stage !== 'qc_review') actErr = `阶段 ${record.processing_stage} 不可品控审核`
        else if (session.role !== 'qc_supervisor') actErr = '只有品控主管可品控审核'
        else if (record.assigned_to && record.assigned_to !== session.userId) actErr = '非当前品控处理人'
        else {
          const ev = validateRequiredEvidence(db, id)
          if (ev) actErr = `复核校验失败：${ev}`
          else {
            const anomaly = db.prepare('SELECT has_anomaly, disposal_method FROM anomaly_disposals WHERE record_id = ?').get(id) as any
            if (anomaly?.has_anomaly && anomaly.disposal_method === 'return') {
              actErr = '异常处置方式为退回，不可审核通过'
            } else {
              const deadline = calcSlaDeadline(now, 8)
              db.prepare(`
                UPDATE sample_records SET processing_stage='manager_approval', version=version+1,
                  assigned_role='production_manager', assigned_to=NULL, updated_at=?,
                  sla_deadline=?, is_overdue=0 WHERE id=?
              `).run(now, deadline, id)
              insertProcessLog(db, id, 'qc_approve', 'pending_review', 'pending_review', 'qc_review', 'manager_approval',
                session.userId, session.role, body.remark || '批量品控审核通过', record.version + 1)
              actOK = true
            }
          }
        }
      } else if (act === 'forward_manager') {
        if (record.status !== 'pending_review') actErr = `状态 ${record.status} 不可转交`
        else if (record.processing_stage !== 'qc_review') actErr = `非品控阶段`
        else if (session.role !== 'qc_supervisor') actErr = '只有品控主管可转交'
        else if (record.assigned_to && record.assigned_to !== session.userId) actErr = '非当前品控处理人'
        else {
          const ev = validateRequiredEvidence(db, id)
          if (ev) actErr = `转交校验失败：${ev}`
          else {
            const deadline = calcSlaDeadline(now, 8)
            db.prepare(`
              UPDATE sample_records SET processing_stage='manager_approval', version=version+1,
                assigned_role='production_manager', assigned_to=NULL, updated_at=?,
                sla_deadline=?, is_overdue=0 WHERE id=?
            `).run(now, deadline, id)
            insertProcessLog(db, id, 'forward_manager', 'pending_review', 'pending_review', 'qc_review', 'manager_approval',
              session.userId, session.role, body.remark || '批量转交经理', record.version + 1)
            actOK = true
          }
        }
      } else if (act === 'return') {
        if (record.status !== 'pending_review') actErr = `状态 ${record.status} 不可退回`
        else {
          const isQc = session.role === 'qc_supervisor' && record.processing_stage === 'qc_review'
          const isMgr = session.role === 'production_manager' &&
            (record.processing_stage === 'manager_approval' || record.processing_stage === 'qc_review')
          if (!isQc && !isMgr) actErr = '无权退回'
          else {
            const creator = db.prepare('SELECT created_by FROM sample_records WHERE id=?').get(id) as any
            db.prepare(`
              UPDATE sample_records SET status='draft', processing_stage='clerk', version=version+1,
                assigned_to=?, assigned_role='production_clerk', updated_at=?,
                returned_count=returned_count+1, sla_deadline=datetime('now','+24 hours'), is_overdue=0 WHERE id=?
            `).run(creator.created_by, now, id)
            insertProcessLog(db, id, 'return', 'pending_review', 'draft', record.processing_stage, 'clerk',
              session.userId, session.role, body.remark || '批量退回补正', record.version + 1)
            actOK = true
          }
        }
      } else if (act === 'archive') {
        if (record.status !== 'pending_review') actErr = `状态 ${record.status} 不可归档`
        else if (record.processing_stage !== 'manager_approval') actErr = '需品控转交后再归档'
        else if (session.role !== 'production_manager') actErr = '只有生产经理可归档'
        else {
          const ev = validateRequiredEvidence(db, id)
          if (ev) actErr = `归档校验失败：${ev}`
          else {
            const anomaly = db.prepare('SELECT has_anomaly, disposal_method FROM anomaly_disposals WHERE record_id = ?').get(id) as any
            if (anomaly?.has_anomaly && anomaly.disposal_method === 'return') {
              actErr = '异常处置方式为退回，须退回补正后再归档'
            } else {
              db.prepare(`
                UPDATE sample_records SET status='archived', processing_stage='completed', version=version+1,
                  assigned_to=NULL, assigned_role=NULL, updated_at=?, sla_deadline=NULL, is_overdue=0 WHERE id=?
              `).run(now, id)
              insertProcessLog(db, id, 'archive', 'pending_review', 'archived', 'manager_approval', 'completed',
                session.userId, session.role, body.remark || '批量归档', record.version + 1)
              actOK = true
            }
          }
        }
      }

      if (actOK) {
        results.push({ id, success: true })
        details.push({ id: uuid(), recordId: id, result: 'success' })
      } else {
        results.push({ id, success: false, error: actErr })
        details.push({ id: uuid(), recordId: id, result: 'failed', err: actErr })
      }
    }

    const successCount = results.filter(r => r.success).length
    const failCount = results.length - successCount

    db.prepare(`
      INSERT INTO batch_audit_records
        (id, operation_type, total_count, success_count, fail_count, operator_id, operator_role, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(auditId, act, ids.length, successCount, failCount,
           session.userId, session.role, body.remark || '')

    const insAuditDtl = db.prepare(`
      INSERT INTO batch_audit_details (id, audit_id, record_id, action_result, error_message)
      VALUES (?, ?, ?, ?, ?)
    `)
    for (const d of details) {
      insAuditDtl.run(d.id, auditId, d.recordId, d.result, d.err || null)
    }

    return { successCount, failCount }
  })

  const { successCount, failCount } = applyBatch(body.ids)

  return c.json({
    results,
    successCount,
    failCount,
    total: body.ids.length,
    batchAuditId: auditId,
  })
})

export default records

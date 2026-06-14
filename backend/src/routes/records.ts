import { Hono } from 'hono'
import { getDb } from '../db.js'
import { v4 as uuid } from 'uuid'
import { authMiddleware, roleMiddleware } from '../middleware/auth.js'
import type { SessionData, RecordStatus, Role, RecordStep } from '../types.js'

const records = new Hono()

records.use('/*', authMiddleware())

records.get('/', (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const { status, batch_no, role: roleFilter, page = '1', pageSize = '20' } = c.req.query()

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

  if (status) {
    sql += ' AND r.status = ?'
    params.push(status)
  }
  if (batch_no) {
    sql += ' AND r.batch_no LIKE ?'
    params.push(`%${batch_no}%`)
  }
  if (roleFilter === 'mine') {
    sql += ' AND (r.assigned_to = ? OR r.created_by = ?)'
    params.push(session.userId, session.userId)
  }

  const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM (${sql})`).get(...params) as any
  const total = countRow.cnt

  const offset = (parseInt(page) - 1) * parseInt(pageSize)
  sql += ' ORDER BY r.updated_at DESC LIMIT ? OFFSET ?'
  params.push(parseInt(pageSize), offset)

  const rows = db.prepare(sql).all(...params) as any[]

  const items = rows.map(r => ({
    id: r.id,
    batchNo: r.batch_no,
    source: r.source,
    status: r.status,
    version: r.version,
    currentStep: r.current_step,
    assignedTo: r.assigned_to,
    assignedRole: r.assigned_role,
    createdBy: r.created_by,
    creatorName: r.creator_name,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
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
    hasAnomaly: r.has_anomaly ? true : false,
  }))

  return c.json({ items, total, page: parseInt(page), pageSize: parseInt(pageSize) })
})

records.get('/:id', (c) => {
  const db = getDb()
  const id = c.req.param('id')

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) {
    return c.json({ error: '记录不存在' }, 404)
  }

  const foodSample = db.prepare('SELECT * FROM food_samples WHERE record_id = ?').get(id) as any
  const temperature = db.prepare('SELECT * FROM temperature_records WHERE record_id = ?').get(id) as any
  const anomaly = db.prepare('SELECT * FROM anomaly_disposals WHERE record_id = ?').get(id) as any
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
    assignedTo: record.assigned_to,
    assignedRole: record.assigned_role,
    createdBy: record.created_by,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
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

records.post('/', roleMiddleware('production_clerk'), async (c) => {
  const session = c.get('session') as SessionData
  const body = await c.req.json() as { batch_no?: string; source?: string }
  const db = getDb()

  const batchNo = body.batch_no || `LS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`
  const source = body.source || 'manual'
  const id = uuid()

  db.prepare(`
    INSERT INTO sample_records (id, batch_no, source, status, version, current_step, assigned_to, assigned_role, created_by)
    VALUES (?, ?, ?, 'draft', 1, 'food_sample', ?, 'production_clerk', ?)
  `).run(id, batchNo, source, session.userId, session.userId)

  db.prepare(`
    INSERT INTO food_samples (id, record_id) VALUES (?, ?)
  `).run(uuid(), id)

  db.prepare(`
    INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
    VALUES (?, ?, 'create', NULL, 'draft', ?, 'production_clerk', '创建留样记录')
  `).run(uuid(), id, session.userId)

  return c.json({ id, batchNo, status: 'draft' }, 201)
})

records.put('/:id', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { version?: number; batch_no?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) {
    return c.json({ error: '记录不存在' }, 404)
  }

  if (record.status !== 'draft') {
    return c.json({ error: '只有草稿状态可编辑' }, 400)
  }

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

records.post('/:id/submit', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { version?: number; remark?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) {
    return c.json({ error: '记录不存在' }, 404)
  }

  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突，请刷新后重试', currentVersion: record.version }, 409)
  }

  if (record.status === 'draft') {
    if (session.role !== 'production_clerk') {
      return c.json({ error: '只有排产文员可提交草稿' }, 403)
    }
    if (record.assigned_to !== session.userId) {
      return c.json({ error: '只有当前处理人可提交' }, 403)
    }

    const evidenceError = validateRequiredEvidence(db, id)
    if (evidenceError) {
      return c.json({ error: evidenceError }, 400)
    }

    db.prepare(`
      UPDATE sample_records SET status = 'pending_review', version = version + 1,
        assigned_to = NULL, assigned_role = 'qc_supervisor', updated_at = datetime("now")
      WHERE id = ?
    `).run(id)

    db.prepare(`
      INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
      VALUES (?, ?, 'submit', 'draft', 'pending_review', ?, 'production_clerk', ?)
    `).run(uuid(), id, session.userId, body.remark || '提交复核')

    return c.json({ ok: true, status: 'pending_review' })
  }

  if (record.status === 'pending_review') {
    if (session.role !== 'production_manager') {
      return c.json({ error: '只有生产经理可归档' }, 403)
    }

    const evidenceError = validateRequiredEvidence(db, id)
    if (evidenceError) {
      return c.json({ error: evidenceError }, 400)
    }

    db.prepare(`
      UPDATE sample_records SET status = 'archived', version = version + 1,
        assigned_to = NULL, assigned_role = NULL, updated_at = datetime("now")
      WHERE id = ?
    `).run(id)

    db.prepare(`
      INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
      VALUES (?, ?, 'archive', 'pending_review', 'archived', ?, 'production_manager', ?)
    `).run(uuid(), id, session.userId, body.remark || '归档')

    return c.json({ ok: true, status: 'archived' })
  }

  return c.json({ error: `当前状态 ${record.status} 不可提交` }, 400)
})

records.post('/:id/return', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as { version?: number; remark?: string }

  const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
  if (!record) {
    return c.json({ error: '记录不存在' }, 404)
  }

  if (body.version !== undefined && body.version !== record.version) {
    return c.json({ error: '版本冲突，请刷新后重试', currentVersion: record.version }, 409)
  }

  if (record.status === 'pending_review') {
    if (session.role !== 'qc_supervisor' && session.role !== 'production_manager') {
      return c.json({ error: '只有品控主管或生产经理可退回' }, 403)
    }

    const creator = db.prepare('SELECT created_by FROM sample_records WHERE id = ?').get(id) as any

    db.prepare(`
      UPDATE sample_records SET status = 'draft', version = version + 1,
        assigned_to = ?, assigned_role = 'production_clerk', updated_at = datetime("now")
      WHERE id = ?
    `).run(creator.created_by, id)

    db.prepare(`
      INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
      VALUES (?, ?, 'return', 'pending_review', 'draft', ?, ?, ?)
    `).run(uuid(), id, session.userId, session.role, body.remark || '退回补正')

    return c.json({ ok: true, status: 'draft' })
  }

  return c.json({ error: `当前状态 ${record.status} 不可退回` }, 400)
})

records.put('/:id/food-sample', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as {
    version?: number
    sampleName: string; sampleAmount: string; sampleTime: string
    sampleMethod: string; keeper: string; storageLocation: string
  }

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
  const session = c.get('session') as SessionData
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as {
    version?: number
    tempValue: number; unit: string; recordedAt: string
    recorder: string; equipment: string; isNormal: boolean
  }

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
  const session = c.get('session') as SessionData
  const db = getDb()
  const id = c.req.param('id')
  const body = await c.req.json() as {
    version?: number
    hasAnomaly: boolean; anomalyType: string; anomalyDesc: string
    disposalMethod: string; disposalResult: string; handler: string; handledAt: string
  }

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
    `).run(body.hasAnomaly ? 1 : 0, body.anomalyType, body.anomalyDesc, body.disposalMethod, body.disposalResult, body.handler, body.handledAt, id)
  } else {
    db.prepare(`
      INSERT INTO anomaly_disposals (id, record_id, has_anomaly, anomaly_type, anomaly_desc, disposal_method, disposal_result, handler, handled_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuid(), id, body.hasAnomaly ? 1 : 0, body.anomalyType, body.anomalyDesc, body.disposalMethod, body.disposalResult, body.handler, body.handledAt)
  }

  db.prepare(`UPDATE sample_records SET version = version + 1, updated_at = datetime("now") WHERE id = ?`).run(id)

  return c.json({ ok: true })
})

records.post('/batch-action', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const body = await c.req.json() as { ids: string[]; action: 'submit' | 'return' | 'archive'; remark?: string }

  if (!body.ids || !body.ids.length || !body.action) {
    return c.json({ error: '缺少必要参数' }, 400)
  }

  const results: { id: string; success: boolean; error?: string }[] = []
  const txn = db.transaction((ids: string[]) => {
    for (const id of ids) {
      try {
        const record = db.prepare('SELECT * FROM sample_records WHERE id = ?').get(id) as any
        if (!record) {
          results.push({ id, success: false, error: '记录不存在' })
          continue
        }

        if (body.action === 'submit') {
          if (record.status !== 'draft') {
            results.push({ id, success: false, error: `状态 ${record.status} 不可提交` })
            continue
          }
          if (session.role !== 'production_clerk') {
            results.push({ id, success: false, error: '只有排产文员可提交' })
            continue
          }
          if (record.assigned_to !== session.userId) {
            results.push({ id, success: false, error: '非当前处理人' })
            continue
          }
          const evErr = validateRequiredEvidence(db, id)
          if (evErr) {
            results.push({ id, success: false, error: evErr })
            continue
          }

          const creator = db.prepare('SELECT created_by FROM sample_records WHERE id = ?').get(id) as any
          db.prepare(`
            UPDATE sample_records SET status = 'pending_review', version = version + 1,
              assigned_to = NULL, assigned_role = 'qc_supervisor', updated_at = datetime("now")
            WHERE id = ?
          `).run(id)
          db.prepare(`
            INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
            VALUES (?, ?, 'submit', 'draft', 'pending_review', ?, 'production_clerk', ?)
          `).run(uuid(), id, session.userId, body.remark || '批量提交复核')
          results.push({ id, success: true })
        } else if (body.action === 'return') {
          if (record.status !== 'pending_review') {
            results.push({ id, success: false, error: `状态 ${record.status} 不可退回` })
            continue
          }
          if (session.role !== 'qc_supervisor' && session.role !== 'production_manager') {
            results.push({ id, success: false, error: '无权退回' })
            continue
          }
          const creator = db.prepare('SELECT created_by FROM sample_records WHERE id = ?').get(id) as any
          db.prepare(`
            UPDATE sample_records SET status = 'draft', version = version + 1,
              assigned_to = ?, assigned_role = 'production_clerk', updated_at = datetime("now")
            WHERE id = ?
          `).run(creator.created_by, id)
          db.prepare(`
            INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
            VALUES (?, ?, 'return', 'pending_review', 'draft', ?, ?, ?)
          `).run(uuid(), id, session.userId, session.role, body.remark || '批量退回补正')
          results.push({ id, success: true })
        } else if (body.action === 'archive') {
          if (record.status !== 'pending_review') {
            results.push({ id, success: false, error: `状态 ${record.status} 不可归档` })
            continue
          }
          if (session.role !== 'production_manager') {
            results.push({ id, success: false, error: '只有生产经理可归档' })
            continue
          }
          const evErr = validateRequiredEvidence(db, id)
          if (evErr) {
            results.push({ id, success: false, error: evErr })
            continue
          }
          db.prepare(`
            UPDATE sample_records SET status = 'archived', version = version + 1,
              assigned_to = NULL, assigned_role = NULL, updated_at = datetime("now")
            WHERE id = ?
          `).run(id)
          db.prepare(`
            INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
            VALUES (?, ?, 'archive', 'pending_review', 'archived', ?, 'production_manager', ?)
          `).run(uuid(), id, session.userId, body.remark || '批量归档')
          results.push({ id, success: true })
        }
      } catch (e: any) {
        results.push({ id, success: false, error: e.message })
      }
    }
  })

  txn(body.ids)

  const successCount = results.filter(r => r.success).length
  const failCount = results.filter(r => !r.success).length

  return c.json({ results, successCount, failCount, total: body.ids.length })
})

export default records

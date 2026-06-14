import { Hono } from 'hono'
import { getDb } from '../db.js'
import { v4 as uuid } from 'uuid'
import { authMiddleware } from '../middleware/auth.js'
import type { SessionData } from '../types.js'

const batch = new Hono()

batch.use('/*', authMiddleware())

batch.post('/import', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const body = await c.req.json() as {
    source: string
    records: Array<{
      batch_no: string
      sample_name: string
      sample_amount: string
      sample_time: string
      sample_method: string
      keeper: string
      storage_location: string
      temp_value?: number
      temp_unit?: string
      recorded_at?: string
      recorder?: string
      equipment?: string
      is_normal?: boolean
      has_anomaly?: boolean
      anomaly_type?: string
      anomaly_desc?: string
      disposal_method?: string
      disposal_result?: string
      handler?: string
      handled_at?: string
    }>
  }

  if (!body.records || !body.records.length) {
    return c.json({ error: '无导入数据' }, 400)
  }

  const batchNo = `IMP-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}${String(new Date().getDate()).padStart(2, '0')}-${String(Date.now()).slice(-6)}`
  const batchId = uuid()

  const details: { rowIndex: number; success: boolean; error?: string; recordId?: string }[] = []

  const txn = db.transaction(() => {
    db.prepare(`
      INSERT INTO batch_imports (id, batch_no, source, total_count, success_count, fail_count, imported_by)
      VALUES (?, ?, ?, ?, 0, 0, ?)
    `).run(batchId, batchNo, body.source || 'offline_ledger', body.records.length, session.userId)

    for (let i = 0; i < body.records.length; i++) {
      const r = body.records[i]
      const detailId = uuid()

      try {
        if (!r.batch_no || !r.sample_name) {
          db.prepare(`
            INSERT INTO batch_import_details (id, batch_id, row_index, raw_data, status, error_message)
            VALUES (?, ?, ?, ?, 'failed', ?)
          `).run(detailId, batchId, i, JSON.stringify(r), '批次号和品名必填')
          details.push({ id: detailId, rowIndex: i, success: false, error: '批次号和品名必填' })
          continue
        }

        const existingByBatch = db.prepare('SELECT id FROM sample_records WHERE batch_no = ?').get(r.batch_no) as any
        if (existingByBatch) {
          db.prepare(`
            INSERT INTO batch_import_details (id, batch_id, row_index, raw_data, status, error_message)
            VALUES (?, ?, ?, ?, 'failed', ?)
          `).run(detailId, batchId, i, JSON.stringify(r), `批次号 ${r.batch_no} 已存在，不可覆盖`)
          details.push({ id: detailId, rowIndex: i, success: false, error: `批次号 ${r.batch_no} 已存在，不可覆盖` })
          continue
        }

        const recordId = uuid()
        db.prepare(`
          INSERT INTO sample_records (id, batch_no, source, status, version, current_step, assigned_to, assigned_role, created_by)
          VALUES (?, ?, 'import', 'draft', 1, 'food_sample', ?, 'production_clerk', ?)
        `).run(recordId, r.batch_no, session.userId, session.userId)

        db.prepare(`
          INSERT INTO food_samples (id, record_id, sample_name, sample_amount, sample_time, sample_method, keeper, storage_location)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuid(), recordId, r.sample_name, r.sample_amount || '', r.sample_time || '', r.sample_method || '', r.keeper || '', r.storage_location || '')

        if (r.temp_value !== undefined && r.temp_value !== null) {
          db.prepare(`
            INSERT INTO temperature_records (id, record_id, temp_value, unit, recorded_at, recorder, equipment, is_normal)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(uuid(), recordId, r.temp_value, r.temp_unit || '°C', r.recorded_at || '', r.recorder || '', r.equipment || '', r.is_normal !== false ? 1 : 0)
        }

        if (r.has_anomaly) {
          db.prepare(`
            INSERT INTO anomaly_disposals (id, record_id, has_anomaly, anomaly_type, anomaly_desc, disposal_method, disposal_result, handler, handled_at)
            VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)
          `).run(uuid(), recordId, r.anomaly_type || '', r.anomaly_desc || '', r.disposal_method || '', r.disposal_result || '', r.handler || '', r.handled_at || '')
        } else {
          db.prepare(`
            INSERT INTO anomaly_disposals (id, record_id, has_anomaly) VALUES (?, ?, 0)
          `).run(uuid(), recordId)
        }

        db.prepare(`
          INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
          VALUES (?, ?, 'import_create', NULL, 'draft', ?, 'production_clerk', '批量导入创建')
        `).run(uuid(), recordId, session.userId)

        db.prepare(`
          INSERT INTO batch_import_details (id, batch_id, row_index, raw_data, status, record_id)
          VALUES (?, ?, ?, ?, 'success', ?)
        `).run(detailId, batchId, i, JSON.stringify(r), recordId)

        details.push({ id: detailId, rowIndex: i, success: true, recordId })
      } catch (e: any) {
        db.prepare(`
          INSERT INTO batch_import_details (id, batch_id, row_index, raw_data, status, error_message)
          VALUES (?, ?, ?, ?, 'failed', ?)
        `).run(detailId, batchId, i, JSON.stringify(r), e.message)
        details.push({ id: detailId, rowIndex: i, success: false, error: e.message })
      }
    }

    const successCount = details.filter(d => d.success).length
    const failCount = details.filter(d => !d.success).length
    db.prepare(`
      UPDATE batch_imports SET success_count = ?, fail_count = ? WHERE id = ?
    `).run(successCount, failCount, batchId)
  })

  txn()

  const batchInfo = db.prepare('SELECT * FROM batch_imports WHERE id = ?').get(batchId) as any

  return c.json({
    batchId,
    batchNo,
    source: body.source || 'offline_ledger',
    totalCount: body.records.length,
    successCount: details.filter(d => d.success).length,
    failCount: details.filter(d => !d.success).length,
    details,
    importedAt: batchInfo.imported_at,
  }, 201)
})

batch.get('/history', (c) => {
  const db = getDb()
  const rows = db.prepare(`
    SELECT bi.*, u.display_name as importer_name
    FROM batch_imports bi LEFT JOIN users u ON bi.imported_by = u.id
    ORDER BY bi.imported_at DESC
  `).all() as any[]

  return c.json(rows.map(r => ({
    id: r.id,
    batchNo: r.batch_no,
    source: r.source,
    totalCount: r.total_count,
    successCount: r.success_count,
    failCount: r.fail_count,
    importedBy: r.imported_by,
    importerName: r.importer_name,
    importedAt: r.imported_at,
  })))
})

batch.get('/:batchId', (c) => {
  const db = getDb()
  const batchId = c.req.param('batchId')

  const batchInfo = db.prepare('SELECT * FROM batch_imports WHERE id = ?').get(batchId) as any
  if (!batchInfo) {
    return c.json({ error: '批次不存在' }, 404)
  }

  const details = db.prepare(`
    SELECT * FROM batch_import_details WHERE batch_id = ? ORDER BY row_index ASC
  `).all(batchId) as any[]

  return c.json({
    id: batchInfo.id,
    batchNo: batchInfo.batch_no,
    source: batchInfo.source,
    totalCount: batchInfo.total_count,
    successCount: batchInfo.success_count,
    failCount: batchInfo.fail_count,
    importedAt: batchInfo.imported_at,
    details: details.map(d => ({
      id: d.id,
      rowIndex: d.row_index,
      rawData: JSON.parse(d.raw_data),
      status: d.status,
      errorMessage: d.error_message,
      recordId: d.record_id,
    })),
  })
})

batch.post('/retry', async (c) => {
  const session = c.get('session') as SessionData
  const db = getDb()
  const body = await c.req.json() as { batchId: string; detailIds: string[] }

  if (!body.batchId || !body.detailIds?.length) {
    return c.json({ error: '缺少批次ID或明细ID' }, 400)
  }

  const results: { id: string; success: boolean; error?: string; recordId?: string }[] = []

  const txn = db.transaction(() => {
    for (const detailId of body.detailIds) {
      const detail = db.prepare('SELECT * FROM batch_import_details WHERE id = ? AND batch_id = ?').get(detailId, body.batchId) as any
      if (!detail || detail.status !== 'failed') {
        results.push({ id: detailId, success: false, error: '明细不存在或非失败状态' })
        continue
      }

      const raw = JSON.parse(detail.raw_data)
      try {
        const existingByBatch = db.prepare('SELECT id FROM sample_records WHERE batch_no = ?').get(raw.batch_no) as any
        if (existingByBatch) {
          results.push({ id: detailId, success: false, error: `批次号 ${raw.batch_no} 已存在` })
          continue
        }

        const recordId = uuid()
        db.prepare(`
          INSERT INTO sample_records (id, batch_no, source, status, version, current_step, assigned_to, assigned_role, created_by)
          VALUES (?, ?, 'import', 'draft', 1, 'food_sample', ?, 'production_clerk', ?)
        `).run(recordId, raw.batch_no, session.userId, session.userId)

        db.prepare(`
          INSERT INTO food_samples (id, record_id, sample_name, sample_amount, sample_time, sample_method, keeper, storage_location)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuid(), recordId, raw.sample_name || '', raw.sample_amount || '', raw.sample_time || '', raw.sample_method || '', raw.keeper || '', raw.storage_location || '')

        if (raw.temp_value !== undefined && raw.temp_value !== null) {
          db.prepare(`
            INSERT INTO temperature_records (id, record_id, temp_value, unit, recorded_at, recorder, equipment, is_normal)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(uuid(), recordId, raw.temp_value, raw.temp_unit || '°C', raw.recorded_at || '', raw.recorder || '', raw.equipment || '', raw.is_normal !== false ? 1 : 0)
        }

        db.prepare(`
          INSERT INTO anomaly_disposals (id, record_id, has_anomaly) VALUES (?, ?, ?)
        `).run(uuid(), recordId, raw.has_anomaly ? 1 : 0)

        db.prepare(`
          INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
          VALUES (?, ?, 'import_retry', NULL, 'draft', ?, 'production_clerk', '批量导入重试')
        `).run(uuid(), recordId, session.userId)

        db.prepare(`
          UPDATE batch_import_details SET status = 'success', record_id = ?, error_message = NULL WHERE id = ?
        `).run(recordId, detailId)

        results.push({ id: detailId, success: true, recordId })
      } catch (e: any) {
        db.prepare(`
          UPDATE batch_import_details SET error_message = ? WHERE id = ?
        `).run(e.message, detailId)
        results.push({ id: detailId, success: false, error: e.message })
      }
    }

    const newSuccess = results.filter(r => r.success).length
    db.prepare(`
      UPDATE batch_imports SET success_count = success_count + ?, fail_count = fail_count - ? WHERE id = ?
    `).run(newSuccess, newSuccess, body.batchId)
  })

  txn()

  return c.json({ results, successCount: results.filter(r => r.success).length, failCount: results.filter(r => !r.success).length })
})

export default batch

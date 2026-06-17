import { db } from '../db/index.js'
import type { Batch, ImportRow, ImportRowStatus, CreateBatchData, CreateImportRowData, UpdateImportRowData } from '../types/index.js'
import { v4 as uuid } from 'uuid'

function mapBatch(row: any): Batch {
  return {
    id: row.id,
    batchNo: row.batch_no,
    source: row.source,
    totalRows: row.total_rows,
    successCount: row.success_count,
    failCount: row.fail_count,
    duplicateCount: row.duplicate_count,
    diffCount: row.diff_count,
    importedAt: row.imported_at,
  }
}

function mapImportRow(row: any): ImportRow {
  return {
    id: row.id,
    batchId: row.batch_id,
    complaintNo: row.complaint_no,
    complaintId: row.complaint_id ?? null,
    rawData: row.raw_data,
    status: row.status,
    errorMessage: row.error_message,
    diffDetail: row.diff_detail,
    isDuplicate: !!row.is_duplicate,
    customerName: row.customer_name ?? null,
    rawBatch: row.raw_batch ?? null,
    interceptTime: row.intercept_time ?? null,
    reason: row.reason ?? null,
  }
}

export function findAllBatches(): Batch[] {
  const rows = db.prepare('SELECT * FROM import_batches ORDER BY imported_at DESC').all() as any[]
  return rows.map(mapBatch)
}

export function findBatchById(id: string): Batch | undefined {
  const row = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(id) as any
  if (!row) return undefined
  return mapBatch(row)
}

export function createBatch(data: CreateBatchData): Batch {
  const id = uuid()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
    INSERT INTO import_batches (id, batch_no, source, total_rows, success_count, fail_count, duplicate_count, diff_count, imported_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.batchNo, data.source, data.totalRows, data.successCount, data.failCount, data.duplicateCount, data.diffCount, now)

  return findBatchById(id)!
}

export function findImportRows(batchId: string): ImportRow[] {
  const rows = db.prepare('SELECT * FROM import_rows WHERE batch_id = ? ORDER BY id ASC').all(batchId) as any[]
  return rows.map(mapImportRow)
}

export function createImportRow(data: CreateImportRowData): ImportRow {
  const id = uuid()

  db.prepare(`
    INSERT INTO import_rows (id, batch_id, complaint_no, complaint_id, raw_data, status, error_message, diff_detail, is_duplicate, customer_name, raw_batch, intercept_time, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.batchId,
    data.complaintNo,
    data.complaintId ?? null,
    data.rawData,
    data.status,
    data.errorMessage ?? null,
    data.diffDetail ?? null,
    data.isDuplicate ? 1 : 0,
    data.customerName ?? null,
    data.rawBatch ?? null,
    data.interceptTime ?? null,
    data.reason ?? null,
  )

  const row = db.prepare('SELECT * FROM import_rows WHERE id = ?').get(id) as any
  return mapImportRow(row)
}

export function updateImportRow(id: string, data: UpdateImportRowData): ImportRow | null {
  const sets: string[] = []
  const params: any[] = []

  if (data.status !== undefined) {
    sets.push('status = ?')
    params.push(data.status)
  }
  if (data.errorMessage !== undefined) {
    sets.push('error_message = ?')
    params.push(data.errorMessage)
  }
  if (data.diffDetail !== undefined) {
    sets.push('diff_detail = ?')
    params.push(data.diffDetail)
  }
  if (data.isDuplicate !== undefined) {
    sets.push('is_duplicate = ?')
    params.push(data.isDuplicate ? 1 : 0)
  }

  if (sets.length === 0) return null

  params.push(id)
  db.prepare(`UPDATE import_rows SET ${sets.join(', ')} WHERE id = ?`).run(...params)

  const row = db.prepare('SELECT * FROM import_rows WHERE id = ?').get(id) as any
  if (!row) return null
  return mapImportRow(row)
}

export function findDuplicates(): ImportRow[] {
  const rows = db.prepare("SELECT * FROM import_rows WHERE is_duplicate = 1 OR status = 'duplicate'").all() as any[]
  return rows.map(mapImportRow)
}

export function findDiffRows(batchId: string): ImportRow[] {
  const rows = db.prepare("SELECT * FROM import_rows WHERE batch_id = ? AND status = 'diff'").all(batchId) as any[]
  return rows.map(mapImportRow)
}

export function findRowsByStatus(batchId: string, status: ImportRowStatus): ImportRow[] {
  const rows = db.prepare('SELECT * FROM import_rows WHERE batch_id = ? AND status = ? ORDER BY id ASC').all(batchId, status) as any[]
  return rows.map(mapImportRow)
}

export function updateRowAsDuplicate(id: string, reason: string): ImportRow | null {
  db.prepare(`
    UPDATE import_rows
    SET status = 'duplicate',
        is_duplicate = 1,
        intercept_time = datetime('now'),
        reason = ?
    WHERE id = ?
  `).run(reason, id)

  const row = db.prepare('SELECT * FROM import_rows WHERE id = ?').get(id) as any
  if (!row) return null
  return mapImportRow(row)
}

export function markRowImported(id: string, complaintId: string): ImportRow | null {
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)
  const result = db.prepare(
    "UPDATE import_rows SET status = 'imported', complaint_id = ?, intercept_time = ?, diff_detail = NULL WHERE id = ? AND status = 'success'"
  ).run(complaintId, now, id)
  if (result.changes === 0) return null
  const row = db.prepare('SELECT * FROM import_rows WHERE id = ?').get(id) as any
  if (!row) return null
  return mapImportRow(row)
}

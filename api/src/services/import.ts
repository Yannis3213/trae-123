import { readdirSync, mkdirSync, writeFileSync } from 'fs'
import { resolve, dirname, join } from 'path'
import { fileURLToPath } from 'url'
import * as XLSX from 'xlsx'
import { v4 as uuid } from 'uuid'
import * as batchRepo from '../repositories/batch.js'
import * as complaintRepo from '../repositories/complaint.js'
import { db } from '../db/index.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '../../..')
const uploadsDir = resolve(projectRoot, 'uploads')

mkdirSync(uploadsDir, { recursive: true })

interface ParsedRow {
  complaintNo: string
  customerName: string
  customerPhone: string
  complaintContent: string
}

function parseFile(filePath: string): ParsedRow[] {
  const workbook = XLSX.readFile(filePath)
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet)

  return rows.map((row) => ({
    complaintNo: row['投诉单号'] ?? row['complaint_no'] ?? '',
    customerName: row['客户姓名'] ?? row['customer_name'] ?? '',
    customerPhone: row['客户电话'] ?? row['customer_phone'] ?? '',
    complaintContent: row['投诉内容'] ?? row['complaint_content'] ?? '',
  }))
}

function validateRow(row: ParsedRow): string | null {
  if (!row.customerName) return '客户姓名不能为空'
  if (!row.customerPhone) return '客户电话不能为空'
  if (!row.complaintContent) return '投诉内容不能为空'
  return null
}

export function uploadAndParse(file: { path: string; originalname: string; size: number; mimetype: string }, userId: string) {
  const rows = parseFile(file.path)

  const batchNo = `IMP-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`
  const batchId = uuid()

  let successCount = 0
  let failCount = 0
  let duplicateCount = 0
  let diffCount = 0

  const batch = batchRepo.createBatch({
    batchNo,
    source: file.originalname,
    totalRows: rows.length,
    successCount: 0,
    failCount: 0,
    duplicateCount: 0,
    diffCount: 0,
  })

  for (const row of rows) {
    const error = validateRow(row)

    if (error) {
      failCount++
      batchRepo.createImportRow({
        batchId: batch.id,
        complaintNo: row.complaintNo || '(空)',
        rawData: JSON.stringify(row),
        status: 'failed',
        errorMessage: error,
      })
      continue
    }

    const existing = complaintRepo.findAll({ keyword: row.complaintNo })
    const isDuplicate = existing.length > 0 && row.complaintNo && existing.some(c => c.complaintNo === row.complaintNo)

    if (isDuplicate) {
      duplicateCount++
      batchRepo.createImportRow({
        batchId: batch.id,
        complaintNo: row.complaintNo,
        rawData: JSON.stringify(row),
        status: 'duplicate',
        isDuplicate: true,
        diffDetail: `系统中已存在投诉单号 ${row.complaintNo}`,
      })
      continue
    }

    successCount++
    batchRepo.createImportRow({
      batchId: batch.id,
      complaintNo: row.complaintNo,
      rawData: JSON.stringify(row),
      status: 'success',
    })
  }

  db.prepare(`
    UPDATE import_batches SET success_count = ?, fail_count = ?, duplicate_count = ?, diff_count = ?
    WHERE id = ?
  `).run(successCount, failCount, duplicateCount, diffCount, batch.id)

  return batchRepo.findBatchById(batch.id)
}

export function previewBatch(batchId: string) {
  const batch = batchRepo.findBatchById(batchId)
  if (!batch) throw new Error('批次不存在')

  const rows = batchRepo.findImportRows(batchId)
  return { batch, rows }
}

export function confirmImport(batchId: string, userId: string) {
  const batch = batchRepo.findBatchById(batchId)
  if (!batch) throw new Error('批次不存在')

  const rows = batchRepo.findImportRows(batchId)
  const successRows = rows.filter(r => r.status === 'success')

  let imported = 0
  const errors: string[] = []
  const duplicates: string[] = []

  const createComplaint = db.prepare(`
    INSERT INTO complaints (id, complaint_no, customer_name, customer_phone, complaint_content, stage, status, current_handler_id, overdue, version, exception_reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'complaint_acceptance', 'pending_submit', ?, 0, 1, NULL, datetime('now'), datetime('now'))
  `)

  const createProcessRecord = db.prepare(`
    INSERT INTO process_records (id, complaint_id, operator_id, action, from_stage, to_stage, from_status, to_status, comment, created_at)
    VALUES (?, ?, ?, 'create', NULL, 'complaint_acceptance', NULL, 'pending_submit', '批量导入创建投诉单', datetime('now'))
  `)

  const transaction = db.transaction(() => {
    for (const row of successRows) {
      try {
        const data = JSON.parse(row.rawData) as ParsedRow
        const complaintId = uuid()
        const complaintNo = data.complaintNo || `TS-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`

        createComplaint.run(complaintId, complaintNo, data.customerName, data.customerPhone, data.complaintContent, userId)
        createProcessRecord.run(uuid(), complaintId, userId)
        imported++
      } catch (err: any) {
        errors.push(`行 ${row.complaintNo}: ${err.message}`)
      }
    }

    for (const row of rows.filter(r => r.status === 'duplicate')) {
      duplicates.push(row.complaintNo)
    }
  })

  transaction()

  return { imported, duplicates, errors }
}

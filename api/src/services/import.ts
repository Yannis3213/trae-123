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

function parseFileBuffer(fileBuffer: Buffer, fileName: string): ParsedRow[] {
  const workbook = XLSX.read(fileBuffer, { type: 'buffer' })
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
  const missing: string[] = []
  if (!row.complaintNo) missing.push('投诉单号')
  if (!row.customerName) missing.push('客户姓名')
  if (!row.customerPhone) missing.push('客户电话')
  if (!row.complaintContent) missing.push('投诉内容')
  if (missing.length > 0) return `缺少必填字段: ${missing.join('、')}`
  return null
}

function findComplaintByNo(complaintNo: string) {
  const row = db.prepare('SELECT * FROM complaints WHERE complaint_no = ?').get(complaintNo) as any
  return row || null
}

function computeDiff(existing: any, row: ParsedRow): Record<string, { old: string; new: string }> | null {
  const diff: Record<string, { old: string; new: string }> = {}
  if (existing.customer_name !== row.customerName) {
    diff.customerName = { old: existing.customer_name, new: row.customerName }
  }
  if (existing.customer_phone !== row.customerPhone) {
    diff.customerPhone = { old: existing.customer_phone, new: row.customerPhone }
  }
  if (existing.complaint_content !== row.complaintContent) {
    diff.complaintContent = { old: existing.complaint_content, new: row.complaintContent }
  }
  return Object.keys(diff).length > 0 ? diff : null
}

function generateBatchNo(): string {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const rand = String(Math.floor(Math.random() * 9999)).padStart(4, '0')
  return `BATCH-${yyyy}${mm}${dd}-${rand}`
}

export function uploadAndParse(fileBuffer: Buffer, fileName: string, source: string, userId: string) {
  const rows = parseFileBuffer(fileBuffer, fileName)
  const batchNo = generateBatchNo()
  const batchId = uuid()

  let successCount = 0
  let failCount = 0
  let duplicateCount = 0
  let diffCount = 0

  const resultRows: any[] = []

  const batch = batchRepo.createBatch({
    batchNo,
    source,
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
      const created = batchRepo.createImportRow({
        batchId: batch.id,
        complaintNo: row.complaintNo || '(空)',
        rawData: JSON.stringify(row),
        status: 'failed',
        errorMessage: error,
      })
      resultRows.push(created)
      continue
    }

    const existing = findComplaintByNo(row.complaintNo)
    if (existing) {
      const diff = computeDiff(existing, row)
      if (diff) {
        diffCount++
        const created = batchRepo.createImportRow({
          batchId: batch.id,
          complaintNo: row.complaintNo,
          rawData: JSON.stringify(row),
          status: 'diff',
          diffDetail: JSON.stringify(diff),
          isDuplicate: true,
        })
        resultRows.push(created)
      } else {
        duplicateCount++
        const created = batchRepo.createImportRow({
          batchId: batch.id,
          complaintNo: row.complaintNo,
          rawData: JSON.stringify(row),
          status: 'duplicate',
          isDuplicate: true,
        })
        resultRows.push(created)
      }
      continue
    }

    successCount++
    const created = batchRepo.createImportRow({
      batchId: batch.id,
      complaintNo: row.complaintNo,
      rawData: JSON.stringify(row),
      status: 'success',
    })
    resultRows.push(created)
  }

  db.prepare(`
    UPDATE import_batches SET success_count = ?, fail_count = ?, duplicate_count = ?, diff_count = ?
    WHERE id = ?
  `).run(successCount, failCount, duplicateCount, diffCount, batch.id)

  const finalBatch = batchRepo.findBatchById(batch.id)!

  return {
    batchId: finalBatch.id,
    successCount,
    failCount,
    duplicateCount,
    diffCount,
    rows: resultRows,
    batch: finalBatch,
  }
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

  const successRows = batchRepo.findRowsByStatus(batchId, 'success')

  let imported = 0
  let skipped = 0
  const duplicates: string[] = []

  const result = db.transaction(() => {
    for (const row of successRows) {
      try {
        const data = JSON.parse(row.rawData) as ParsedRow

        const dupCheck = findComplaintByNo(data.complaintNo)
        if (dupCheck) {
          duplicates.push(data.complaintNo)
          skipped++
          continue
        }

        const complaint = complaintRepo.create({
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          complaintContent: data.complaintContent,
          currentHandlerId: userId,
        })

        const complaintRow = db.prepare('SELECT complaint_no FROM complaints WHERE id = ?').get(complaint.id) as any
        if (data.complaintNo && complaintRow.complaint_no !== data.complaintNo) {
          db.prepare('UPDATE complaints SET complaint_no = ? WHERE id = ?').run(data.complaintNo, complaint.id)
        }

        complaintRepo.createProcessRecord({
          complaintId: complaint.id,
          operatorId: userId,
          action: 'import',
          fromStage: null,
          toStage: 'complaint_acceptance',
          fromStatus: null,
          toStatus: 'pending_submit',
          comment: `从批次 ${batch.batchNo} 导入`,
        })

        batchRepo.markRowImported(row.id, complaint.id)
        imported++
      } catch (err: any) {
        skipped++
      }
    }

    db.prepare(`
      UPDATE import_batches SET success_count = ? WHERE id = ?
    `).run(imported, batchId)

    return { imported, skipped, duplicates }
  })

  return result
}

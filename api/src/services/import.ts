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

interface StatusCounts {
  totalRows: number
  pendingCount: number
  importedCount: number
  duplicateCount: number
  diffCount: number
  failedCount: number
}

export function computeStatusCounts(rows: { status: string }[]): StatusCounts {
  const counts: StatusCounts = {
    totalRows: rows.length,
    pendingCount: 0,
    importedCount: 0,
    duplicateCount: 0,
    diffCount: 0,
    failedCount: 0,
  }
  for (const r of rows) {
    switch (r.status) {
      case 'success':
        counts.pendingCount++
        break
      case 'imported':
        counts.importedCount++
        break
      case 'duplicate':
        counts.duplicateCount++
        break
      case 'diff':
        counts.diffCount++
        break
      case 'failed':
        counts.failedCount++
        break
    }
  }
  return counts
}

function normalizeKey(k: string): string {
  return k.replace(/^\uFEFF/, '').trim()
}

function normalizeRow(row: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of Object.keys(row)) {
    out[normalizeKey(k)] = String(row[k] ?? '').trim()
  }
  return out
}

function parseFileBuffer(fileBuffer: Buffer, fileName: string): ParsedRow[] {
  const isCsv = fileName.toLowerCase().endsWith('.csv')
  let workbook: XLSX.WorkBook
  if (isCsv) {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(fileBuffer).replace(/^\uFEFF/, '')
    workbook = XLSX.read(text, { type: 'string' })
  } else {
    workbook = XLSX.read(fileBuffer, { type: 'buffer' })
  }
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' }) as any[][]

  if (rows.length === 0) return []

  const headerRaw = rows[0].map((h: any) => normalizeKey(String(h ?? '')))
  const findCol = (candidates: string[]) => {
    for (const cand of candidates) {
      const idx = headerRaw.findIndex(h => h === cand)
      if (idx >= 0) return idx
    }
    return -1
  }
  const idxNo = findCol(['投诉单号', 'complaint_no', 'complaintNo'])
  const idxName = findCol(['客户姓名', 'customer_name', 'customerName'])
  const idxPhone = findCol(['客户电话', '客户手机号', 'customer_phone', 'customerPhone'])
  const idxContent = findCol(['投诉内容', 'complaint_content', 'complaintContent'])

  const result: ParsedRow[] = []
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || row.every((v: any) => String(v ?? '').trim() === '')) continue
    result.push({
      complaintNo: idxNo >= 0 ? String(row[idxNo] ?? '').trim() : '',
      customerName: idxName >= 0 ? String(row[idxName] ?? '').trim() : '',
      customerPhone: idxPhone >= 0 ? String(row[idxPhone] ?? '').trim() : '',
      complaintContent: idxContent >= 0 ? String(row[idxContent] ?? '').trim() : '',
    })
  }

  return result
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
        customerName: row.customerName || '(空)',
        rawBatch: batch.batchNo,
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
          customerName: row.customerName,
          rawBatch: batch.batchNo,
          reason: '字段与已有数据存在差异',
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
          customerName: row.customerName,
          rawBatch: batch.batchNo,
          reason: '与已有投诉单重复',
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
      customerName: row.customerName,
      rawBatch: batch.batchNo,
    })
    resultRows.push(created)
  }

  db.prepare(`
    UPDATE import_batches SET success_count = ?, fail_count = ?, duplicate_count = ?, diff_count = ?
    WHERE id = ?
  `).run(successCount, failCount, duplicateCount, diffCount, batch.id)

  const finalBatch = batchRepo.findBatchById(batch.id)!
  const statusCounts = computeStatusCounts(resultRows)

  return {
    batchId: finalBatch.id,
    ...statusCounts,
    rows: resultRows,
    batch: finalBatch,
  }
}

export function previewBatch(batchId: string) {
  const batch = batchRepo.findBatchById(batchId)
  if (!batch) throw new Error('批次不存在')

  const rows = batchRepo.findImportRows(batchId)
  const statusCounts = computeStatusCounts(rows)
  return { batch, rows, ...statusCounts }
}

export function confirmImport(batchId: string, userId: string) {
  const batch = batchRepo.findBatchById(batchId)
  if (!batch) throw new Error('批次不存在')

  const successRows = batchRepo.findRowsByStatus(batchId, 'success')

  let imported = 0
  let skipped = 0
  let concurrentDuplicateCount = 0
  const duplicates: string[] = []

  const result = db.transaction(() => {
    for (const row of successRows) {
      try {
        const data = JSON.parse(row.rawData) as ParsedRow

        const dupCheck = findComplaintByNo(data.complaintNo)
        if (dupCheck) {
          batchRepo.updateRowAsDuplicate(
            row.id,
            `导入时并发冲突：投诉单号 ${data.complaintNo} 已存在于库中`,
          )
          complaintRepo.createAuditNote({
            complaintId: dupCheck.id,
            authorId: userId,
            content: `批量导入拦截：批次 ${batch.batchNo} 尝试导入该投诉单，因单号重复被拦截。`,
          })
          duplicates.push(data.complaintNo)
          concurrentDuplicateCount++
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
          comment: `从批次 ${batch.batchNo} 批量导入入库`,
        })

        complaintRepo.createAuditNote({
          complaintId: complaint.id,
          authorId: userId,
          content: `批量导入创建，来源批次：${batch.batchNo}`,
        })

        batchRepo.markRowImported(row.id, complaint.id)
        imported++
      } catch (err: any) {
        skipped++
        const reason = err?.message || '导入异常失败'
        db.prepare(`
          UPDATE import_rows
          SET status = 'failed',
              error_message = ?,
              reason = ?
          WHERE id = ?
        `).run(reason, reason, row.id)
      }
    }

    db.prepare(`
      UPDATE import_batches SET success_count = ?, duplicate_count = duplicate_count + ? WHERE id = ?
    `).run(imported, concurrentDuplicateCount, batchId)

    return { imported, skipped, duplicates }
  })

  const finalRows = batchRepo.findImportRows(batchId)
  const finalBatch = batchRepo.findBatchById(batchId)!
  const statusCounts = computeStatusCounts(finalRows)

  return {
    imported: result.imported,
    skipped: result.skipped,
    duplicates: result.duplicates.length,
    ...statusCounts,
    duplicatesCount: result.duplicates.length,
    duplicateNos: result.duplicates,
    rows: finalRows,
    batch: finalBatch,
  }
}

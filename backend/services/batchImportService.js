const { getDb } = require('../db')
const config = require('../config')
const xlsx = require('xlsx')
const { validateApplication, checkDataMismatch } = require('./validationService')
const { getApplicationByNo, createApplication } = require('./vehicleApplicationService')
const { createAuditLog } = require('./auditService')

function generateBatchNo() {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const random = String(Math.floor(Math.random() * 1000)).padStart(3, '0')
  return `IMP${year}${month}${random}`
}

function parseExcelFile(fileBuffer) {
  const workbook = xlsx.read(fileBuffer, { type: 'buffer' })
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = xlsx.utils.sheet_to_json(sheet, { defval: '' })

  const fieldMap = {
    '用车申请单号': 'application_no',
    '申请部门': 'applicant_dept',
    '申请人': 'applicant_name',
    '联系电话': 'applicant_phone',
    '用车日期': 'use_date',
    '开始时间': 'start_time',
    '结束时间': 'end_time',
    '出发地': 'start_location',
    '目的地': 'end_location',
    '乘车人数': 'passenger_count',
    '用车事由': 'use_reason',
    '车牌号': 'vehicle_plate',
    '驾驶员': 'driver_name',
    '调度备注': 'dispatch_remark',
    '起始里程': 'start_mileage',
    '结束里程': 'end_mileage',
    '总里程': 'total_mileage',
    '里程回写证据': 'mileage_evidence',
    '过路费': 'toll_fee',
    '停车费': 'parking_fee',
    '其他费用': 'other_fee',
    '里程备注': 'mileage_remark'
  }

  return rows.map((row, index) => {
    const record = { row_index: index + 2 }
    for (const [header, field] of Object.entries(fieldMap)) {
      if (row[header] !== undefined) {
        let value = row[header]
        if (typeof value === 'number' && ['passenger_count', 'start_mileage', 'end_mileage', 'total_mileage', 'toll_fee', 'parking_fee', 'other_fee'].includes(field)) {
          value = Number(value)
        }
        if (value === '' || value === null || value === undefined) {
          value = null
        }
        record[field] = value
      }
    }
    if (record.use_date instanceof Date) {
      record.use_date = record.use_date.toISOString().split('T')[0]
    }
    return record
  })
}

function processBatchImport(fileBuffer, fileName, operator) {
  const db = getDb()
  const batchNo = generateBatchNo()
  const records = parseExcelFile(fileBuffer)

  let successCount = 0
  let failCount = 0
  let exceptionCount = 0

  const tx = db.transaction(() => {
    const insertBatch = db.prepare(`
      INSERT INTO batch_imports (
        batch_no, file_name, total_count, success_count,
        fail_count, exception_count, operator, operator_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    insertBatch.run(batchNo, fileName, records.length, 0, 0, 0, operator.username, operator.name)

    const insertRecord = db.prepare(`
      INSERT INTO import_records (
        batch_no, row_index, application_no, import_data,
        is_success, is_exception, exception_type, exception_fields,
        error_message, online_data, diff_fields
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    for (const record of records) {
      const importData = { ...record }
      delete importData.row_index

      const validation = validateApplication(importData)
      const existingOnline = record.application_no ? getApplicationByNo(record.application_no) : null
      const dataMismatch = existingOnline ? checkDataMismatch(importData, existingOnline) : null

      let isSuccess = validation.errors.length === 0
      let isException = validation.exceptions.length > 0 || dataMismatch !== null
      let errorMessage = validation.errors.join('；') || null
      let exceptionType = null
      let exceptionFields = null

      if (validation.exceptions.length > 0) {
        const firstException = validation.exceptions[0]
        exceptionType = firstException.type
        exceptionFields = JSON.stringify(firstException.fields)
      } else if (dataMismatch) {
        exceptionType = config.exceptionTypes.DATA_MISMATCH
        exceptionFields = JSON.stringify(dataMismatch.map(d => d.field))
      }

      let applicationId = null
      if (isSuccess && !existingOnline) {
        try {
          const app = createApplication({ ...importData, import_source: '批量导入', import_batch_no: batchNo }, operator)
          applicationId = app.id
          successCount++
          if (isException) exceptionCount++
        } catch (err) {
          isSuccess = false
          errorMessage = err.message
          failCount++
        }
      } else if (existingOnline) {
        if (dataMismatch) {
          isException = true
          exceptionCount++
        }
        if (isSuccess) {
          successCount++
        } else {
          failCount++
        }
      } else {
        failCount++
      }

      insertRecord.run(
        batchNo,
        record.row_index,
        record.application_no || null,
        JSON.stringify(importData),
        isSuccess ? 1 : 0,
        isException ? 1 : 0,
        exceptionType,
        exceptionFields,
        errorMessage,
        existingOnline ? JSON.stringify(existingOnline) : null,
        dataMismatch ? JSON.stringify(dataMismatch) : null
      )
    }

    const updateBatch = db.prepare(`
      UPDATE batch_imports SET
        success_count = ?,
        fail_count = ?,
        exception_count = ?
      WHERE batch_no = ?
    `)
    updateBatch.run(successCount, failCount, exceptionCount, batchNo)
  })

  tx()

  createAuditLog({
    operationType: '批量导入',
    module: config.modules.VEHICLE_APPLICATION,
    operator: operator.username,
    operatorName: operator.name,
    operatorRole: operator.role,
    remark: `批量导入文件「${fileName}」，共${records.length}条，成功${successCount}条，失败${failCount}条，异常${exceptionCount}条`
  })

  return getBatchImportDetail(batchNo)
}

function getBatchImportList({ page = 1, pageSize = 20 } = {}) {
  const db = getDb()

  const countStmt = db.prepare('SELECT COUNT(*) as total FROM batch_imports')
  const { total } = countStmt.get()

  const offset = (page - 1) * pageSize
  const listStmt = db.prepare(`
    SELECT * FROM batch_imports
    ORDER BY created_at DESC, id DESC
    LIMIT ? OFFSET ?
  `)
  const list = listStmt.all(pageSize, offset)

  return { list, total, page, pageSize }
}

function getBatchImportDetail(batchNo) {
  const db = getDb()

  const batch = db.prepare('SELECT * FROM batch_imports WHERE batch_no = ?').get(batchNo)
  if (!batch) return null

  const records = db.prepare(`
    SELECT * FROM import_records
    WHERE batch_no = ?
    ORDER BY row_index
  `).all(batchNo).map(r => ({
    ...r,
    import_data: r.import_data ? JSON.parse(r.import_data) : null,
    exception_fields: r.exception_fields ? JSON.parse(r.exception_fields) : null,
    online_data: r.online_data ? JSON.parse(r.online_data) : null,
    diff_fields: r.diff_fields ? JSON.parse(r.diff_fields) : null
  }))

  return { batch, records }
}

function getImportRecordDiff(batchNo, rowIndex) {
  const db = getDb()
  const record = db.prepare(`
    SELECT * FROM import_records
    WHERE batch_no = ? AND row_index = ?
  `).get(batchNo, rowIndex)

  if (!record) return null

  return {
    import_data: record.import_data ? JSON.parse(record.import_data) : null,
    online_data: record.online_data ? JSON.parse(record.online_data) : null,
    diff_fields: record.diff_fields ? JSON.parse(record.diff_fields) : null
  }
}

module.exports = {
  processBatchImport,
  getBatchImportList,
  getBatchImportDetail,
  getImportRecordDiff,
  parseExcelFile
}

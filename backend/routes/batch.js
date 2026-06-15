const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');
const { ValidationError, validateDuplicateBackfill, validateOverwrite } = require('../utils/validator');
const { getStatusText, getRoleText } = require('../utils/status');

function generateBatchNo() {
  const date = new Date();
  const dateStr = date.getFullYear().toString() +
    (date.getMonth() + 1).toString().padStart(2, '0') +
    date.getDate().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `BATCH${dateStr}${random}`;
}

function generateApplicationNo() {
  const date = new Date();
  const dateStr = date.getFullYear().toString() +
    (date.getMonth() + 1).toString().padStart(2, '0') +
    date.getDate().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `SQ${dateStr}${random}`;
}

function addAuditNote(applicationId, batchId, action, operator, operatorRole, detail) {
  db.prepare(`
    INSERT INTO audit_notes (application_id, batch_id, action, operator, operator_role, detail)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(applicationId || null, batchId || null, action, operator, operatorRole, detail);
}

function addProcessingRecord(applicationId, moduleType, action, actionText, fromStatus, toStatus, handler, handlerRole, remark, version) {
  db.prepare(`
    INSERT INTO processing_records (application_id, module_type, action, action_text, from_status, to_status, handler, handler_role, remark, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, action, actionText, fromStatus, toStatus, handler, handlerRole, remark, version);
}

function addException(applicationId, moduleType, reasonType, description, reportedBy) {
  db.prepare(`
    INSERT INTO exception_reasons (application_id, module_type, reason_type, description, reported_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, reasonType, description, reportedBy);
}

router.get('/', authMiddleware, (req, res) => {
  const { page = 1, pageSize = 20, source, status } = req.query;
  
  let whereClauses = [];
  let params = [];
  
  if (source) {
    whereClauses.push('source = ?');
    params.push(source);
  }
  
  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }
  
  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
  
  const countResult = db.prepare(`SELECT COUNT(*) as total FROM import_batches ${whereSql}`).get(...params);
  
  const offset = (page - 1) * pageSize;
  const batches = db.prepare(`
    SELECT * FROM import_batches
    ${whereSql}
    ORDER BY imported_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);
  
  res.json({
    list: batches,
    total: countResult.total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

router.get('/:batchId', authMiddleware, (req, res) => {
  const { batchId } = req.params;
  
  const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);
  
  if (!batch) {
    return res.status(404).json({ error: '批次不存在', code: 'NOT_FOUND' });
  }
  
  const records = db.prepare('SELECT * FROM import_records WHERE batch_id = ? ORDER BY row_index').all(batchId);
  
  res.json({
    batch,
    records
  });
});

router.get('/:batchId/records', authMiddleware, (req, res) => {
  const { batchId } = req.params;
  const { page = 1, pageSize = 50, status } = req.query;
  
  let whereClauses = ['batch_id = ?'];
  let params = [batchId];
  
  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }
  
  const whereSql = 'WHERE ' + whereClauses.join(' AND ');
  
  const countResult = db.prepare(`SELECT COUNT(*) as total FROM import_records ${whereSql}`).get(...params);
  
  const offset = (page - 1) * pageSize;
  const records = db.prepare(`
    SELECT * FROM import_records
    ${whereSql}
    ORDER BY row_index
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);
  
  res.json({
    list: records,
    total: countResult.total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

router.post('/import', authMiddleware, (req, res) => {
  const user = req.user;
  const { items, file_name = '批量导入', source = 'OFFLINE_LEDGER' } = req.body;
  
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: '导入数据不能为空', code: 'EMPTY_DATA' });
  }
  
  const batchNo = generateBatchNo();
  
  const batchResult = db.prepare(`
    INSERT INTO import_batches (batch_no, file_name, source, total_count, success_count, fail_count, imported_by, status)
    VALUES (?, ?, ?, ?, 0, 0, ?, 'PROCESSING')
  `).run(batchNo, file_name, source, items.length, user.username);
  
  const batchId = batchResult.lastInsertRowid;
  
  let successCount = 0;
  let failCount = 0;
  const results = [];
  
  const insertRecord = db.prepare(`
    INSERT INTO import_records (batch_id, row_index, application_no, merchant_name, application_id, status, error_message, raw_data)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowIndex = i + 1;
    const rawData = JSON.stringify(item);
    
    try {
      if (!item.merchant_name) {
        throw new ValidationError('商家名称不能为空', 'MISSING_MERCHANT_NAME');
      }
      
      let applicationNo = item.application_no;
      
      if (applicationNo) {
        const existing = db.prepare('SELECT id, status, source FROM credit_applications WHERE application_no = ?').get(applicationNo);
        
        if (existing) {
          if (existing.source === 'OFFLINE_IMPORT' && source === 'OFFLINE_IMPORT') {
            throw new ValidationError(`申请单号 ${applicationNo} 已存在，禁止重复回填`, 'DUPLICATE_BACKFILL');
          }
          if (existing.source !== source) {
            throw new ValidationError(`申请单号 ${applicationNo} 已存在${existing.source === 'ONLINE' ? '线上' : '线下'}记录，存在线上线下冲突`, 'ONLINE_OFFLINE_CONFLICT');
          }
        }
      } else {
        applicationNo = generateApplicationNo();
      }
      
      const existingApp = db.prepare('SELECT id, import_batch_id FROM credit_applications WHERE application_no = ?').get(applicationNo);
      
      if (existingApp && existingApp.import_batch_id && existingApp.import_batch_id !== batchId) {
        throw new ValidationError('该申请已被其他批次导入，禁止覆盖', 'OVERWRITE_REQUEST');
      }
      
      let appId;
      
      if (existingApp) {
        db.prepare(`
          UPDATE credit_applications
          SET merchant_name = ?, credit_limit = ?, account_period_days = ?,
              version = version + 1, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(
          item.merchant_name,
          item.credit_limit || 0,
          item.account_period_days || 0,
          existingApp.id
        );
        appId = existingApp.id;
        
        addProcessingRecord(appId, null, 'BATCH_UPDATE', '批量更新', null, null, user.username, user.role, `批次${batchNo}更新`, null);
        addAuditNote(appId, batchId, 'BATCH_UPDATE', user.username, user.role, `批次${batchNo}更新申请`);
      } else {
        const appResult = db.prepare(`
          INSERT INTO credit_applications (application_no, merchant_name, credit_limit, account_period_days, status, status_text, created_by, created_by_role, import_batch_id, source, offline_ledger_no, current_module, current_handler_role)
          VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '待确认', ?, ?, ?, ?, ?, 'account_period', 'credit_supervisor')
        `).run(
          applicationNo,
          item.merchant_name,
          item.credit_limit || 0,
          item.account_period_days || 0,
          user.username,
          user.role,
          batchId,
          source,
          item.offline_ledger_no || null
        );
        appId = appResult.lastInsertRowid;
        
        addProcessingRecord(appId, 'account_period', 'BATCH_IMPORT', '批量导入', 'DRAFT', 'PENDING_CONFIRMATION', user.username, user.role, `批次${batchNo}导入`, 1);
        addAuditNote(appId, batchId, 'BATCH_IMPORT', user.username, user.role, `批次${batchNo}导入申请`);
      }
      
      successCount++;
      insertRecord.run(batchId, rowIndex, applicationNo, item.merchant_name, appId, 'SUCCESS', null, rawData);
      
      results.push({
        row_index: rowIndex,
        application_no: applicationNo,
        merchant_name: item.merchant_name,
        status: 'SUCCESS',
        application_id: appId
      });
      
    } catch (e) {
      failCount++;
      const errorMessage = e.message || '未知错误';
      const errorCode = e.code || 'UNKNOWN_ERROR';
      
      insertRecord.run(batchId, rowIndex, item.application_no || null, item.merchant_name || null, null, 'FAILED', `${errorCode}: ${errorMessage}`, rawData);
      
      if (e.code === 'DUPLICATE_BACKFILL' || e.code === 'ONLINE_OFFLINE_CONFLICT' || e.code === 'OVERWRITE_REQUEST') {
        addAuditNote(null, batchId, 'IMPORT_EXCEPTION', user.username, user.role, `第${rowIndex}行: ${errorMessage}`);
      }
      
      results.push({
        row_index: rowIndex,
        application_no: item.application_no || null,
        merchant_name: item.merchant_name || null,
        status: 'FAILED',
        error_message: errorMessage,
        error_code: errorCode
      });
    }
  }
  
  db.prepare(`
    UPDATE import_batches
    SET success_count = ?, fail_count = ?, status = 'COMPLETED'
    WHERE id = ?
  `).run(successCount, failCount, batchId);
  
  addAuditNote(null, batchId, 'BATCH_IMPORT_COMPLETE', user.username, user.role, `批次${batchNo}导入完成，成功${successCount}条，失败${failCount}条`);
  
  const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);
  
  res.json({
    batch,
    results,
    success_count: successCount,
    fail_count: failCount,
    total_count: items.length
  });
});

router.post('/:batchId/retry', authMiddleware, (req, res) => {
  const { batchId } = req.params;
  const user = req.user;
  
  const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);
  
  if (!batch) {
    return res.status(404).json({ error: '批次不存在', code: 'NOT_FOUND' });
  }
  
  const failedRecords = db.prepare(`
    SELECT * FROM import_records WHERE batch_id = ? AND status = 'FAILED'
  `).all(batchId);
  
  if (failedRecords.length === 0) {
    return res.json({ message: '没有失败的记录需要重试', retry_count: 0 });
  }
  
  let retrySuccessCount = 0;
  let retryFailCount = 0;
  const results = [];
  
  for (const record of failedRecords) {
    try {
      const item = JSON.parse(record.raw_data || '{}');
      
      if (!item.merchant_name) {
        throw new ValidationError('商家名称不能为空', 'MISSING_MERCHANT_NAME');
      }
      
      let applicationNo = item.application_no || record.application_no;
      
      if (!applicationNo) {
        applicationNo = generateApplicationNo();
      }
      
      const existingApp = db.prepare('SELECT id, import_batch_id, source FROM credit_applications WHERE application_no = ?').get(applicationNo);
      
      let appId;
      
      if (existingApp) {
        if (existingApp.import_batch_id && existingApp.import_batch_id !== parseInt(batchId)) {
          throw new ValidationError('该申请已被其他批次导入，禁止覆盖', 'OVERWRITE_REQUEST');
        }
        db.prepare(`
          UPDATE credit_applications
          SET merchant_name = ?, credit_limit = ?, account_period_days = ?,
              version = version + 1, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(
          item.merchant_name,
          item.credit_limit || 0,
          item.account_period_days || 0,
          existingApp.id
        );
        appId = existingApp.id;
      } else {
        const appResult = db.prepare(`
          INSERT INTO credit_applications (application_no, merchant_name, credit_limit, account_period_days, status, status_text, created_by, created_by_role, import_batch_id, source, current_module, current_handler_role)
          VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '待确认', ?, ?, ?, ?, 'account_period', 'credit_supervisor')
        `).run(
          applicationNo,
          item.merchant_name,
          item.credit_limit || 0,
          item.account_period_days || 0,
          user.username,
          user.role,
          batchId,
          batch.source
        );
        appId = appResult.lastInsertRowid;
        
        addProcessingRecord(appId, 'account_period', 'BATCH_IMPORT', '批量导入', 'DRAFT', 'PENDING_CONFIRMATION', user.username, user.role, `批次${batch.batch_no}重试导入`, 1);
      }
      
      db.prepare(`
        UPDATE import_records
        SET status = 'SUCCESS', error_message = NULL, application_id = ?
        WHERE id = ?
      `).run(appId, record.id);
      
      retrySuccessCount++;
      results.push({
        record_id: record.id,
        application_no: applicationNo,
        status: 'SUCCESS'
      });
      
    } catch (e) {
      retryFailCount++;
      db.prepare(`
        UPDATE import_records
        SET error_message = ?
        WHERE id = ?
      `).run(`${e.code || 'UNKNOWN_ERROR'}: ${e.message}`, record.id);
      
      results.push({
        record_id: record.id,
        status: 'FAILED',
        error_message: e.message
      });
    }
  }
  
  const newSuccessCount = batch.success_count + retrySuccessCount;
  const newFailCount = batch.fail_count - retrySuccessCount;
  
  db.prepare(`
    UPDATE import_batches
    SET success_count = ?, fail_count = ?
    WHERE id = ?
  `).run(newSuccessCount, newFailCount, batchId);
  
  addAuditNote(null, batchId, 'BATCH_RETRY', user.username, user.role, `批次${batch.batch_no}重试完成，重试成功${retrySuccessCount}条，重试失败${retryFailCount}条`);
  
  const updatedBatch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);
  
  res.json({
    batch: updatedBatch,
    results,
    retry_success_count: retrySuccessCount,
    retry_fail_count: retryFailCount
  });
});

module.exports = router;

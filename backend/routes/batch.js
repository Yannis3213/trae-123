const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');
const {
  ValidationError,
  validateAccountPeriodMaterials,
  validateLimitReviewTimeline,
  validateEffectiveConfirmationEvidence
} = require('../utils/validator');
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

function computeDiff(oldApp, newItem) {
  const diffs = [];
  const fields = [
    { key: 'merchant_name', label: '商家名称' },
    { key: 'credit_limit', label: '授信额度' },
    { key: 'account_period_days', label: '账期天数' },
    { key: 'offline_ledger_no', label: '离线台账号' }
  ];
  for (const f of fields) {
    const oldVal = oldApp[f.key];
    const newVal = newItem[f.key];
    if (oldVal !== undefined && newVal !== undefined && String(oldVal) !== String(newVal)) {
      diffs.push({
        field: f.key,
        label: f.label,
        old_value: oldVal === null || oldVal === undefined ? '' : String(oldVal),
        new_value: String(newVal)
      });
    }
  }
  return diffs;
}

function writeExceptionBackToQueue(application, errorCode, errorMessage, importRecordId, batchId, operator, operatorRole) {
  if (!application || !application.id) return null;

  const moduleType = application.current_module || 'account_period';
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE credit_applications
    SET previous_status = ?,
        previous_module = ?,
        status = 'ABNORMAL',
        status_text = '异常',
        current_handler = ?,
        current_handler_role = 'merchant_operations',
        version = version + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status != 'ABNORMAL'
  `).run(
    application.status,
    application.current_module,
    null,
    application.id
  );

  db.prepare(`
    INSERT INTO exception_reasons (
      application_id, module_type, reason_type, description,
      reported_by, status, batch_id, import_record_id, created_at
    ) VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?)
  `).run(
    application.id,
    moduleType,
    errorCode,
    `批量导入异常: ${errorMessage}`,
    operator,
    batchId,
    importRecordId,
    now
  );

  db.prepare(`
    INSERT INTO audit_notes (
      application_id, batch_id, import_record_id, action, operator, operator_role, detail
    ) VALUES (?, ?, ?, 'BATCH_EXCEPTION_WRITEBACK', ?, ?, ?)
  `).run(
    application.id,
    batchId,
    importRecordId,
    operator,
    operatorRole,
    `异常回写申请队列: [${errorCode}] ${errorMessage}`
  );

  db.prepare(`
    INSERT INTO processing_records (
      application_id, module_type, batch_id, import_record_id, action, action_text,
      from_status, to_status, handler, handler_role, remark, version
    ) VALUES (?, ?, ?, ?, 'BATCH_ABNORMAL', '批量导入异常标记', ?, 'ABNORMAL', ?, ?, ?, ?)
  `).run(
    application.id,
    moduleType,
    batchId,
    importRecordId,
    application.status,
    operator,
    operatorRole,
    `批量导入异常: ${errorMessage}`,
    application.version + 1
  );

  return true;
}

function validateBatchItem(item, batchSource, batchId, operator, operatorRole) {
  const errors = [];
  const relatedApp = null;

  if (!item.merchant_name || !String(item.merchant_name).trim()) {
    errors.push({ code: 'MISSING_MERCHANT_NAME', message: '商家名称不能为空', level: 'FATAL' });
  }

  let applicationNo = item.application_no;
  let existing = null;

  if (applicationNo) {
    existing = db.prepare(
      `SELECT id, status, source, status_text, current_module, version, current_handler, current_handler_role,
              import_batch_id, merchant_name, credit_limit, account_period_days, offline_ledger_no
       FROM credit_applications WHERE application_no = ?`
    ).get(applicationNo);

    if (existing) {
      if (existing.source === 'OFFLINE_IMPORT' && batchSource === 'OFFLINE_IMPORT') {
        errors.push({
          code: 'DUPLICATE_BACKFILL',
          message: `申请单号 ${applicationNo} 已存在，禁止重复回填`,
          level: 'FATAL',
          relatedApp: existing
        });
      }
      if (existing.source && existing.source !== batchSource) {
        const sourceLabel = existing.source === 'ONLINE' ? '线上' : '线下';
        errors.push({
          code: 'ONLINE_OFFLINE_CONFLICT',
          message: `申请单号 ${applicationNo} 已存在${sourceLabel}记录，存在线上线下冲突`,
          level: 'FATAL',
          relatedApp: existing
        });
      }
      if (existing.import_batch_id && existing.import_batch_id !== parseInt(batchId)) {
        errors.push({
          code: 'OVERWRITE_REQUEST',
          message: '该申请已被其他批次导入，禁止覆盖',
          level: 'FATAL',
          relatedApp: existing
        });
      }

      if (errors.length === 0) {
        try {
          validateAccountPeriodMaterials(existing.id);
        } catch (e) {
          errors.push({ code: e.code || 'MISSING_MATERIAL', message: e.message, level: 'FATAL', relatedApp: existing });
        }

        try {
          validateLimitReviewTimeline(existing);
        } catch (e) {
          errors.push({ code: e.code || 'OVERTIME', message: e.message, level: 'FATAL', relatedApp: existing });
        }

        try {
          validateEffectiveConfirmationEvidence(existing.id);
        } catch (e) {
          errors.push({ code: e.code || 'EVIDENCE_MISSING', message: e.message, level: 'FATAL', relatedApp: existing });
        }
      }
    }
  }

  return {
    valid: errors.filter(e => e.level === 'FATAL').length === 0,
    fatalErrors: errors.filter(e => e.level === 'FATAL'),
    warnErrors: errors.filter(e => e.level === 'WARN'),
    allErrors: errors,
    applicationNo,
    relatedApp: errors.length > 0 ? errors[0].relatedApp : existing
  };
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
    SELECT b.*,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND r.is_exception_written = 1) AS exception_written_count,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND (r.is_exception_written IS NULL OR r.is_exception_written = 0)) AS exception_pending_count
    FROM import_batches b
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

  const batch = db.prepare(`
    SELECT b.*,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND r.is_exception_written = 1) AS exception_written_count,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND (r.is_exception_written IS NULL OR r.is_exception_written = 0)) AS exception_pending_count
    FROM import_batches b WHERE id = ?
  `).get(batchId);

  if (!batch) {
    return res.status(404).json({ error: '批次不存在', code: 'NOT_FOUND' });
  }

  const records = db.prepare(`
    SELECT r.*,
      CASE r.status WHEN 'SUCCESS' THEN '成功' WHEN 'FAILED' THEN '失败' ELSE r.status END AS status_text
    FROM import_records r WHERE batch_id = ? ORDER BY row_index
  `).all(batchId).map(r => ({
    ...r,
    diff_result_parsed: r.diff_result ? (() => { try { return JSON.parse(r.diff_result); } catch { return null; } })() : null,
    validation_summary_parsed: r.validation_summary ? (() => { try { return JSON.parse(r.validation_summary); } catch { return []; } })() : []
  }));

  res.json({
    batch,
    records
  });
});

router.get('/:batchId/records', authMiddleware, (req, res) => {
  const { batchId } = req.params;
  const { page = 1, pageSize = 50, status, exception_written } = req.query;

  let whereClauses = ['batch_id = ?'];
  let params = [batchId];

  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }

  if (exception_written === '1') {
    whereClauses.push('is_exception_written = 1');
  } else if (exception_written === '0') {
    whereClauses.push('(is_exception_written IS NULL OR is_exception_written = 0)');
  }

  const whereSql = 'WHERE ' + whereClauses.join(' AND ');

  const countResult = db.prepare(`SELECT COUNT(*) as total FROM import_records ${whereSql}`).get(...params);

  const offset = (page - 1) * pageSize;
  const records = db.prepare(`
    SELECT r.*,
      CASE r.status WHEN 'SUCCESS' THEN '成功' WHEN 'FAILED' THEN '失败' ELSE r.status END AS status_text
    FROM import_records r
    ${whereSql}
    ORDER BY row_index
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset).map(r => ({
    ...r,
    diff_result_parsed: r.diff_result ? (() => { try { return JSON.parse(r.diff_result); } catch { return null; } })() : null,
    validation_summary_parsed: r.validation_summary ? (() => { try { return JSON.parse(r.validation_summary); } catch { return []; } })() : []
  }));

  res.json({
    list: records,
    total: countResult.total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

router.post('/import', authMiddleware, (req, res) => {
  const user = req.user;
  const { items, file_name = '批量导入', source = 'OFFLINE_LEDGER', write_back_exceptions = true } = req.body;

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
  let exceptionWrittenCount = 0;
  const results = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowIndex = i + 1;
    const rawData = JSON.stringify(item);
    const offlineLedgerNo = item.offline_ledger_no || null;

    const preCheck = validateBatchItem(item, source, batchId, user.username, user.role);
    const validationSummary = JSON.stringify(preCheck.allErrors);
    let applicationNo = preCheck.applicationNo || generateApplicationNo();

    let processed;
    try {
      const processItem = db.transaction(() => {
        if (!preCheck.valid) {
          const fatal = preCheck.fatalErrors[0];
          throw Object.assign(
            new ValidationError(fatal.message, fatal.code),
            {
              relatedApp: fatal.relatedApp || null,
              _skipExceptionWrite: fatal.code === 'MISSING_MERCHANT_NAME',
              _validationSummary: validationSummary,
              _applicationNo: applicationNo
            }
          );
        }

        const existingApp = db.prepare(
          'SELECT id, import_batch_id, merchant_name, credit_limit, account_period_days, offline_ledger_no, status, status_text, current_module, version FROM credit_applications WHERE application_no = ?'
        ).get(applicationNo);

        let appId = null;
        let diffResult = null;
        let currentModule = 'account_period';
        let newVersion = 1;

        if (existingApp) {
          const diffs = computeDiff(existingApp, { ...item, offline_ledger_no: offlineLedgerNo });
          diffResult = diffs.length > 0 ? JSON.stringify(diffs) : null;

          db.prepare(`
            UPDATE credit_applications
            SET merchant_name = ?, credit_limit = ?, account_period_days = ?,
                offline_ledger_no = COALESCE(?, offline_ledger_no),
                version = version + 1, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(
            item.merchant_name,
            item.credit_limit || 0,
            item.account_period_days || 0,
            offlineLedgerNo,
            existingApp.id
          );
          appId = existingApp.id;
          currentModule = existingApp.current_module || 'account_period';
          newVersion = existingApp.version + 1;

          const irResult = db.prepare(`
            INSERT INTO import_records (
              batch_id, row_index, application_no, merchant_name, application_id,
              status, error_message, error_code, raw_data, source, offline_ledger_no,
              diff_result, is_exception_written, validation_summary
            ) VALUES (?, ?, ?, ?, ?, 'SUCCESS', NULL, NULL, ?, ?, ?, ?, 0, ?)
          `).run(
            batchId, rowIndex, applicationNo, item.merchant_name || null, appId,
            rawData, source, offlineLedgerNo, diffResult, validationSummary
          );
          const recordId = irResult.lastInsertRowid;

          db.prepare(`
            INSERT INTO processing_records (
              application_id, module_type, batch_id, import_record_id, action, action_text,
              handler, handler_role, remark, version
            ) VALUES (?, ?, ?, ?, 'BATCH_UPDATE', '批量更新', ?, ?, ?, ?)
          `).run(
            appId,
            currentModule,
            batchId,
            recordId,
            user.username,
            user.role,
            `批次${batchNo}更新${diffs.length > 0 ? '（差异字段:' + diffs.map(d => d.label).join('/') + '）' : ''}`,
            newVersion
          );

          db.prepare(`
            INSERT INTO audit_notes (application_id, batch_id, import_record_id, action, operator, operator_role, detail)
            VALUES (?, ?, ?, 'BATCH_UPDATE', ?, ?, ?)
          `).run(
            appId,
            batchId,
            recordId,
            user.username,
            user.role,
            `批次${batchNo}更新申请${diffs.length > 0 ? '，差异:' + diffs.map(d => `${d.label}(${d.old_value}→${d.new_value})`).join(';') : ''}`
          );
        } else {
          const appResult = db.prepare(`
            INSERT INTO credit_applications (
              application_no, merchant_name, credit_limit, account_period_days,
              status, status_text, created_by, created_by_role, import_batch_id,
              source, offline_ledger_no, current_module, current_handler_role
            ) VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '待确认', ?, ?, ?, ?, ?, 'account_period', 'credit_supervisor')
          `).run(
            applicationNo,
            item.merchant_name,
            item.credit_limit || 0,
            item.account_period_days || 0,
            user.username,
            user.role,
            batchId,
            source,
            offlineLedgerNo
          );
          appId = appResult.lastInsertRowid;

          const irResult = db.prepare(`
            INSERT INTO import_records (
              batch_id, row_index, application_no, merchant_name, application_id,
              status, error_message, error_code, raw_data, source, offline_ledger_no,
              diff_result, is_exception_written, validation_summary
            ) VALUES (?, ?, ?, ?, ?, 'SUCCESS', NULL, NULL, ?, ?, ?, NULL, 0, ?)
          `).run(
            batchId, rowIndex, applicationNo, item.merchant_name || null, appId,
            rawData, source, offlineLedgerNo, validationSummary
          );
          const recordId = irResult.lastInsertRowid;

          db.prepare(`
            INSERT INTO processing_records (
              application_id, module_type, batch_id, import_record_id, action, action_text,
              from_status, to_status, handler, handler_role, remark, version
            ) VALUES (?, ?, ?, ?, 'BATCH_IMPORT', '批量导入', 'DRAFT', 'PENDING_CONFIRMATION', ?, ?, ?, 1)
          `).run(
            appId,
            'account_period',
            batchId,
            recordId,
            user.username,
            user.role,
            `批次${batchNo}导入`,
            1
          );

          db.prepare(`
            INSERT INTO audit_notes (application_id, batch_id, import_record_id, action, operator, operator_role, detail)
            VALUES (?, ?, ?, 'BATCH_IMPORT', ?, ?, ?)
          `).run(
            appId,
            batchId,
            recordId,
            user.username,
            user.role,
            `批次${batchNo}导入申请，来源:${source}`
          );
        }

        successCount++;
        return {
          status: 'SUCCESS',
          errorMessage: null,
          errorCode: null,
          applicationNo,
          appId,
          diffResult,
          exceptionWritten: 0
        };
      });

      processed = processItem();
    } catch (e) {
      failCount++;
      const errorCode = e.code || 'UNKNOWN_ERROR';
      const errorMessage = e.message || '未知错误';
      let exceptionWritten = 0;
      let appId = e.relatedApp ? e.relatedApp.id : null;
      const valSummary = e._validationSummary || validationSummary;
      const finalAppNo = e._applicationNo || item.application_no || applicationNo;

      const failTx = db.transaction(() => {
        const irResult = db.prepare(`
          INSERT INTO import_records (
            batch_id, row_index, application_no, merchant_name, application_id,
            status, error_message, error_code, raw_data, source, offline_ledger_no,
            diff_result, is_exception_written, validation_summary
          ) VALUES (?, ?, ?, ?, ?, 'FAILED', ?, ?, ?, ?, ?, NULL, 0, ?)
        `).run(
          batchId, rowIndex, finalAppNo, item.merchant_name || null, appId,
          errorMessage, errorCode, rawData, source, offlineLedgerNo, valSummary
        );
        const recordId = irResult.lastInsertRowid;
        let written = 0;

        if (write_back_exceptions && e.relatedApp && e.relatedApp.status !== 'ABNORMAL' && e.relatedApp.status !== 'EFFECTIVE' && !e._skipExceptionWrite) {
          writeExceptionBackToQueue(
            e.relatedApp,
            errorCode,
            errorMessage,
            recordId,
            batchId,
            user.username,
            user.role
          );
          written = 1;
          db.prepare('UPDATE import_records SET is_exception_written = 1 WHERE id = ?').run(recordId);
        }

        db.prepare(`
          INSERT INTO audit_notes (batch_id, import_record_id, action, operator, operator_role, detail)
          VALUES (?, ?, 'IMPORT_EXCEPTION', ?, ?, ?)
        `).run(
          batchId,
          recordId,
          user.username,
          user.role,
          `第${rowIndex}行[${errorCode}]: ${errorMessage}${written ? '（已回写申请队列）' : ''}`
        );

        return { written, recordId };
      });

      try {
        const r = failTx();
        exceptionWritten = r.written;
        if (exceptionWritten) exceptionWrittenCount++;
      } catch (wbErr) {
        console.error('异常回写或审计记录失败:', wbErr);
      }

      processed = {
        status: 'FAILED',
        errorMessage,
        errorCode,
        applicationNo: finalAppNo,
        appId,
        diffResult: null,
        exceptionWritten
      };
    }

    results.push({
      row_index: rowIndex,
      application_no: processed.applicationNo || item.application_no || null,
      merchant_name: item.merchant_name || null,
      application_id: processed.appId,
      status: processed.status,
      error_message: processed.errorMessage,
      error_code: processed.errorCode,
      offline_ledger_no: offlineLedgerNo,
      source,
      exception_written: processed.exceptionWritten === 1,
      diff_result_parsed: processed.diffResult ? (() => { try { return JSON.parse(processed.diffResult); } catch { return null; } })() : null,
      validation_summary_parsed: (() => { try { return JSON.parse(validationSummary); } catch { return []; } })()
    });
  }

  db.prepare(`
    UPDATE import_batches
    SET success_count = ?, fail_count = ?, status = 'COMPLETED'
    WHERE id = ?
  `).run(successCount, failCount, batchId);

  db.prepare(`
    INSERT INTO audit_notes (batch_id, action, operator, operator_role, detail)
    VALUES (?, 'BATCH_IMPORT_COMPLETE', ?, ?, ?)
  `).run(
    batchId,
    user.username,
    user.role,
    `批次${batchNo}导入完成，总数${items.length}，成功${successCount}，失败${failCount}，异常回写${exceptionWrittenCount}`
  );

  const batch = db.prepare(`
    SELECT b.*,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND r.is_exception_written = 1) AS exception_written_count,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND (r.is_exception_written IS NULL OR r.is_exception_written = 0)) AS exception_pending_count
    FROM import_batches b WHERE id = ?
  `).get(batchId);

  res.json({
    batch,
    results,
    success_count: successCount,
    fail_count: failCount,
    exception_written_count: exceptionWrittenCount,
    total_count: items.length
  });
});

router.post('/:batchId/write-back-exceptions', authMiddleware, (req, res) => {
  const { batchId } = req.params;
  const user = req.user;

  const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);
  if (!batch) {
    return res.status(404).json({ error: '批次不存在', code: 'NOT_FOUND' });
  }

  if (user.role !== 'merchant_operations' && user.role !== 'credit_supervisor' && user.role !== 'platform_reviewer') {
    return res.status(403).json({ error: '无权限执行异常回写操作', code: 'PERMISSION_DENIED' });
  }

  const pendingRecords = db.prepare(`
    SELECT r.*
    FROM import_records r
    WHERE r.batch_id = ?
      AND r.status = 'FAILED'
      AND (r.is_exception_written IS NULL OR r.is_exception_written = 0)
      AND r.application_no IS NOT NULL
  `).all(batchId);

  let writtenCount = 0;
  let skippedCount = 0;
  const details = [];

  for (const record of pendingRecords) {
    const process = db.transaction(() => {
      const application = db.prepare(
        'SELECT * FROM credit_applications WHERE application_no = ?'
      ).get(record.application_no);

      if (!application) {
        return { written: false, skip_reason: '申请不存在，无法关联' };
      }
      if (application.status === 'ABNORMAL') {
        return { written: false, skip_reason: '已处于异常状态' };
      }
      if (application.status === 'EFFECTIVE' || application.status === 'REJECTED') {
        return { written: false, skip_reason: `终态(${getStatusText(application.status)})不处理` };
      }

      writeExceptionBackToQueue(
        application,
        record.error_code || 'IMPORT_ERROR',
        record.error_message || '批量导入失败',
        record.id,
        batchId,
        user.username,
        user.role
      );

      db.prepare('UPDATE import_records SET is_exception_written = 1 WHERE id = ?').run(record.id);

      return { written: true, skip_reason: null };
    });

    const result = process();
    if (result.written) {
      writtenCount++;
    } else {
      skippedCount++;
    }
    details.push({
      record_id: record.id,
      row_index: record.row_index,
      application_no: record.application_no,
      written: result.written,
      skip_reason: result.skip_reason
    });
  }

  db.prepare(`
    INSERT INTO audit_notes (batch_id, action, operator, operator_role, detail)
    VALUES (?, 'BATCH_WRITEBACK_EXCEPTIONS', ?, ?, ?)
  `).run(
    batchId,
    user.username,
    user.role,
    `批次${batch.batch_no}手动异常回写完成，回写${writtenCount}，跳过${skippedCount}`
  );

  res.json({
    written_count: writtenCount,
    skipped_count: skippedCount,
    details
  });
});

router.post('/:batchId/retry', authMiddleware, (req, res) => {
  const { batchId } = req.params;
  const user = req.user;
  const { write_back_exceptions = true } = req.body;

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
  let exceptionWrittenCount = 0;
  const results = [];

  for (const record of failedRecords) {
    const item = JSON.parse(record.raw_data || '{}');
    const preCheck = validateBatchItem(item, batch.source, batchId, user.username, user.role);
    const validationSummary = JSON.stringify(preCheck.allErrors);
    let applicationNo = preCheck.applicationNo || item.application_no || record.application_no || generateApplicationNo();

    let result;

    try {
      const process = db.transaction(() => {
        let appId = record.application_id;

        if (!preCheck.valid) {
          const fatal = preCheck.fatalErrors[0];
          throw Object.assign(
            new ValidationError(fatal.message, fatal.code),
            {
              relatedApp: fatal.relatedApp || null,
              _skipExceptionWrite: fatal.code === 'MISSING_MERCHANT_NAME',
              _validationSummary: validationSummary,
              _applicationNo: applicationNo
            }
          );
        }

        const existingApp = db.prepare(
          'SELECT id, import_batch_id, merchant_name, credit_limit, account_period_days, offline_ledger_no, status, status_text, current_module, version, source, previous_status, previous_module, current_handler_role FROM credit_applications WHERE application_no = ?'
        ).get(applicationNo);

        let currentModule = 'account_period';
        let newVersion = 1;
        let fromStatus = 'DRAFT';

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
          currentModule = existingApp.current_module || 'account_period';
          newVersion = existingApp.version + 1;
          fromStatus = existingApp.status;

          if (existingApp.status === 'ABNORMAL' && existingApp.previous_status) {
            const restoreStatus = existingApp.previous_status;
            const restoreModule = existingApp.previous_module || 'account_period';
            db.prepare(`
              UPDATE credit_applications
              SET status = ?,
                  status_text = ?,
                  current_module = ?,
                  previous_status = NULL,
                  previous_module = NULL,
                  current_handler_role = ?,
                  version = version + 1,
                  updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `).run(
              restoreStatus,
              getStatusText(restoreStatus),
              restoreModule,
              existingApp.current_handler_role || 'credit_supervisor',
              existingApp.id
            );
            newVersion = existingApp.version + 2;
          }
        } else {
          const appResult = db.prepare(`
            INSERT INTO credit_applications (
              application_no, merchant_name, credit_limit, account_period_days,
              status, status_text, created_by, created_by_role, import_batch_id,
              source, current_module, current_handler_role
            ) VALUES (?, ?, ?, ?, 'PENDING_CONFIRMATION', '待确认', ?, ?, ?, ?, 'account_period', 'credit_supervisor')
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
        }

        db.prepare(`
          UPDATE import_records
          SET status = 'SUCCESS', error_message = NULL, error_code = NULL,
              application_id = ?, is_exception_written = 0, validation_summary = ?
          WHERE id = ?
        `).run(appId, validationSummary, record.id);

        if (existingApp) {
          db.prepare(`
            UPDATE exception_reasons
            SET status = 'RESOLVED',
                resolved_at = CURRENT_TIMESTAMP,
                resolution_note = ?,
                resolved_by = ?
            WHERE application_id = ? AND batch_id = ? AND status = 'OPEN'
          `).run(
            `批次${batch.batch_no}重试成功，异常自动关闭`,
            user.username,
            existingApp.id,
            batchId
          );
        }

        db.prepare(`
          INSERT INTO processing_records (
            application_id, module_type, batch_id, import_record_id, action, action_text,
            from_status, to_status, handler, handler_role, remark, version
          ) VALUES (?, ?, ?, ?, 'BATCH_RETRY', '批量重试', ?, ?, ?, ?, ?, ?)
        `).run(
          appId,
          currentModule,
          batchId,
          record.id,
          fromStatus,
          existingApp && existingApp.status === 'ABNORMAL' && existingApp.previous_status ? existingApp.previous_status : 'PENDING_CONFIRMATION',
          user.username,
          user.role,
          `批次${batch.batch_no}重试成功`,
          newVersion
        );

        db.prepare(`
          INSERT INTO audit_notes (application_id, batch_id, import_record_id, action, operator, operator_role, detail)
          VALUES (?, ?, ?, 'BATCH_RETRY_SUCCESS', ?, ?, ?)
        `).run(
          appId,
          batchId,
          record.id,
          user.username,
          user.role,
          `批次${batch.batch_no}重试第${record.row_index}行成功`
        );

        return { retryOk: true, errorMsg: null, errCode: null, appId, exceptionWritten: 0 };
      });

      result = process();
    } catch (e) {
      let exceptionWritten = 0;
      const errCode = e.code || 'UNKNOWN_ERROR';
      const errorMsg = e.message;
      let appId = e.relatedApp ? e.relatedApp.id : null;
      const valSummary = e._validationSummary || validationSummary;

      const wbTx = db.transaction(() => {
        let written = 0;
        db.prepare(`
          UPDATE import_records SET error_message = ?, error_code = ?, validation_summary = ? WHERE id = ?
        `).run(`${errCode}: ${errorMsg}`, errCode, valSummary, record.id);

        if (write_back_exceptions && e.relatedApp && e.relatedApp.status !== 'ABNORMAL' && e.relatedApp.status !== 'EFFECTIVE' && !e._skipExceptionWrite) {
          writeExceptionBackToQueue(
            e.relatedApp, errCode, errorMsg, record.id, batchId, user.username, user.role
          );
          written = 1;
          db.prepare('UPDATE import_records SET is_exception_written = 1 WHERE id = ?').run(record.id);
        }

        db.prepare(`
          INSERT INTO audit_notes (batch_id, import_record_id, action, operator, operator_role, detail)
          VALUES (?, ?, 'RETRY_EXCEPTION', ?, ?, ?)
        `).run(
          batchId,
          record.id,
          user.username,
          user.role,
          `批次${batch.batch_no}重试第${record.row_index}行失败: [${errCode}] ${errorMsg}${written ? '（已回写申请队列）' : ''}`
        );

        return written;
      });

      try {
        exceptionWritten = wbTx();
      } catch (wbErr) {
        console.error('重试异常回写失败:', wbErr);
      }

      result = { retryOk: false, errorMsg, errCode, appId, exceptionWritten };
    }

    if (result.retryOk) {
      retrySuccessCount++;
    } else {
      retryFailCount++;
      if (result.exceptionWritten) exceptionWrittenCount++;
    }

    results.push({
      record_id: record.id,
      row_index: record.row_index,
      application_no: record.application_no,
      application_id: result.appId,
      status: result.retryOk ? 'SUCCESS' : 'FAILED',
      error_message: result.errorMsg,
      error_code: result.errCode,
      exception_written: result.exceptionWritten === 1
    });
  }

  const newSuccessCount = batch.success_count + retrySuccessCount;
  const newFailCount = batch.fail_count - retrySuccessCount;

  db.prepare(`
    UPDATE import_batches SET success_count = ?, fail_count = ? WHERE id = ?
  `).run(newSuccessCount, newFailCount, batchId);

  db.prepare(`
    INSERT INTO audit_notes (batch_id, action, operator, operator_role, detail)
    VALUES (?, 'BATCH_RETRY', ?, ?, ?)
  `).run(
    batchId,
    user.username,
    user.role,
    `批次${batch.batch_no}重试完成，重试成功${retrySuccessCount}，重试失败${retryFailCount}，异常回写${exceptionWrittenCount}`
  );

  const updatedBatch = db.prepare(`
    SELECT b.*,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND r.is_exception_written = 1) AS exception_written_count,
      (SELECT COUNT(*) FROM import_records r WHERE r.batch_id = b.id AND r.status = 'FAILED' AND (r.is_exception_written IS NULL OR r.is_exception_written = 0)) AS exception_pending_count
    FROM import_batches b WHERE id = ?
  `).get(batchId);

  res.json({
    batch: updatedBatch,
    results,
    retry_success_count: retrySuccessCount,
    retry_fail_count: retryFailCount,
    exception_written_count: exceptionWrittenCount
  });
});

module.exports = router;

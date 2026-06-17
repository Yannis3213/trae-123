const Router = require('koa-router');
const { db } = require('../db');
const { authMiddleware, roleMiddleware } = require('../auth');
const { parse } = require('csv-parse/sync');

const router = new Router({ prefix: '/api/import' });

function processImportRow(row, user, db, source = 'import') {
  const canAudit = ['operations_manager', 'admin'].includes(user.role);
  const canSync = user.role === 'admin';
  const prefix = source === 'retry-first' ? '首次重试' : source === 'retry' ? '重试' : '导入';

  if (!row.settlement_no) {
    throw { type: 'missing_field', message: '缺少结算单号' };
  }
  if (!row.carrier) {
    throw { type: 'missing_field', message: '缺少承运商' };
  }
  if (!row.vehicle_no) {
    throw { type: 'missing_field', message: '缺少车牌号' };
  }
  if (!row.driver) {
    throw { type: 'missing_field', message: '缺少司机' };
  }
  if (!row.total_amount || isNaN(Number(row.total_amount))) {
    throw { type: 'missing_field', message: '金额无效' };
  }

  const existing = db.prepare('SELECT * FROM freight_settlements WHERE settlement_no = ?').get(row.settlement_no);
  let action = '';
  let finalVersion = 1;
  let settlementId = null;

  if (existing) {
    settlementId = existing.id;
    if (existing.status === 'synced' || existing.status === 'archived') {
      throw { type: 'status_conflict', message: `状态冲突：${existing.status === 'synced' ? '已同步' : '已归档'}的结算单不能覆盖` };
    }

    if (row.action === 'audit' || row.audit === true) {
      if (!canAudit) {
        throw { type: 'unauthorized', message: '越权操作：当前角色无审核权限' };
      }
      if (existing.status !== 'pending_audit') {
        throw { type: 'status_conflict', message: '状态冲突：只有待审核状态可以审核' };
      }
      if (row.version && Number(row.version) !== existing.version) {
        throw { type: 'version_conflict', message: `旧版本：当前版本v${existing.version}，请刷新后重试` };
      }
      if (!existing.evidence && !row.evidence) {
        throw { type: 'missing_evidence', message: '缺证据：审核通过需要上传凭证' };
      }

      finalVersion = existing.version + 1;
      db.prepare(`
        UPDATE freight_settlements
        SET status = 'audited', evidence = COALESCE(?, evidence), version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE settlement_no = ?
      `).run(row.evidence || null, finalVersion, row.settlement_no);

      db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'audit', ?, ?, '${prefix}审核通过', ?, 'audited')`).run(
        existing.id, user.id, user.name, existing.status
      );

      const recon = db.prepare('SELECT * FROM reconciliations WHERE settlement_id = ? ORDER BY id DESC LIMIT 1').get(existing.id);
      if (!recon) {
        const reconNo = 'DZ' + Date.now().toString().slice(-8) + Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        db.prepare(`
          INSERT INTO reconciliations (reconciliation_no, settlement_id, status, evidence, confirmed_by, confirmed_at)
          VALUES (?, ?, 'pending_audit', ?, ?, CURRENT_TIMESTAMP)
        `).run(reconNo, existing.id, row.evidence || '', user.id);
      }

      action = 'audit';
    } else if (row.override === true || row.action === 'override') {
      if (row.version && Number(row.version) !== existing.version) {
        throw { type: 'version_conflict', message: `旧版本：当前版本v${existing.version}，请刷新后重试` };
      }

      finalVersion = existing.version + 1;
      db.prepare(`
        UPDATE freight_settlements
        SET carrier = ?, vehicle_no = ?, driver = ?, total_amount = ?,
            evidence = COALESCE(?, evidence), exception_reason = '', version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE settlement_no = ?
      `).run(row.carrier, row.vehicle_no, row.driver, Number(row.total_amount), row.evidence || null, finalVersion, row.settlement_no);

      db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'correction', ?, ?, '${prefix}覆盖补正', ?, ?)`).run(
        existing.id, user.id, user.name, existing.status, existing.status
      );
      action = 'override';
    } else {
      throw { type: 'conflict', message: '结算单号已存在，请指定覆盖或审核操作' };
    }
  } else {
    if (row.action === 'audit' || row.audit === true) {
      if (!canAudit) {
        throw { type: 'unauthorized', message: '越权操作：当前角色无审核权限，新单只能创建' };
      }
      if (!row.evidence) {
        throw { type: 'missing_evidence', message: '缺证据：审核通过需要上传凭证' };
      }
    }

    if (row.action === 'sync' || row.sync === true) {
      if (!canSync) {
        throw { type: 'unauthorized', message: '越权操作：只有管理员可以同步' };
      }
    }

    const initialStatus = (row.action === 'audit' || row.audit === true) ? 'audited' : 'pending_audit';
    const result = db.prepare(`
      INSERT INTO freight_settlements (settlement_no, carrier, vehicle_no, driver, total_amount, evidence, status, version, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(row.settlement_no, row.carrier, row.vehicle_no, row.driver, Number(row.total_amount), row.evidence || '', initialStatus, user.id);
    settlementId = result.lastInsertRowid;

    db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, ?, ?, ?, ?, NULL, ?)`).run(
      settlementId,
      initialStatus === 'audited' ? 'audit' : 'create',
      user.id, user.name,
      initialStatus === 'audited' ? `${prefix}创建并审核` : `${prefix}创建`,
      initialStatus
    );

    if (initialStatus === 'audited') {
      const reconNo = 'DZ' + Date.now().toString().slice(-8) + Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      db.prepare(`
        INSERT INTO reconciliations (reconciliation_no, settlement_id, status, evidence, confirmed_by, confirmed_at)
        VALUES (?, ?, 'pending_audit', ?, ?, CURRENT_TIMESTAMP)
      `).run(reconNo, settlementId, row.evidence || '', user.id);
    }

    finalVersion = 1;
    action = initialStatus === 'audited' ? 'audit_new' : 'new';
  }

  return { action, version: finalVersion, settlement_id: settlementId };
}

router.get('/records', authMiddleware, async (ctx) => {
  const { page = 1, pageSize = 10 } = ctx.query;
  const offset = (page - 1) * pageSize;

  const total = db.prepare('SELECT COUNT(*) as cnt FROM import_records').get().cnt;
  const list = db.prepare(`
    SELECT ir.*, u.name as importer_name
    FROM import_records ir
    LEFT JOIN users u ON ir.imported_by = u.id
    ORDER BY ir.created_at DESC
    LIMIT ? OFFSET ?
  `).all(Number(pageSize), offset);

  ctx.body = { list, total, page: Number(page), pageSize: Number(pageSize) };
});

router.get('/records/:id/errors', authMiddleware, async (ctx) => {
  const errors = db.prepare(`
    SELECT ie.*, u.name as retry_operator_name
    FROM import_errors ie
    LEFT JOIN users u ON ie.retry_operator_id = u.id
    WHERE ie.import_record_id = ?
    ORDER BY ie.row_no ASC, ie.created_at ASC
  `).all(ctx.params.id);

  const errorMap = {};
  errors.forEach(e => {
    if (e.retry_of) {
      if (!errorMap[e.retry_of]) errorMap[e.retry_of] = [];
      errorMap[e.retry_of].push(e);
    }
  });

  const result = errors.filter(e => !e.retry_of).map(e => ({
    ...e,
    retry_history: errorMap[e.id] || []
  }));

  ctx.body = result;
});

router.post('/retry/:errorId', authMiddleware, roleMiddleware('dispatch_supervisor', 'customer_service', 'operations_manager', 'admin'), async (ctx) => {
  const originalError = db.prepare('SELECT * FROM import_errors WHERE id = ?').get(ctx.params.errorId);
  if (!originalError) {
    ctx.status = 404;
    ctx.body = { error: '错误记录不存在' };
    return;
  }

  let rawData;
  try {
    rawData = JSON.parse(originalError.raw_data || '{}');
  } catch (e) {
    rawData = {};
  }

  const body = ctx.request.body || {};
  const row = {
    settlement_no: rawData.settlement_no,
    carrier: body.carrier || rawData.carrier,
    vehicle_no: body.vehicle_no || rawData.vehicle_no,
    driver: body.driver || rawData.driver,
    total_amount: body.total_amount !== undefined ? body.total_amount : rawData.total_amount,
    evidence: body.evidence !== undefined ? body.evidence : rawData.evidence,
    version: body.version !== undefined ? body.version : rawData.version,
    action: body.action || rawData.action || 'override'
  };

  const user = ctx.state.user;
  const retryNote = body.note || '';
  const isAlreadySuccess = originalError.is_retried === 1;

  if (isAlreadySuccess) {
    const retryAction = rawData.action || 'override';
    const retryVersion = Number(rawData.version || 1) + 1;

    db.prepare(`
      INSERT INTO import_errors (
        import_record_id, row_no, settlement_no, error_type, error_message, raw_data,
        is_retried, retry_of, retry_operator_id, retry_operator_name, retry_result, retry_note, retried_at
      ) VALUES (?, ?, ?, 'retry_success', '幂等：已成功重试过，未执行实际操作', ?, 1, ?, ?, ?, 'success', ?, CURRENT_TIMESTAMP)
    `).run(
      originalError.import_record_id, originalError.row_no, row.settlement_no || '',
      JSON.stringify(row),
      originalError.id,
      user.id, user.name,
      retryNote || '（幂等：重复提交，仅保留审计痕迹'
    );

    ctx.body = {
      success: true,
      newErrorId: null,
      action: retryAction,
      version: retryVersion,
      idempotent: true,
      noop: true
    };
    return;
  }

  const canAudit = ['operations_manager', 'admin'].includes(user.role);
  if ((row.action === 'audit' || row.audit === true) && !canAudit) {
    db.prepare(`
      INSERT INTO import_errors (
        import_record_id, row_no, settlement_no, error_type, error_message, raw_data,
        is_retried, retry_of, retry_operator_id, retry_operator_name, retry_result, retry_note, retried_at
      ) VALUES (?, ?, ?, 'unauthorized', '越权操作：当前角色无审核权限', ?, 0, ?, ?, ?, 'fail', ?, CURRENT_TIMESTAMP)
    `).run(
      originalError.import_record_id, originalError.row_no, row.settlement_no || '',
      JSON.stringify(row),
      originalError.id,
      user.id, user.name,
      retryNote
    );
    ctx.status = 400;
    ctx.body = {
      success: false,
      error_type: 'unauthorized',
      error_message: '越权操作：当前角色无审核权限',
      idempotent: true
    };
    return;
  }

  try {
    const result = processImportRow(row, user, db, 'retry-first');

    db.prepare('UPDATE import_errors SET is_retried = 1 WHERE id = ?').run(ctx.params.errorId);
    db.prepare('UPDATE import_records SET success_count = success_count + 1, fail_count = fail_count - 1 WHERE id = ?').run(originalError.import_record_id);

    const newErrorId = db.prepare(`
      INSERT INTO import_errors (
        import_record_id, row_no, settlement_no, error_type, error_message, raw_data,
        is_retried, retry_of, retry_operator_id, retry_operator_name, retry_result, retry_note, retried_at
      ) VALUES (?, ?, ?, 'retry_success', '重试成功（首次）', ?, 1, ?, ?, ?, 'success', ?, CURRENT_TIMESTAMP)
    `).run(
      originalError.import_record_id, originalError.row_no, row.settlement_no,
      JSON.stringify(row),
      originalError.id,
      user.id, user.name,
      retryNote
    ).lastInsertRowid;

    ctx.body = {
      success: true,
      newErrorId,
      action: result.action,
      version: result.version,
      idempotent: false
    };
  } catch (err) {
    const errorType = err.type || 'unknown';
    const errorMessage = err.message || '未知错误';

    db.prepare(`
      INSERT INTO import_errors (
        import_record_id, row_no, settlement_no, error_type, error_message, raw_data,
        is_retried, retry_of, retry_operator_id, retry_operator_name, retry_result, retry_note, retried_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'fail', ?, CURRENT_TIMESTAMP)
    `).run(
      originalError.import_record_id, originalError.row_no, row.settlement_no || '',
      errorType, errorMessage,
      JSON.stringify(row),
      originalError.id,
      user.id, user.name,
      retryNote
    );

    ctx.status = 400;
    ctx.body = {
      success: false,
      error_type: errorType,
      error_message: errorMessage
    };
  }
});

router.post('/settlements', authMiddleware, roleMiddleware('dispatch_supervisor', 'customer_service', 'admin'), async (ctx) => {
  const { data, filename } = ctx.request.body;
  const user = ctx.state.user;
  const batchNo = 'IMP' + Date.now().toString().slice(-8);

  const importRecord = db.prepare(`
    INSERT INTO import_records (batch_no, filename, total_count, success_count, fail_count, status, imported_by)
    VALUES (?, ?, ?, 0, 0, 'completed', ?)
  `).run(batchNo, filename || 'manual_import', data.length, user.id);

  const recordId = importRecord.lastInsertRowid;
  let successCount = 0;
  let failCount = 0;
  let results = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const rowNo = i + 1;
    let resultRow = {
      rowNo,
      settlement_no: row.settlement_no || '',
      carrier: row.carrier || '',
      vehicle_no: row.vehicle_no || '',
      driver: row.driver || '',
      total_amount: row.total_amount || '',
      evidence: row.evidence || '',
      version: row.version || '',
      action: row.action || (row.override ? 'override' : 'new'),
      success: false,
      error_type: '',
      error_message: ''
    };

    try {
      const result = processImportRow(row, user, db, 'import');
      successCount++;
      resultRow.success = true;
      resultRow.action = result.action;
      resultRow.version = result.version;
      results.push(resultRow);
    } catch (err) {
      failCount++;
      const errorType = err.type || 'unknown';
      const errorMessage = err.message || '未知错误';

      db.prepare(`
        INSERT INTO import_errors (import_record_id, row_no, settlement_no, error_type, error_message, raw_data)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(recordId, rowNo, row.settlement_no || '', errorType, errorMessage, JSON.stringify(row));

      resultRow.error_type = errorType;
      resultRow.error_message = errorMessage;
      results.push(resultRow);
    }
  }

  db.prepare('UPDATE import_records SET success_count = ?, fail_count = ? WHERE id = ?').run(successCount, failCount, recordId);

  ctx.body = {
    success: true,
    recordId,
    batchNo,
    total: data.length,
    successCount,
    failCount,
    results
  };
});

module.exports = router;

import { Hono } from 'hono';
import { v4 as uuidv4 } from 'uuid';
import XLSX from 'xlsx';
import { getDb } from '../db/schema.js';
import { allRoles, specialistOnly, getCurrentUser } from '../middleware/auth.js';
import { preProcessValidation, getMissingEvidence } from '../middleware/validation.js';
import { logAudit, addProcessingRecord, addExceptionRecord, updateClaimStatus } from '../utils/audit.js';
import { ROLES, REQUIRED_EVIDENCE } from '../config.js';

const app = new Hono();

app.post('/import', specialistOnly, async (c) => {
  const user = c.get('currentUser');
  const db = getDb();

  const formData = await c.req.parseBody();
  const file = formData.file;

  if (!file) {
    return c.json({ error: '请选择要导入的文件' }, 400);
  }

  let workbook;
  try {
    const arrayBuffer = await file.arrayBuffer();
    workbook = XLSX.read(arrayBuffer);
  } catch (e) {
    return c.json({ error: '文件解析失败，请检查文件格式' }, 400);
  }

  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet);

  if (rows.length === 0) {
    return c.json({ error: '文件中没有数据' }, 400);
  }

  const batchNo = 'BATCH' + Date.now().toString().slice(-8);

  db.exec('BEGIN TRANSACTION');

  try {
    const batchResult = db.prepare(`
      INSERT INTO import_batches (batch_no, filename, source, imported_by, total_count, offline_ledger_ref)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      batchNo,
      file.name || 'import.xlsx',
      formData.source || '离线台账导入',
      user.id,
      rows.length,
      formData.offline_ledger_ref || null
    );
    const batchId = batchResult.lastInsertRowid;

    let successCount = 0;
    let failCount = 0;
    const results = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      try {
        const {
          claim_no, company_name, policy_type, claim_amount,
          offline_ledger_no, source, due_date, data_diff
        } = row;

        if (!company_name || !policy_type || !claim_amount) {
          throw new Error(`第${rowNum}行: 缺少必填字段`);
        }

        if (claim_no) {
          const existing = db.prepare('SELECT id FROM policy_claims WHERE claim_no = ?').get(claim_no);
          if (existing) {
            throw new Error(`第${rowNum}行: 政策兑现单号 ${claim_no} 已存在，重复回填被拦截`);
          }
        }

        if (offline_ledger_no) {
          const existing = db.prepare('SELECT id FROM policy_claims WHERE offline_ledger_no = ?').get(offline_ledger_no);
          if (existing) {
            throw new Error(`第${rowNum}行: 离线台账号 ${offline_ledger_no} 已存在，线上线下冲突`);
          }
        }

        const finalClaimNo = claim_no || ('ZC-' + new Date().getFullYear() + '-' + String(Date.now() + i).slice(-4));

        const claimResult = db.prepare(`
          INSERT INTO policy_claims (
            claim_no, company_name, policy_type, claim_amount, status, current_module,
            current_handler, batch_id, offline_ledger_no, source, data_diff, due_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          finalClaimNo, company_name, policy_type, Number(claim_amount),
          '待分派', '政策兑现单登记', user.id, batchId,
          offline_ledger_no || null, source || '批量导入',
          data_diff ? JSON.stringify(data_diff) : null,
          due_date || null
        );

        const claimId = claimResult.lastInsertRowid;

        addProcessingRecord({
          claim_id: claimId,
          module: '政策兑现单登记',
          handler_id: user.id,
          handler_name: user.name,
          handler_role: user.role,
          action: '批量导入创建',
          from_status: '待分派',
          to_status: '待分派',
          opinion: `从批次 ${batchNo} 导入，行号 ${rowNum}`,
          has_evidence: 0,
          version: 1
        });

        logAudit(claimId, user, '批量导入创建', '政策兑现单登记', null, { finalClaimNo, company_name }, batchNo);

        successCount++;
        results.push({
          row: rowNum,
          claim_no: finalClaimNo,
          success: true,
          message: '导入成功'
        });

      } catch (e) {
        failCount++;
        results.push({
          row: rowNum,
          success: false,
          reason: e.message
        });
      }
    }

    db.prepare(`
      UPDATE import_batches SET success_count = ?, fail_count = ? WHERE id = ?
    `).run(successCount, failCount, batchId);

    logAudit(null, user, '批量导入完成', '批量导入', null, { batchNo, total: rows.length, successCount, failCount }, batchNo);

    db.exec('COMMIT');

    return c.json({
      batch_no: batchNo,
      total: rows.length,
      success_count: successCount,
      fail_count: failCount,
      results
    });

  } catch (e) {
    db.exec('ROLLBACK');
    return c.json({ error: '导入失败: ' + e.message }, 500);
  }
});

app.post('/process', allRoles, async (c) => {
  const user = c.get('currentUser');
  const data = await c.req.json();
  const { claim_ids, action, toStatus, opinion, remark, return_reason, correction_reason } = data;
  const db = getDb();

  if (!claim_ids || !Array.isArray(claim_ids) || claim_ids.length === 0) {
    return c.json({ error: '请选择要处理的政策兑现单' }, 400);
  }

  if (!action) {
    return c.json({ error: '请指定操作类型' }, 400);
  }

  const batchOperationId = 'BATCH-OP-' + Date.now().toString().slice(-8);
  const results = [];

  db.exec('BEGIN TRANSACTION');

  try {
    for (const claimId of claim_ids) {
      try {
        const claim = db.prepare('SELECT * FROM policy_claims WHERE id = ?').get(claimId);
        if (!claim) {
          throw new Error('政策兑现单不存在');
        }

        if (claim.exception_reason && action !== 'correction') {
          throw new Error(`存在异常: ${claim.exception_reason}`);
        }

        if (user.role === ROLES.SPECIALIST && claim.status !== '待分派' && action !== 'correction') {
          throw new Error('招商专员只能处理"待分派"状态的单据');
        }

        if (user.role === ROLES.SUPERVISOR && (claim.status !== '已转办' || claim.current_module !== '材料核验')) {
          throw new Error('招商主管只能处理"材料核验"模块的"已转办"单据');
        }

        if (user.role === ROLES.DIRECTOR && (claim.status !== '已转办' || claim.current_module !== '政策兑现')) {
          throw new Error('园区负责人只能处理"政策兑现"模块的"已转办"单据');
        }

        const missingEvidence = getMissingEvidence(claim.id, claim.current_module);
        if (action !== 'correction' && action !== 'return' && missingEvidence.length > 0) {
          throw new Error(`缺少必填证据: ${missingEvidence.join(', ')}`);
        }

        if (toStatus === '退回补正' || action === 'return') {
          if (!return_reason) {
            throw new Error('退回操作必须填写退回意见');
          }
        }

        let newStatus = toStatus;
        let newModule = claim.current_module;
        let newHandler = claim.current_handler;
        let previousHandler = user.id;
        let previousOpinion = opinion || claim.previous_opinion;
        let previousRemark = remark || claim.previous_remark;
        let exceptionReason = claim.exception_reason;
        let exceptionType = claim.exception_type;

        if (action === 'correction') {
          newStatus = '待分派';
          newModule = '政策兑现单登记';
          newHandler = getRoleHandlerId(ROLES.SPECIALIST);
          exceptionReason = null;
          exceptionType = null;
        } else if (toStatus === '退回补正' || action === 'return') {
          newStatus = '退回补正';
          newHandler = claim.previous_handler || getRoleHandlerId(ROLES.SPECIALIST);
          exceptionReason = return_reason;
          exceptionType = '退回补正';
          addExceptionRecord(claim.id, '退回补正', return_reason, user.id);
        } else if (action === 'process') {
          if (user.role === ROLES.SPECIALIST) {
            newStatus = '已转办';
            newModule = '材料核验';
            newHandler = getRoleHandlerId(ROLES.SUPERVISOR);
          } else if (user.role === ROLES.SUPERVISOR) {
            newStatus = '已转办';
            newModule = '政策兑现';
            newHandler = getRoleHandlerId(ROLES.DIRECTOR);
          } else if (user.role === ROLES.DIRECTOR) {
            newStatus = '已回访';
            newHandler = null;
            exceptionReason = null;
            exceptionType = null;
          }
        }

        addProcessingRecord({
          claim_id: claim.id,
          module: claim.current_module,
          handler_id: user.id,
          handler_name: user.name,
          handler_role: user.role,
          action: `批量${action}`,
          from_status: claim.status,
          to_status: newStatus,
          opinion,
          remark,
          correction_reason,
          return_reason,
          has_evidence: missingEvidence.length === 0 ? 1 : 0,
          evidence_missing: missingEvidence,
          version: claim.version
        });

        updateClaimStatus(
          claim.id, newStatus, newModule, newHandler,
          previousHandler, previousOpinion, previousRemark,
          exceptionReason, exceptionType
        );

        logAudit(claim.id, user, `批量${action}`, claim.current_module, claim.status, newStatus, batchOperationId);

        db.prepare(`
          INSERT INTO batch_operation_results (
            batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          batchOperationId, claim.id, claim.claim_no, 1, null, action, user.id
        );

        results.push({
          claim_id: claim.id,
          claim_no: claim.claim_no,
          success: true,
          message: `${action}成功`
        });

      } catch (e) {
        db.prepare(`
          INSERT INTO batch_operation_results (
            batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          batchOperationId, claimId,
          db.prepare('SELECT claim_no FROM policy_claims WHERE id = ?').get(claimId)?.claim_no || 'UNKNOWN',
          0, e.message, action, user.id
        );

        results.push({
          claim_id: claimId,
          claim_no: db.prepare('SELECT claim_no FROM policy_claims WHERE id = ?').get(claimId)?.claim_no || 'UNKNOWN',
          success: false,
          reason: e.message
        });
      }
    }

    db.exec('COMMIT');

    const successCount = results.filter(r => r.success).length;
    const failCount = results.filter(r => !r.success).length;

    logAudit(null, user, '批量操作完成', '批量处理', null, {
      batchOperationId,
      action,
      total: claim_ids.length,
      successCount,
      failCount
    }, batchOperationId);

    return c.json({
      batch_operation_id: batchOperationId,
      total: claim_ids.length,
      success_count: successCount,
      fail_count: failCount,
      results
    });

  } catch (e) {
    db.exec('ROLLBACK');
    return c.json({ error: '批量处理失败: ' + e.message }, 500);
  }
});

app.get('/results/:batchOperationId', allRoles, async (c) => {
  const { batchOperationId } = c.req.param();
  const db = getDb();

  const results = db.prepare(`
    SELECT bor.*, pc.company_name, pc.status, u.name as operator_name
    FROM batch_operation_results bor
    LEFT JOIN policy_claims pc ON bor.claim_id = pc.id
    LEFT JOIN users u ON bor.operator_id = u.id
    WHERE bor.batch_operation_id = ?
    ORDER BY bor.created_at DESC
  `).all(batchOperationId);

  if (results.length === 0) {
    return c.json({ error: '批量操作结果不存在' }, 404);
  }

  const summary = db.prepare(`
    SELECT
      operation_type,
      COUNT(*) as total,
      SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as success_count,
      SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as fail_count,
      MAX(created_at) as created_at
    FROM batch_operation_results
    WHERE batch_operation_id = ?
    GROUP BY operation_type
  `).get(batchOperationId);

  return c.json({
    batch_operation_id: batchOperationId,
    summary,
    results
  });
});

app.post('/results/:batchOperationId/retry', allRoles, async (c) => {
  const user = c.get('currentUser');
  const { batchOperationId } = c.req.param();
  const data = await c.req.json();
  const { claim_ids } = data;
  const db = getDb();

  const failedResults = db.prepare(`
    SELECT * FROM batch_operation_results
    WHERE batch_operation_id = ? AND success = 0
    ${claim_ids ? 'AND claim_id IN (' + claim_ids.map(() => '?').join(',') + ')' : ''}
  `).all(...(claim_ids || []));

  if (failedResults.length === 0) {
    return c.json({ message: '没有需要重试的失败记录' }, 400);
  }

  const retryBatchId = batchOperationId + '-RETRY-' + Date.now();
  const results = [];

  for (const failed of failedResults) {
    try {
      const result = await processSingleClaim(failed.claim_id, failed.operation_type, {}, user, db);

      db.prepare(`
        UPDATE batch_operation_results
        SET success = 1, reason = NULL, retry_count = retry_count + 1
        WHERE id = ?
      `).run(failed.id);

      db.prepare(`
        INSERT INTO batch_operation_results (
          batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id, retry_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        retryBatchId, failed.claim_id, failed.claim_no, 1, '重试成功', failed.operation_type, user.id, failed.retry_count + 1
      );

      results.push({
        ...failed,
        retry_success: true,
        retry_count: failed.retry_count + 1
      });
    } catch (e) {
      db.prepare(`
        UPDATE batch_operation_results
        SET reason = ?, retry_count = retry_count + 1
        WHERE id = ?
      `).run(e.message, failed.id);

      db.prepare(`
        INSERT INTO batch_operation_results (
          batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id, retry_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        retryBatchId, failed.claim_id, failed.claim_no, 0, e.message, failed.operation_type, user.id, failed.retry_count + 1
      );

      results.push({
        ...failed,
        retry_success: false,
        retry_reason: e.message,
        retry_count: failed.retry_count + 1
      });
    }
  }

  logAudit(null, user, '批量重试完成', '批量处理', null, {
    retryBatchId,
    originalBatchId: batchOperationId,
    total: results.length,
    success_count: results.filter(r => r.retry_success).length,
    fail_count: results.filter(r => !r.retry_success).length
  }, retryBatchId);

  return c.json({
    retry_batch_id: retryBatchId,
    total: results.length,
    success_count: results.filter(r => r.retry_success).length,
    fail_count: results.filter(r => !r.retry_success).length,
    results
  });
});

app.get('/batches', allRoles, async (c) => {
  const db = getDb();
  const batches = db.prepare(`
    SELECT b.*, u.name as imported_by_name
    FROM import_batches b
    LEFT JOIN users u ON b.imported_by = u.id
    ORDER BY b.created_at DESC
    LIMIT 50
  `).all();
  return c.json(batches);
});

app.get('/batches/:batchId/claims', allRoles, async (c) => {
  const { batchId } = c.req.param();
  const db = getDb();
  const claims = db.prepare(`
    SELECT pc.*, u.name as handler_name
    FROM policy_claims pc
    LEFT JOIN users u ON pc.current_handler = u.id
    WHERE pc.batch_id = ?
    ORDER BY pc.created_at DESC
  `).all(batchId);
  return c.json(claims);
});

async function processSingleClaim(claimId, action, data, user, db) {
  const claim = db.prepare('SELECT * FROM policy_claims WHERE id = ?').get(claimId);
  if (!claim) throw new Error('政策兑现单不存在');

  const missingEvidence = getMissingEvidence(claim.id, claim.current_module);
  if (missingEvidence.length > 0 && action !== 'correction' && action !== 'return') {
    throw new Error(`缺少必填证据: ${missingEvidence.join(', ')}`);
  }

  return { success: true };
}

function getRoleHandlerId(role) {
  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE role = ? ORDER BY id LIMIT 1').get(role);
  return user ? user.id : null;
}

export default app;

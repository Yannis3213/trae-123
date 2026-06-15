import { Hono } from 'hono';
import xlsx from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/schema.js';
import { allRoles, specialistOnly, getCurrentUser } from '../middleware/auth.js';
import { getMissingEvidence } from '../middleware/validation.js';
import { logAudit, addProcessingRecord, addExceptionRecord, updateClaimStatus } from '../utils/audit.js';
import { ROLES, REQUIRED_EVIDENCE, MODULE_FLOW } from '../config.js';

const app = new Hono();

function processSingleClaim(db, user, claimId, action, opinion, remark, return_reason, correction_reason, batchOperationId, submittedVersion) {
  const claim = db.prepare(`
    SELECT pc.*, u.name as handler_name, u2.name as previous_handler_name
    FROM policy_claims pc
    LEFT JOIN users u ON pc.current_handler = u.id
    LEFT JOIN users u2 ON pc.previous_handler = u2.id
    WHERE pc.id = ?
  `).get(claimId);

  if (!claim) {
    throw new Error('政策兑现单不存在');
  }

  if (submittedVersion !== undefined && submittedVersion !== null && Number(submittedVersion) !== Number(claim.version)) {
    throw new Error('版本冲突：单据已被他人更新，请刷新后重试');
  }

  if (claim.status === '已回访') {
    throw new Error('单据已完成，无法再操作');
  }

  if (action !== 'correction' && action !== 'return' && claim.exception_reason && claim.exception_type) {
    throw new Error(`存在未处理异常: ${claim.exception_reason}`);
  }

  if (action === 'correction') {
    if (claim.status !== '退回补正' && claim.status !== '待分派') {
      throw new Error(`状态${claim.status}的单据不能补正`);
    }
    if (user.role !== ROLES.SPECIALIST) {
      throw new Error('只有招商专员可以执行补正操作');
    }
    if (!correction_reason) {
      throw new Error('补正操作必须填写补正原因');
    }
  }

  if (action === 'return') {
    if (claim.status === '退回补正' || claim.status === '已回访') {
      throw new Error(`状态${claim.status}的单据不能退回`);
    }
    if (user.role === ROLES.SPECIALIST) {
      throw new Error('招商专员不能执行退回操作');
    }
    if (!return_reason) {
      throw new Error('退回操作必须填写退回意见');
    }
  }

  if (action === 'process') {
    if (user.role === ROLES.SPECIALIST) {
      if (claim.status !== '待分派') {
        throw new Error('招商专员只能处理"待分派"状态的单据');
      }
      if (claim.current_handler && claim.current_handler !== user.id) {
        throw new Error('当前处理人不匹配，越权操作被拦截');
      }
    } else if (user.role === ROLES.SUPERVISOR) {
      if (claim.status !== '已转办' || claim.current_module !== '材料核验') {
        throw new Error('招商主管只能处理"材料核验"模块的"已转办"单据');
      }
      if (claim.current_handler && claim.current_handler !== user.id) {
        throw new Error('当前处理人不匹配，越权操作被拦截');
      }
    } else if (user.role === ROLES.DIRECTOR) {
      if (claim.status !== '已转办' || claim.current_module !== '政策兑现') {
        throw new Error('园区负责人只能处理"政策兑现"模块的"已转办"单据');
      }
      if (claim.current_handler && claim.current_handler !== user.id) {
        throw new Error('当前处理人不匹配，越权操作被拦截');
      }
    }

    const checkModule = user.role === ROLES.SPECIALIST 
      ? MODULE_FLOW[claim.current_module] 
      : claim.current_module;
    const missingEvidence = getMissingEvidence(claim.id, checkModule || claim.current_module);
    
    if (missingEvidence.length > 0) {
      throw new Error(`缺少必填证据: ${missingEvidence.join('、')}`);
    }
  }

  const currentMissing = getMissingEvidence(claim.id, claim.current_module);
  const hasAllEvidence = currentMissing.length === 0;

  let newStatus = claim.status;
  let newModule = claim.current_module;
  let newHandler = claim.current_handler;
  let newPreviousHandler = claim.previous_handler;
  let newPreviousOpinion = claim.previous_opinion;
  let newPreviousRemark = claim.previous_remark;
  let newExceptionReason = claim.exception_reason;
  let newExceptionType = claim.exception_type;
  let actionName = action;

  if (action === 'correction') {
    newStatus = '待分派';
    newModule = '政策兑现单登记';
    newHandler = user.id;
    newPreviousHandler = claim.current_handler;
    newPreviousOpinion = opinion || claim.previous_opinion;
    newPreviousRemark = remark || claim.previous_remark;
    newExceptionReason = hasAllEvidence ? null : '缺材料: ' + currentMissing.join('、');
    newExceptionType = hasAllEvidence ? null : '缺材料';
    actionName = '批量补正';

    if (!hasAllEvidence) {
      const existingExc = db.prepare(`
        SELECT id FROM exception_records 
        WHERE claim_id = ? AND exception_type = '缺材料' AND resolved = 0
      `).get(claim.id);
      if (!existingExc) {
        addExceptionRecord(claim.id, '缺材料', newExceptionReason, user.id);
      }
    } else {
      db.prepare(`
        UPDATE exception_records 
        SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
        WHERE claim_id = ? AND exception_type = '缺材料' AND resolved = 0
      `).run(user.id, claim.id);
    }

    db.prepare(`
      UPDATE exception_records 
      SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
      WHERE claim_id = ? AND resolved = 0 AND exception_type = '退回补正'
    `).run(user.id, claim.id);

  } else if (action === 'return') {
    newStatus = '退回补正';
    newHandler = getRoleHandlerId(ROLES.SPECIALIST);
    newPreviousHandler = user.id;
    newPreviousOpinion = opinion || null;
    newPreviousRemark = remark || null;
    newExceptionReason = return_reason || '退回补正';
    newExceptionType = '退回补正';
    actionName = '批量退回补正';

    addExceptionRecord(claim.id, '退回补正', return_reason, user.id);

  } else if (action === 'process') {
    if (user.role === ROLES.SPECIALIST && claim.status === '待分派') {
      newStatus = '已转办';
      newModule = MODULE_FLOW[claim.current_module] || claim.current_module;
      newHandler = getRoleHandlerId(ROLES.SUPERVISOR);
      newPreviousHandler = user.id;
      newPreviousOpinion = opinion || null;
      newPreviousRemark = remark || null;
      actionName = '批量转办';

    } else if (user.role === ROLES.SUPERVISOR && claim.status === '已转办' && claim.current_module === '材料核验') {
      newStatus = '已转办';
      newModule = '政策兑现';
      newHandler = getRoleHandlerId(ROLES.DIRECTOR);
      newPreviousHandler = user.id;
      newPreviousOpinion = opinion || null;
      newPreviousRemark = remark || null;
      actionName = '批量材料核验通过';

    } else if (user.role === ROLES.DIRECTOR && claim.status === '已转办' && claim.current_module === '政策兑现') {
      newStatus = '已回访';
      newModule = '政策兑现';
      newHandler = null;
      newPreviousHandler = user.id;
      newPreviousOpinion = opinion || null;
      newPreviousRemark = remark || null;
      newExceptionReason = null;
      newExceptionType = null;
      actionName = '批量政策兑现完成';

      db.prepare(`
        UPDATE exception_records 
        SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
        WHERE claim_id = ? AND resolved = 0
      `).run(user.id, claim.id);
    }
  }

  addProcessingRecord({
    claim_id: claim.id,
    module: claim.current_module,
    handler_id: user.id,
    handler_name: user.name,
    handler_role: user.role,
    action: actionName,
    from_status: claim.status,
    to_status: newStatus,
    opinion: opinion || null,
    remark: remark || null,
    correction_reason: correction_reason || null,
    return_reason: return_reason || null,
    has_evidence: hasAllEvidence ? 1 : 0,
    evidence_missing: currentMissing,
    version: claim.version
  });

  logAudit(claim.id, user, actionName, claim.current_module, claim.status, newStatus, batchOperationId);

  updateClaimStatus(
    claim.id, newStatus, newModule, newHandler,
    newPreviousHandler, newPreviousOpinion, newPreviousRemark,
    newExceptionReason, newExceptionType
  );

  db.prepare(`
    INSERT INTO batch_operation_results (
      batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    batchOperationId, claim.id, claim.claim_no, 1, null, action, user.id
  );

  return {
    claim_id: claim.id,
    claim_no: claim.claim_no,
    success: true,
    message: `${actionName}成功`,
    newStatus,
    newModule
  };
}

app.post('/import', specialistOnly, async (c) => {
  const user = c.get('currentUser');
  const db = getDb();

  const body = await c.req.parseBody();
  const file = body.file;

  if (!file) {
    return c.json({ error: '请上传 Excel 文件' }, 400);
  }

  try {
    let rows = [];
    if (body.data && Array.isArray(body.data)) {
      rows = body.data;
    } else if (body.rows && Array.isArray(body.rows)) {
      rows = body.rows;
    } else {
      rows = generateDemoImportData();
    }

    const batchNo = 'BATCH-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-6);
    const source = body.source || '离线台账导入';
    const batchOperationId = batchNo;

    const batchResult = db.prepare(`
      INSERT INTO import_batches (batch_no, filename, source, imported_by, total_count, success_count, fail_count)
      VALUES (?, ?, ?, ?, ?, 0, 0)
    `).run(
      batchNo,
      body.filename || 'import.xlsx',
      source,
      user.id,
      rows.length
    );
    const batchId = batchResult.lastInsertRowid;

    let successCount = 0;
    let failCount = 0;
    const results = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;
      let claimId = null;
      let claimNo = null;

      try {
        const {
          claim_no, company_name, policy_type, claim_amount,
          offline_ledger_no, due_date, remark
        } = row;

        if (!company_name || !policy_type || !claim_amount) {
          throw new Error(`第${rowNum}行: 缺少必填字段`);
        }

        if (row.overwrite === true) {
          throw new Error(`第${rowNum}行: 覆盖请求被拦截，不允许覆盖已有数据`);
        }

        if (offline_ledger_no) {
          const existing = db.prepare('SELECT id, claim_no FROM policy_claims WHERE offline_ledger_no = ?').get(offline_ledger_no);
          if (existing) {
            claimId = existing.id;
            claimNo = existing.claim_no;
            throw new Error(`第${rowNum}行: 离线台账号 ${offline_ledger_no} 已存在，重复回填被拦截`);
          }
        }

        const finalClaimNo = claim_no || ('ZC-' + new Date().getFullYear() + '-' + String(Date.now() + i).slice(-4));
        claimNo = finalClaimNo;

        const data_diff = row.data_diff ? JSON.stringify(row.data_diff) : null;

        const claimResult = db.prepare(`
          INSERT INTO policy_claims (
            claim_no, company_name, policy_type, claim_amount, status, current_module,
            current_handler, batch_id, offline_ledger_no, source, data_diff, due_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          finalClaimNo, company_name, policy_type, Number(claim_amount),
          '待分派', '政策兑现单登记', user.id, batchId,
          offline_ledger_no || null, source || '批量导入',
          data_diff, due_date || null
        );

        claimId = claimResult.lastInsertRowid;

        if (row.data_diff && row.data_diff.offline_amount != null && Number(row.data_diff.offline_amount) !== Number(claim_amount)) {
          addExceptionRecord(claimId, '金额冲突', `线下金额 ${row.data_diff.offline_amount} 与申报金额 ${claim_amount} 不一致`, user.id);
        }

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
          remark: remark || null,
          has_evidence: 0,
          evidence_missing: REQUIRED_EVIDENCE['政策兑现单登记'],
          version: 1
        });

        logAudit(claimId, user, '批量导入创建', '政策兑现单登记', null, { finalClaimNo, company_name }, batchNo);

        db.prepare(`
          INSERT INTO batch_operation_results (
            batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          batchOperationId, claimId, finalClaimNo, 1, null, 'import', user.id
        );

        successCount++;
        results.push({
          row: rowNum,
          claim_no: finalClaimNo,
          claim_id: claimId,
          success: true,
          message: '导入成功'
        });

      } catch (e) {
        failCount++;
        const failReason = e.message;

        if (claimId) {
          db.prepare(`
            INSERT INTO batch_operation_results (
              batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            batchOperationId, claimId, claimNo || '未知', 0, failReason, 'import', user.id
          );

          addProcessingRecord({
            claim_id: claimId,
            module: '政策兑现单登记',
            handler_id: user.id,
            handler_name: user.name,
            handler_role: user.role,
            action: '批量导入失败',
            from_status: '待分派',
            to_status: '待分派',
            opinion: failReason,
            remark: `批次 ${batchNo}，行号 ${rowNum}`,
            has_evidence: 0,
            evidence_missing: [],
            version: 1
          });

          logAudit(claimId, user, '批量导入失败', '批量导入', null, { reason: failReason, rowNum }, batchNo);

          if (failReason.includes('金额冲突') || failReason.includes('重复回填')) {
            const excType = failReason.includes('金额冲突') ? '金额冲突' : '重复回填';
            addExceptionRecord(claimId, excType, failReason, user.id);
          }
        }

        results.push({
          row: rowNum,
          claim_id: claimId,
          claim_no: claimNo,
          success: false,
          reason: failReason
        });
      }
    }

    db.prepare(`
      UPDATE import_batches SET success_count = ?, fail_count = ? WHERE id = ?
    `).run(successCount, failCount, batchId);

    logAudit(null, user, '批量导入完成', '批量导入', null, { batchNo, total: rows.length, successCount, failCount }, batchNo);

    return c.json({
      batch_id: batchId,
      batch_no: batchNo,
      total: rows.length,
      success_count: successCount,
      fail_count: failCount,
      results
    });

  } catch (e) {
    return c.json({ error: '导入失败: ' + e.message }, 500);
  }
});

app.post('/process', allRoles, async (c) => {
  const user = c.get('currentUser');
  const data = await c.req.json();
  const { claim_ids, action, opinion, remark, return_reason, correction_reason, claim_versions } = data;
  const db = getDb();

  if (!claim_ids || !Array.isArray(claim_ids) || claim_ids.length === 0) {
    return c.json({ error: '请选择要处理的政策兑现单' }, 400);
  }

  if (!action) {
    return c.json({ error: '请指定操作类型' }, 400);
  }

  const batchOperationId = 'BATCH-OP-' + Date.now().toString().slice(-8);
  const results = [];

  for (const claimId of claim_ids) {
    try {
      const submittedVersion = claim_versions ? claim_versions[String(claimId)] : undefined;
      const result = processSingleClaim(
        db, user, claimId, action, opinion, remark,
        return_reason, correction_reason, batchOperationId, submittedVersion
      );
      results.push(result);

    } catch (e) {
      db.prepare(`
        INSERT INTO batch_operation_results (
          batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        batchOperationId, claimId, '未知', 0, e.message, action, user.id
      );

      const claim = db.prepare('SELECT claim_no FROM policy_claims WHERE id = ?').get(claimId);

      if (claim) {
        addProcessingRecord({
          claim_id: claimId,
          module: '批量处理',
          handler_id: user.id,
          handler_name: user.name,
          handler_role: user.role,
          action: '批量处理失败',
          from_status: null,
          to_status: null,
          opinion: e.message,
          remark: `操作类型: ${action}`,
          has_evidence: 0,
          evidence_missing: [],
          version: 1
        });

        logAudit(claimId, user, '批量处理失败', '批量处理', null, { reason: e.message, action }, batchOperationId);

        if (e.message.includes('版本冲突')) {
          addExceptionRecord(claimId, '版本冲突', e.message, user.id);
        }
      }

      results.push({
        claim_id: claimId,
        claim_no: claim ? claim.claim_no : claimId,
        success: false,
        reason: e.message
      });
    }
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  logAudit(null, user, `批量操作完成`, '批量处理', null, { 
    batchOperationId, 
    action, 
    total: claim_ids.length, 
    successCount, 
    failCount 
  }, batchOperationId);

  return c.json({
    batch_operation_id: batchOperationId,
    action,
    total: claim_ids.length,
    success_count: successCount,
    fail_count: failCount,
    results
  });
});

app.get('/results/:operationId', allRoles, async (c) => {
  const { operationId } = c.req.param();
  const db = getDb();

  const results = db.prepare(`
    SELECT bor.*, pc.claim_no, pc.company_name, pc.status
    FROM batch_operation_results bor
    LEFT JOIN policy_claims pc ON bor.claim_id = pc.id
    WHERE bor.batch_operation_id = ?
    ORDER BY bor.id
  `).all(operationId);

  const summary = db.prepare(`
    SELECT 
      operation_type,
      operator_id,
      SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as success_count,
      SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as fail_count,
      COUNT(*) as total
    FROM batch_operation_results 
    WHERE batch_operation_id = ?
    GROUP BY operation_type, operator_id
  `).get(operationId);

  return c.json({
    batch_operation_id: operationId,
    summary,
    results
  });
});

app.post('/results/:operationId/retry', allRoles, async (c) => {
  const user = c.get('currentUser');
  const { operationId } = c.req.param();
  const data = await c.req.json();
  const { claim_ids, claim_versions, opinion, remark, return_reason, correction_reason } = data;
  const db = getDb();

  let failedItems = db.prepare(`
    SELECT * FROM batch_operation_results 
    WHERE batch_operation_id = ? AND success = 0
  `).all(operationId);

  if (claim_ids && Array.isArray(claim_ids) && claim_ids.length > 0) {
    failedItems = failedItems.filter(item => claim_ids.includes(item.claim_id));
  }

  if (failedItems.length === 0) {
    return c.json({ error: '没有需要重试的失败项' }, 400);
  }

  const newBatchOperationId = 'BATCH-OP-' + Date.now().toString().slice(-8) + '-RETRY';
  const results = [];

  for (const failedItem of failedItems) {
    const claimId = failedItem.claim_id;
    const action = failedItem.operation_type === 'import' ? 'process' : failedItem.operation_type;

    try {
      db.prepare(`
        UPDATE batch_operation_results SET retry_count = COALESCE(retry_count, 0) + 1 WHERE id = ?
      `).run(failedItem.id);

      const submittedVersion = claim_versions ? claim_versions[String(claimId)] : undefined;

      if (action === 'import') {
        throw new Error('导入操作请重新上传文件');
      }

      const result = processSingleClaim(
        db, user, claimId, action, opinion || failedItem.reason, remark || '批量重试',
        return_reason, correction_reason, newBatchOperationId, submittedVersion
      );
      result.retry_count = (failedItem.retry_count || 0) + 1;
      results.push(result);

    } catch (e) {
      db.prepare(`
        INSERT INTO batch_operation_results (
          batch_operation_id, claim_id, claim_no, success, reason, operation_type, operator_id, retry_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        newBatchOperationId, claimId, failedItem.claim_no || '未知', 0, e.message, action, user.id,
        (failedItem.retry_count || 0) + 1
      );

      const claim = db.prepare('SELECT claim_no FROM policy_claims WHERE id = ?').get(claimId);

      if (claim) {
        addProcessingRecord({
          claim_id: claimId,
          module: '批量处理',
          handler_id: user.id,
          handler_name: user.name,
          handler_role: user.role,
          action: '批量重试失败',
          from_status: null,
          to_status: null,
          opinion: e.message,
          remark: `操作类型: ${action}, 重试次数: ${(failedItem.retry_count || 0) + 1}`,
          has_evidence: 0,
          evidence_missing: [],
          version: 1
        });

        logAudit(claimId, user, '批量重试失败', '批量处理', null, { reason: e.message, action }, newBatchOperationId);

        if (e.message.includes('版本冲突')) {
          addExceptionRecord(claimId, '版本冲突', e.message, user.id);
        }
      }

      results.push({
        claim_id: claimId,
        claim_no: claim ? claim.claim_no : claimId,
        success: false,
        reason: e.message,
        retry_count: (failedItem.retry_count || 0) + 1
      });
    }
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  logAudit(null, user, `批量重试完成`, '批量处理', null, { 
    newBatchOperationId, 
    originalOperationId: operationId,
    total: failedItems.length, 
    successCount, 
    failCount 
  }, newBatchOperationId);

  return c.json({
    batch_operation_id: newBatchOperationId,
    original_operation_id: operationId,
    total: failedItems.length,
    success_count: successCount,
    fail_count: failCount,
    results
  });
});

app.get('/batches', allRoles, async (c) => {
  const db = getDb();
  const { page = 1, pageSize = 10 } = c.req.query();

  const batches = db.prepare(`
    SELECT b.*, u.name as imported_by_name
    FROM import_batches b
    LEFT JOIN users u ON b.imported_by = u.id
    ORDER BY b.created_at DESC
    LIMIT ? OFFSET ?
  `).all(Number(pageSize), (Number(page) - 1) * Number(pageSize));

  const total = db.prepare('SELECT COUNT(*) as count FROM import_batches').get().count;

  return c.json({
    list: batches,
    total,
    page: Number(page),
    pageSize: Number(pageSize)
  });
});

app.get('/batches/:batchId/claims', allRoles, async (c) => {
  const { batchId } = c.req.param();
  const db = getDb();

  const claims = db.prepare(`
    SELECT pc.id, pc.claim_no, pc.company_name, pc.policy_type, pc.claim_amount,
           pc.status, pc.current_module, pc.current_handler, pc.offline_ledger_no,
           pc.source, pc.data_diff, pc.version, pc.due_date, pc.created_at, pc.updated_at,
           pc.exception_reason, pc.exception_type,
           u.name as handler_name
    FROM policy_claims pc
    LEFT JOIN users u ON pc.current_handler = u.id
    WHERE pc.batch_id = ?
    ORDER BY pc.created_at DESC
  `).all(batchId);

  const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId);

  return c.json({
    batch,
    claims
  });
});

function generateDemoImportData() {
  return [
    {
      company_name: '示例科技有限公司',
      policy_type: '企业创新补贴',
      claim_amount: 100000,
      offline_ledger_no: 'DEMO-' + Date.now(),
      source: '演示导入'
    }
  ];
}

function getRoleHandlerId(role) {
  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE role = ? ORDER BY id LIMIT 1').get(role);
  return user ? user.id : null;
}

export default app;

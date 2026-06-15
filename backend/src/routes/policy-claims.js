import { Hono } from 'hono';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/schema.js';
import { allRoles, specialistOnly, supervisorOnly, directorOnly } from '../middleware/auth.js';
import { preProcessValidation, getMissingEvidence } from '../middleware/validation.js';
import { logAudit, addProcessingRecord, addExceptionRecord, updateClaimStatus, getClaimDetail } from '../utils/audit.js';
import { ROLES, MODULES, REQUIRED_EVIDENCE, STATUS_FLOW, MODULE_FLOW } from '../config.js';

const app = new Hono();

app.get('/', allRoles, async (c) => {
  const user = c.get('currentUser');
  const db = getDb();
  const { status, module: moduleFilter, page = 1, pageSize = 10, keyword, claim_no, company_name } = c.req.query();

  let sql = `
    SELECT pc.*,
           u.name as handler_name,
           u2.name as previous_handler_name,
           b.batch_no
    FROM policy_claims pc
    LEFT JOIN users u ON pc.current_handler = u.id
    LEFT JOIN users u2 ON pc.previous_handler = u2.id
    LEFT JOIN import_batches b ON pc.batch_id = b.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    sql += ` AND pc.status = ?`;
    params.push(status);
  }
  if (moduleFilter) {
    sql += ` AND pc.current_module = ?`;
    params.push(moduleFilter);
  }
  if (keyword) {
    sql += ` AND (pc.company_name LIKE ? OR pc.claim_no LIKE ?)`;
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (claim_no) {
    sql += ` AND pc.claim_no = ?`;
    params.push(claim_no);
  }
  if (company_name) {
    sql += ` AND pc.company_name LIKE ?`;
    params.push(`%${company_name}%`);
  }

  sql += ` ORDER BY pc.created_at DESC LIMIT ? OFFSET ?`;
  params.push(Number(pageSize), (Number(page) - 1) * Number(pageSize));

  const claims = db.prepare(sql).all(...params);

  const countSql = sql.replace(/SELECT[\s\S]*?FROM/, 'SELECT COUNT(*) as total FROM').replace(/ORDER BY[\s\S]*$/, '');
  const countParams = params.slice(0, -2);
  const { total } = db.prepare(countSql).get(...countParams);

  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = '待分派' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = '已转办' THEN 1 ELSE 0 END) as assigned,
      SUM(CASE WHEN status = '已回访' THEN 1 ELSE 0 END) as visited,
      SUM(CASE WHEN status = '退回补正' THEN 1 ELSE 0 END) as returned,
      SUM(CASE WHEN exception_reason IS NOT NULL AND exception_reason != '' THEN 1 ELSE 0 END) as exceptions,
      SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) as overdue
    FROM policy_claims
    WHERE 1=1
  `).get();

  return c.json({
    list: claims,
    total,
    page: Number(page),
    pageSize: Number(pageSize),
    stats
  });
});

app.get('/statistics', allRoles, async (c) => {
  const db = getDb();

  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = '待分派' THEN 1 ELSE 0 END) as '待分派',
      SUM(CASE WHEN status = '已转办' THEN 1 ELSE 0 END) as '已转办',
      SUM(CASE WHEN status = '已回访' THEN 1 ELSE 0 END) as '已回访',
      SUM(CASE WHEN status = '退回补正' THEN 1 ELSE 0 END) as '退回补正',
      SUM(CASE WHEN exception_reason IS NOT NULL AND exception_reason != '' THEN 1 ELSE 0 END) as '异常',
      SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) as '逾期'
    FROM policy_claims
  `).get();

  const byModule = db.prepare(`
    SELECT current_module, status, COUNT(*) as count
    FROM policy_claims
    GROUP BY current_module, status
  `).all();

  const exceptions = db.prepare(`
    SELECT exception_type, COUNT(*) as total,
           SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) as unresolved
    FROM exception_records
    GROUP BY exception_type
  `).all();

  return c.json({
    stats,
    byModule,
    exceptions
  });
});

app.get('/:claimId', allRoles, async (c) => {
  const { claimId } = c.req.param();
  const detail = getClaimDetail(claimId);
  if (!detail) {
    return c.json({ error: '政策兑现单不存在' }, 404);
  }
  const missingEvidence = getMissingEvidence(claimId, detail.current_module);
  return c.json({
    ...detail,
    currentMissingEvidence: missingEvidence,
    requiredEvidence: REQUIRED_EVIDENCE[detail.current_module] || []
  });
});

app.post('/', specialistOnly, async (c) => {
  const user = c.get('currentUser');
  const data = await c.req.json();
  const db = getDb();

  const { company_name, policy_type, claim_amount, offline_ledger_no, source, due_date, remark } = data;

  if (!company_name || !policy_type || !claim_amount) {
    return c.json({ error: '缺少必填字段' }, 400);
  }

  if (offline_ledger_no) {
    const existing = db.prepare('SELECT id FROM policy_claims WHERE offline_ledger_no = ?').get(offline_ledger_no);
    if (existing) {
      return c.json({ error: '该离线台账号已存在，重复回填被拦截' }, 409);
    }
  }

  const claimNo = 'ZC-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-4);

  const result = db.prepare(`
    INSERT INTO policy_claims (
      claim_no, company_name, policy_type, claim_amount, status, current_module,
      current_handler, previous_handler, offline_ledger_no, source, due_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    claimNo, company_name, policy_type, Number(claim_amount),
    '待分派', '政策兑现单登记', user.id, null,
    offline_ledger_no || null, source || '手动创建',
    due_date || null
  );

  const claimId = result.lastInsertRowid;

  addProcessingRecord({
    claim_id: claimId,
    module: '政策兑现单登记',
    handler_id: user.id,
    handler_name: user.name,
    handler_role: user.role,
    action: '创建并登记',
    from_status: '待分派',
    to_status: '待分派',
    opinion: '创建政策兑现单',
    remark: remark || null,
    has_evidence: 0,
    evidence_missing: REQUIRED_EVIDENCE['政策兑现单登记'],
    version: 1
  });

  logAudit(claimId, user, '创建', '政策兑现单登记', null, { claimNo, company_name, policy_type, claim_amount });

  return c.json({
    id: claimId,
    claim_no: claimNo,
    message: '创建成功'
  }, 201);
});

app.post('/:claimId/process', allRoles, preProcessValidation(), async (c) => {
  const user = c.get('currentUser');
  const claim = c.get('claim');
  const data = c.get('validationData');
  const db = getDb();

  const action = data.action || 'process';
  const { opinion, remark, correction_reason, return_reason } = data;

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
  let fromStatus = claim.status;
  let toStatus = claim.status;
  let evidenceMissing = currentMissing;

  if (action === 'correction') {
    newStatus = '待分派';
    newModule = '政策兑现单登记';
    newHandler = user.id;
    newPreviousHandler = claim.current_handler;
    newPreviousOpinion = opinion || claim.previous_opinion;
    newPreviousRemark = remark || claim.previous_remark;
    newExceptionReason = hasAllEvidence ? null : '缺材料: ' + currentMissing.join('、');
    newExceptionType = hasAllEvidence ? null : '缺材料';
    actionName = '补正';
    toStatus = '待分派';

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
    actionName = '退回补正';
    toStatus = '退回补正';

    addExceptionRecord(claim.id, '退回补正', return_reason, user.id);

  } else if (action === 'process') {
    if (user.role === ROLES.SPECIALIST && claim.status === '待分派') {
      newStatus = '已转办';
      newModule = MODULE_FLOW[claim.current_module] || claim.current_module;
      newHandler = getRoleHandlerId(ROLES.SUPERVISOR);
      newPreviousHandler = user.id;
      newPreviousOpinion = opinion || null;
      newPreviousRemark = remark || null;
      actionName = '转办';
      toStatus = '已转办';

    } else if (user.role === ROLES.SUPERVISOR && claim.status === '已转办' && claim.current_module === '材料核验') {
      newStatus = '已转办';
      newModule = '政策兑现';
      newHandler = getRoleHandlerId(ROLES.DIRECTOR);
      newPreviousHandler = user.id;
      newPreviousOpinion = opinion || null;
      newPreviousRemark = remark || null;
      actionName = '材料核验通过';
      toStatus = '已转办';

    } else if (user.role === ROLES.DIRECTOR && claim.status === '已转办' && claim.current_module === '政策兑现') {
      newStatus = '已回访';
      newModule = '政策兑现';
      newHandler = null;
      newPreviousHandler = user.id;
      newPreviousOpinion = opinion || null;
      newPreviousRemark = remark || null;
      newExceptionReason = null;
      newExceptionType = null;
      actionName = '政策兑现完成';
      toStatus = '已回访';

      db.prepare(`
        UPDATE exception_records 
        SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
        WHERE claim_id = ? AND resolved = 0
      `).run(user.id, claim.id);
    }
  }

  if (newStatus !== claim.status || newModule !== claim.current_module) {
    addProcessingRecord({
      claim_id: claim.id,
      module: claim.current_module,
      handler_id: user.id,
      handler_name: user.name,
      handler_role: user.role,
      action: actionName,
      from_status: fromStatus,
      to_status: toStatus,
      opinion: opinion || null,
      remark: remark || null,
      correction_reason: correction_reason || null,
      return_reason: return_reason || null,
      has_evidence: hasAllEvidence ? 1 : 0,
      evidence_missing: evidenceMissing,
      version: claim.version
    });

    logAudit(claim.id, user, actionName, claim.current_module, fromStatus, toStatus);
  }

  const updatedClaim = updateClaimStatus(
    claim.id, newStatus, newModule, newHandler,
    newPreviousHandler, newPreviousOpinion, newPreviousRemark,
    newExceptionReason, newExceptionType
  );

  const missingAfter = getMissingEvidence(claim.id, newModule);

  return c.json({
    success: true,
    message: '操作成功',
    claim: {
      id: updatedClaim.id,
      claim_no: updatedClaim.claim_no,
      status: updatedClaim.status,
      current_module: updatedClaim.current_module,
      version: updatedClaim.version,
      current_handler: updatedClaim.current_handler,
      current_handler_name: newHandler ? getHandlerName(newHandler) : null,
      previous_handler_name: claim.previous_handler_name,
      previous_opinion: updatedClaim.previous_opinion,
      previous_remark: updatedClaim.previous_remark,
      exception_reason: updatedClaim.exception_reason,
      exception_type: updatedClaim.exception_type,
      missing_evidence: missingAfter
    }
  });
});

app.post('/:claimId/attachment', allRoles, async (c) => {
  const user = c.get('currentUser');
  const { claimId } = c.req.param();
  let data = {};

  try {
    const contentType = c.req.header('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await c.req.json();
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await c.req.parseBody();
      data = Object.fromEntries(formData.entries());
    }
  } catch (e) {
    return c.json({ error: '请求数据解析失败' }, 400);
  }

  const db = getDb();
  const claim = db.prepare('SELECT * FROM policy_claims WHERE id = ?').get(claimId);
  if (!claim) {
    return c.json({ error: '政策兑现单不存在' }, 404);
  }

  const { evidence_type, filename } = data;
  if (!evidence_type || !filename) {
    return c.json({ error: '缺少证据类型或文件名' }, 400);
  }

  const filePath = `/uploads/${uuidv4()}_${filename}`;

  const result = db.prepare(`
    INSERT INTO attachments (claim_id, evidence_type, filename, file_path, uploaded_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(claimId, evidence_type, filename, filePath, user.id);

  logAudit(claimId, user, '上传附件', claim.current_module, null, { evidence_type, filename });

  const missingAfter = getMissingEvidence(claimId, claim.current_module);
  const hasAllEvidence = missingAfter.length === 0;

  if (hasAllEvidence && claim.exception_reason && claim.exception_reason.includes('缺材料')) {
    db.prepare(`
      UPDATE policy_claims SET exception_reason = NULL, exception_type = NULL
      WHERE id = ?
    `).run(claimId);
    
    db.prepare(`
      UPDATE exception_records SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
      WHERE claim_id = ? AND exception_type = '缺材料' AND resolved = 0
    `).run(user.id, claimId);
    
    logAudit(claimId, user, '异常解决', claim.current_module, '缺材料', '已解决');
  }

  addProcessingRecord({
    claim_id: claimId,
    module: claim.current_module,
    handler_id: user.id,
    handler_name: user.name,
    handler_role: user.role,
    action: '补正材料',
    from_status: claim.status,
    to_status: claim.status,
    opinion: `补充证据: ${evidence_type}`,
    has_evidence: hasAllEvidence ? 1 : 0,
    evidence_missing: missingAfter,
    version: claim.version
  });

  return c.json({
    id: result.lastInsertRowid,
    message: '附件上传成功',
    missingEvidence: missingAfter,
    hasAllEvidence
  });
});

app.get('/:claimId/audit-logs', allRoles, async (c) => {
  const { claimId } = c.req.param();
  const db = getDb();
  const logs = db.prepare(`
    SELECT al.*, u.name as user_name
    FROM audit_logs al
    LEFT JOIN users u ON al.user_id = u.id
    WHERE al.claim_id = ?
    ORDER BY al.created_at DESC
  `).all(claimId);
  return c.json(logs);
});

app.get('/:claimId/processing-records', allRoles, async (c) => {
  const { claimId } = c.req.param();
  const db = getDb();
  const records = db.prepare(`
    SELECT * FROM processing_records
    WHERE claim_id = ?
    ORDER BY created_at DESC
  `).all(claimId);
  return c.json(records);
});

function getRoleHandlerId(role) {
  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE role = ? ORDER BY id LIMIT 1').get(role);
  return user ? user.id : null;
}

function getHandlerName(handlerId) {
  const db = getDb();
  const user = db.prepare('SELECT name FROM users WHERE id = ?').get(handlerId);
  return user ? user.name : null;
}

export default app;

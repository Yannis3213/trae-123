import { Hono } from 'hono';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/schema.js';
import { allRoles, specialistOnly, supervisorOnly, directorOnly, getCurrentUser } from '../middleware/auth.js';
import { preProcessValidation, checkDuplicateSubmission, checkOnlineOfflineConflict, checkOverwriteRequest, getMissingEvidence } from '../middleware/validation.js';
import { logAudit, addProcessingRecord, addExceptionRecord, updateClaimStatus, getClaimDetail } from '../utils/audit.js';
import { ROLES, MODULES, STATUSES, REQUIRED_EVIDENCE } from '../config.js';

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

  if (user.role === ROLES.SPECIALIST) {
    sql += ` AND (pc.status = '待分派' OR pc.current_handler = ? OR pc.status = '退回补正')`;
    params.push(user.id);
  } else if (user.role === ROLES.SUPERVISOR) {
    sql += ` AND (pc.current_handler = ? OR (pc.status = '已转办' AND pc.current_module = '材料核验'))`;
    params.push(user.id);
  } else if (user.role === ROLES.DIRECTOR) {
    sql += ` AND (pc.current_handler = ? OR (pc.status = '已转办' AND pc.current_module = '政策兑现'))`;
    params.push(user.id);
  }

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

  const countSql = sql.replace(/SELECT.*FROM/, 'SELECT COUNT(*) as total FROM').replace(/ORDER BY.*LIMIT.*OFFSET.*/, '');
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
  const user = c.get('currentUser');
  const db = getDb();

  let baseWhere = 'WHERE 1=1';
  if (user.role === ROLES.SPECIALIST) {
    baseWhere = `WHERE status = '待分派' OR status = '退回补正' OR current_handler = ${user.id}`;
  } else if (user.role === ROLES.SUPERVISOR) {
    baseWhere = `WHERE current_module = '材料核验' AND status = '已转办' OR current_handler = ${user.id}`;
  } else if (user.role === ROLES.DIRECTOR) {
    baseWhere = `WHERE current_module = '政策兑现' AND status = '已转办' OR current_handler = ${user.id}`;
  }

  const stats = db.prepare(`
    SELECT
      'all' as type, COUNT(*) as count FROM policy_claims ${baseWhere}
    UNION ALL
    SELECT
      '待分派' as type, COUNT(*) as count FROM policy_claims ${baseWhere} AND status = '待分派'
    UNION ALL
    SELECT
      '已转办' as type, COUNT(*) as count FROM policy_claims ${baseWhere} AND status = '已转办'
    UNION ALL
    SELECT
      '已回访' as type, COUNT(*) as count FROM policy_claims ${baseWhere} AND status = '已回访'
    UNION ALL
    SELECT
      '退回补正' as type, COUNT(*) as count FROM policy_claims ${baseWhere} AND status = '退回补正'
    UNION ALL
    SELECT
      '异常' as type, COUNT(*) as count FROM policy_claims ${baseWhere} AND exception_reason IS NOT NULL AND exception_reason != ''
  `).all();

  const moduleStats = db.prepare(`
    SELECT current_module, status, COUNT(*) as count
    FROM policy_claims
    GROUP BY current_module, status
  `).all();

  return c.json({ stats, moduleStats });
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
    requiredEvidence: REQUIRED_EVIDENCE[detail.current_module]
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
    version: 1
  });

  logAudit(claimId, user, '创建', '政策兑现单登记', null, { claimNo, company_name, policy_type, claim_amount });

  return c.json({
    id: claimId,
    claim_no: claimNo,
    message: '创建成功'
  }, 201);
});

app.post('/:claimId/process', allRoles, preProcessValidation(), checkDuplicateSubmission(), checkOnlineOfflineConflict(), checkOverwriteRequest(), async (c) => {
  const user = c.get('currentUser');
  const claim = c.get('claim');
  const data = c.get('validationData');
  const db = getDb();

  const { action, toStatus, opinion, remark, correction_reason, return_reason } = data;

  let newStatus = toStatus;
  let newModule = claim.current_module;
  let newHandler = claim.current_handler;
  let previousHandler = claim.previous_handler;
  let previousOpinion = claim.previous_opinion;
  let previousRemark = claim.previous_remark;
  let exceptionReason = claim.exception_reason;
  let exceptionType = claim.exception_type;

  const missingEvidence = getMissingEvidence(claim.id, claim.current_module);
  const hasEvidence = missingEvidence.length === 0;

  if (action === 'correction' || claim.status === '退回补正') {
    newStatus = '待分派';
    newModule = '政策兑现单登记';
    newHandler = user.id;
    previousHandler = claim.current_handler;
    previousOpinion = opinion || claim.previous_opinion;
    previousRemark = remark || claim.previous_remark;
    exceptionReason = null;
    exceptionType = null;

    addProcessingRecord({
      claim_id: claim.id,
      module: claim.current_module,
      handler_id: user.id,
      handler_name: user.name,
      handler_role: user.role,
      action: '补正',
      from_status: claim.status,
      to_status: '待分派',
      opinion: opinion || '已补正',
      remark: remark || null,
      correction_reason: correction_reason || null,
      has_evidence: 1,
      evidence_missing: missingEvidence,
      version: claim.version
    });

    logAudit(claim.id, user, '补正', claim.current_module, claim.status, '待分派');

    const unresolvedExceptions = db.prepare(`
      UPDATE exception_records SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
      WHERE claim_id = ? AND resolved = 0
    `).run(user.id, claim.id);

  } else if (toStatus === '退回补正' || action === 'return') {
    newStatus = '退回补正';
    newModule = claim.current_module;
    newHandler = claim.previous_handler || getRoleHandlerId(ROLES.SPECIALIST);
    previousHandler = user.id;
    previousOpinion = opinion || null;
    previousRemark = remark || null;
    exceptionReason = return_reason;
    exceptionType = '退回补正';

    addExceptionRecord(claim.id, '退回补正', return_reason, user.id);

    addProcessingRecord({
      claim_id: claim.id,
      module: claim.current_module,
      handler_id: user.id,
      handler_name: user.name,
      handler_role: user.role,
      action: '退回补正',
      from_status: claim.status,
      to_status: '退回补正',
      opinion: opinion || null,
      remark: remark || null,
      return_reason: return_reason,
      has_evidence: 0,
      evidence_missing: missingEvidence,
      version: claim.version
    });

    logAudit(claim.id, user, '退回补正', claim.current_module, claim.status, '退回补正');

  } else if (user.role === ROLES.SPECIALIST && claim.status === '待分派') {
    newStatus = '已转办';
    newModule = '材料核验';
    newHandler = getRoleHandlerId(ROLES.SUPERVISOR);
    previousHandler = user.id;
    previousOpinion = opinion || null;
    previousRemark = remark || null;

    addProcessingRecord({
      claim_id: claim.id,
      module: '政策兑现单登记',
      handler_id: user.id,
      handler_name: user.name,
      handler_role: user.role,
      action: '转办',
      from_status: '待分派',
      to_status: '已转办',
      opinion: opinion || null,
      remark: remark || null,
      has_evidence: hasEvidence ? 1 : 0,
      evidence_missing: missingEvidence,
      version: claim.version
    });

    logAudit(claim.id, user, '转办', '政策兑现单登记', '待分派', '已转办');

  } else if (user.role === ROLES.SUPERVISOR && claim.status === '已转办' && claim.current_module === '材料核验') {
    newStatus = '已转办';
    newModule = '政策兑现';
    newHandler = getRoleHandlerId(ROLES.DIRECTOR);
    previousHandler = user.id;
    previousOpinion = opinion || null;
    previousRemark = remark || null;

    addProcessingRecord({
      claim_id: claim.id,
      module: '材料核验',
      handler_id: user.id,
      handler_name: user.name,
      handler_role: user.role,
      action: '材料核验通过',
      from_status: '已转办',
      to_status: '已转办',
      opinion: opinion || null,
      remark: remark || null,
      has_evidence: 1,
      evidence_missing: [],
      version: claim.version
    });

    logAudit(claim.id, user, '材料核验通过', '材料核验', '材料核验', '政策兑现');

  } else if (user.role === ROLES.DIRECTOR && claim.status === '已转办' && claim.current_module === '政策兑现') {
    newStatus = '已回访';
    newModule = '政策兑现';
    newHandler = null;
    previousHandler = user.id;
    previousOpinion = opinion || null;
    previousRemark = remark || null;
    exceptionReason = null;
    exceptionType = null;

    addProcessingRecord({
      claim_id: claim.id,
      module: '政策兑现',
      handler_id: user.id,
      handler_name: user.name,
      handler_role: user.role,
      action: '政策兑现完成',
      from_status: '已转办',
      to_status: '已回访',
      opinion: opinion || null,
      remark: remark || null,
      has_evidence: 1,
      evidence_missing: [],
      version: claim.version
    });

    logAudit(claim.id, user, '完成兑现', '政策兑现', '已转办', '已回访');

    const resolvedExceptions = db.prepare(`
      UPDATE exception_records SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
      WHERE claim_id = ? AND resolved = 0
    `).run(user.id, claim.id);
  }

  const updatedClaim = updateClaimStatus(
    claim.id, newStatus, newModule, newHandler,
    previousHandler, previousOpinion, previousRemark,
    exceptionReason, exceptionType
  );

  return c.json({
    success: true,
    message: '操作成功',
    claim: {
      id: updatedClaim.id,
      claim_no: updatedClaim.claim_no,
      status: updatedClaim.status,
      current_module: updatedClaim.current_module,
      version: updatedClaim.version,
      previous_handler_name: claim.previous_handler_name,
      previous_opinion: updatedClaim.previous_opinion,
      previous_remark: updatedClaim.previous_remark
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
    // 解析失败时使用空对象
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
    has_evidence: 1,
    version: claim.version
  });

  const newMissing = getMissingEvidence(claimId, claim.current_module);
  if (newMissing.length === 0 && claim.exception_reason && claim.exception_reason.includes('缺材料')) {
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

  return c.json({
    id: result.lastInsertRowid,
    message: '附件上传成功'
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

export default app;

const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');
const {
  ValidationError,
  validateRolePermission,
  validateStatus,
  validateVersion,
  validateCurrentHandler,
  validateRequiredFields,
  validateAccountPeriodMaterials,
  validateLimitReviewTimeline,
  validateEffectiveConfirmationEvidence,
  validateEvidence
} = require('../utils/validator');
const { getStatusText, getRoleText, getModuleText } = require('../utils/status');

function generateApplicationNo() {
  const date = new Date();
  const dateStr = date.getFullYear().toString() +
    (date.getMonth() + 1).toString().padStart(2, '0') +
    date.getDate().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `SQ${dateStr}${random}`;
}

function addAuditNote(applicationId, action, operator, operatorRole, detail) {
  db.prepare(`
    INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
    VALUES (?, ?, ?, ?, ?)
  `).run(applicationId, action, operator, operatorRole, detail);
}

function addProcessingRecord(applicationId, moduleType, action, actionText, fromStatus, toStatus, handler, handlerRole, remark, version, evidenceRequired = 0, evidenceProvided = 0) {
  db.prepare(`
    INSERT INTO processing_records (application_id, module_type, action, action_text, from_status, to_status, handler, handler_role, remark, evidence_required, evidence_provided, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, action, actionText, fromStatus, toStatus, handler, handlerRole, remark, evidenceRequired, evidenceProvided, version);
}

function addException(applicationId, moduleType, reasonType, description, reportedBy) {
  db.prepare(`
    INSERT INTO exception_reasons (application_id, module_type, reason_type, description, reported_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, reasonType, description, reportedBy);
}

function updateApplicationStatus(id, newStatus, newModule, handler, handlerRole, version, extraUpdates = {}) {
  const newVersion = version + 1;
  const statusText = getStatusText(newStatus);
  
  let updateSql = 'UPDATE credit_applications SET status = ?, status_text = ?, current_module = ?, current_handler = ?, current_handler_role = ?, version = ?, updated_at = CURRENT_TIMESTAMP';
  const params = [newStatus, statusText, newModule, handler, handlerRole, newVersion];
  
  for (const [key, value] of Object.entries(extraUpdates)) {
    updateSql += `, ${key} = ?`;
    params.push(value);
  }
  
  updateSql += ' WHERE id = ? AND version = ?';
  params.push(id, version);
  
  const result = db.prepare(updateSql).run(...params);
  
  if (result.changes === 0) {
    throw new ValidationError('数据已被修改，请刷新后重试', 'VERSION_CONFLICT');
  }
  
  return newVersion;
}

router.get('/', authMiddleware, (req, res) => {
  const { page = 1, pageSize = 20, status, module, keyword, source } = req.query;
  const user = req.user;
  
  let whereClauses = [];
  let params = [];
  
  if (user.role === 'credit_clerk') {
    whereClauses.push('created_by = ?');
    params.push(user.username);
  } else if (user.role === 'platform_investment') {
    whereClauses.push("status NOT IN ('DRAFT')");
  }
  
  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }
  
  if (module) {
    whereClauses.push('current_module = ?');
    params.push(module);
  }
  
  if (keyword) {
    whereClauses.push('(application_no LIKE ? OR merchant_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  
  if (source) {
    whereClauses.push('source = ?');
    params.push(source);
  }
  
  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
  
  const countResult = db.prepare(`SELECT COUNT(*) as total FROM credit_applications ${whereSql}`).get(...params);
  
  const offset = (page - 1) * pageSize;
  const applications = db.prepare(`
    SELECT * FROM credit_applications
    ${whereSql}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);
  
  res.json({
    list: applications.map(app => ({
      ...app,
      roleText: getRoleText(app.current_handler_role || ''),
      moduleText: getModuleText(app.current_module || '')
    })),
    total: countResult.total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

router.get('/statistics/count', authMiddleware, (req, res) => {
  const user = req.user;
  
  let whereClauses = [];
  let params = [];
  
  if (user.role === 'credit_clerk') {
    whereClauses.push('created_by = ?');
    params.push(user.username);
  }
  
  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
  
  const results = db.prepare(`
    SELECT status, COUNT(*) as count FROM credit_applications
    ${whereSql}
    GROUP BY status
  `).all(...params);
  
  const stats = {};
  for (const row of results) {
    stats[row.status] = row.count;
  }
  
  const total = db.prepare(`SELECT COUNT(*) as total FROM credit_applications ${whereSql}`).get(...params).total;
  
  res.json({
    statistics: stats,
    total
  });
});

router.get('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (req.user.role === 'credit_clerk' && application.created_by !== req.user.username) {
    return res.status(403).json({ error: '无权查看此申请', code: 'PERMISSION_DENIED' });
  }
  
  const attachments = db.prepare('SELECT * FROM attachments WHERE application_id = ? ORDER BY created_at DESC').all(id);
  const records = db.prepare('SELECT * FROM processing_records WHERE application_id = ? ORDER BY created_at DESC').all(id);
  const exceptions = db.prepare('SELECT * FROM exception_reasons WHERE application_id = ? ORDER BY created_at DESC').all(id);
  const auditNotes = db.prepare('SELECT * FROM audit_notes WHERE application_id = ? ORDER BY created_at DESC').all(id);
  
  res.json({
    application: {
      ...application,
      roleText: getRoleText(application.current_handler_role || ''),
      moduleText: getModuleText(application.current_module || '')
    },
    attachments,
    records: records.map(r => ({
      ...r,
      handlerRoleText: getRoleText(r.handler_role)
    })),
    exceptions,
    auditNotes: auditNotes.map(a => ({
      ...a,
      operatorRoleText: getRoleText(a.operator_role)
    }))
  });
});

router.post('/', authMiddleware, (req, res) => {
  const user = req.user;
  const { merchant_name, credit_limit, account_period_days, source = 'ONLINE', offline_ledger_no } = req.body;
  
  validateRolePermission(user.role, ['credit_clerk', 'credit_supervisor']);
  validateRequiredFields(req.body, ['merchant_name']);
  
  const applicationNo = generateApplicationNo();
  
  const result = db.prepare(`
    INSERT INTO credit_applications (application_no, merchant_name, credit_limit, account_period_days, created_by, created_by_role, source, offline_ledger_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    applicationNo,
    merchant_name,
    credit_limit || 0,
    account_period_days || 0,
    user.username,
    user.role,
    source,
    offline_ledger_no || null
  );
  
  addProcessingRecord(
    result.lastInsertRowid,
    null,
    'CREATE',
    '创建申请',
    null,
    'DRAFT',
    user.username,
    user.role,
    '创建授信申请',
    1
  );
  
  addAuditNote(result.lastInsertRowid, 'CREATE', user.username, user.role, '创建授信申请');
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(result.lastInsertRowid);
  
  res.status(201).json({
    application: {
      ...application,
      roleText: getRoleText(application.current_handler_role || ''),
      moduleText: getModuleText(application.current_module || '')
    }
  });
});

router.put('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { merchant_name, credit_limit, account_period_days } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (user.role === 'credit_clerk' && application.created_by !== user.username) {
    return res.status(403).json({ error: '无权编辑此申请', code: 'PERMISSION_DENIED' });
  }
  
  validateStatus(application, ['DRAFT', 'PENDING_CORRECTION']);
  validateVersion(application, req.body.version || application.version);
  
  const newVersion = application.version + 1;
  db.prepare(`
    UPDATE credit_applications
    SET merchant_name = ?, credit_limit = ?, account_period_days = ?, version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND version = ?
  `).run(merchant_name || application.merchant_name, credit_limit || application.credit_limit, account_period_days || application.account_period_days, newVersion, id, application.version);
  
  addAuditNote(id, 'UPDATE', user.username, user.role, '更新授信申请信息');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/submit', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (user.role === 'credit_clerk' && application.created_by !== user.username) {
    return res.status(403).json({ error: '无权提交此申请', code: 'PERMISSION_DENIED' });
  }
  
  validateRolePermission(user.role, ['credit_clerk']);
  validateStatus(application, ['DRAFT', 'PENDING_CORRECTION']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'PENDING_CONFIRMATION',
    'account_period',
    null,
    'credit_supervisor',
    application.version
  );
  
  addProcessingRecord(
    id,
    'account_period',
    'SUBMIT',
    '提交申请',
    application.status,
    'PENDING_CONFIRMATION',
    user.username,
    user.role,
    remark || '提交授信申请',
    newVersion
  );
  
  addAuditNote(id, 'SUBMIT', user.username, user.role, remark || '提交授信申请');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/process-account-period', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, credit_limit, account_period_days } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['credit_supervisor']);
  validateStatus(application, ['PENDING_CONFIRMATION']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  try {
    validateAccountPeriodMaterials(id);
  } catch (e) {
    if (e instanceof ValidationError) {
      addException(id, 'account_period', 'MISSING_MATERIAL', e.message, user.username);
      addAuditNote(id, 'MATERIAL_CHECK_FAIL', user.username, user.role, `账期授信材料校验失败: ${e.message}`);
    }
    throw e;
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'ACCOUNT_PERIOD_PROCESSING',
    'account_period',
    user.username,
    user.role,
    application.version,
    {
      credit_limit: credit_limit || application.credit_limit,
      account_period_days: account_period_days || application.account_period_days
    }
  );
  
  addProcessingRecord(
    id,
    'account_period',
    'PROCESS_ACCOUNT_PERIOD',
    '处理账期授信',
    application.status,
    'ACCOUNT_PERIOD_PROCESSING',
    user.username,
    user.role,
    remark || '账期授信审核通过',
    newVersion,
    1,
    1
  );
  
  addAuditNote(id, 'PROCESS_ACCOUNT_PERIOD', user.username, user.role, remark || '账期授信审核通过');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/process-limit-review', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, credit_limit } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['credit_supervisor']);
  validateStatus(application, ['ACCOUNT_PERIOD_PROCESSING', 'PENDING_REVIEW']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  try {
    validateLimitReviewTimeline(application);
  } catch (e) {
    if (e instanceof ValidationError) {
      addException(id, 'limit_review', 'OVERTIME', e.message, user.username);
      addAuditNote(id, 'TIMELINE_CHECK_FAIL', user.username, user.role, `额度审核时限校验失败: ${e.message}`);
    }
    throw e;
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'LIMIT_REVIEW_PROCESSING',
    'limit_review',
    user.username,
    user.role,
    application.version,
    {
      credit_limit: credit_limit || application.credit_limit
    }
  );
  
  addProcessingRecord(
    id,
    'limit_review',
    'PROCESS_LIMIT_REVIEW',
    '处理额度审核',
    application.status,
    'LIMIT_REVIEW_PROCESSING',
    user.username,
    user.role,
    remark || '额度审核通过',
    newVersion,
    0,
    1
  );
  
  addAuditNote(id, 'PROCESS_LIMIT_REVIEW', user.username, user.role, remark || '额度审核通过');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/submit-for-review', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['credit_supervisor']);
  validateStatus(application, ['LIMIT_REVIEW_PROCESSING']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'PENDING_REVIEW',
    'effective_confirmation',
    null,
    'platform_reviewer',
    application.version
  );
  
  addProcessingRecord(
    id,
    'effective_confirmation',
    'SUBMIT_FOR_REVIEW',
    '提交复核',
    application.status,
    'PENDING_REVIEW',
    user.username,
    user.role,
    remark || '提交平台复核',
    newVersion
  );
  
  addAuditNote(id, 'SUBMIT_FOR_REVIEW', user.username, user.role, remark || '提交平台复核');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/confirm-effective', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['platform_reviewer']);
  validateStatus(application, ['PENDING_REVIEW', 'RECHECKED']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  try {
    validateEffectiveConfirmationEvidence(id);
  } catch (e) {
    if (e instanceof ValidationError) {
      addException(id, 'effective_confirmation', 'EVIDENCE_MISSING', e.message, user.username);
      addAuditNote(id, 'EVIDENCE_CHECK_FAIL', user.username, user.role, `生效确认证据校验失败: ${e.message}`);
    }
    throw e;
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'EFFECTIVE_CONFIRMATION',
    'effective_confirmation',
    user.username,
    user.role,
    application.version
  );
  
  addProcessingRecord(
    id,
    'effective_confirmation',
    'CONFIRM_EFFECTIVE',
    '生效确认',
    application.status,
    'EFFECTIVE_CONFIRMATION',
    user.username,
    user.role,
    remark || '生效确认通过',
    newVersion,
    1,
    1
  );
  
  addAuditNote(id, 'CONFIRM_EFFECTIVE', user.username, user.role, remark || '生效确认通过');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/archive', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['platform_reviewer']);
  validateStatus(application, ['EFFECTIVE_CONFIRMATION', 'RECHECKED']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'EFFECTIVE',
    null,
    null,
    null,
    application.version
  );
  
  addProcessingRecord(
    id,
    null,
    'ARCHIVE',
    '归档',
    application.status,
    'EFFECTIVE',
    user.username,
    user.role,
    remark || '授信申请已生效归档',
    newVersion
  );
  
  addAuditNote(id, 'ARCHIVE', user.username, user.role, remark || '授信申请已生效归档');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/return-correction', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, reason } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['credit_supervisor', 'platform_reviewer']);
  validateStatus(application, ['PENDING_CONFIRMATION', 'ACCOUNT_PERIOD_PROCESSING', 'LIMIT_REVIEW_PROCESSING', 'PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'PENDING_CORRECTION',
    application.current_module,
    application.created_by,
    'credit_clerk',
    application.version,
    {
      audit_remark: reason || remark || '退回补正'
    }
  );
  
  addProcessingRecord(
    id,
    application.current_module,
    'RETURN_CORRECTION',
    '退回补正',
    application.status,
    'PENDING_CORRECTION',
    user.username,
    user.role,
    remark || '退回补正，请补充材料',
    newVersion
  );
  
  addAuditNote(id, 'RETURN_CORRECTION', user.username, user.role, remark || '退回补正');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/mark-abnormal', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, reason, reason_type, module_type } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['credit_supervisor', 'platform_reviewer', 'merchant_operations']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  if (application.status === 'ABNORMAL') {
    return res.status(400).json({ error: '申请已处于异常状态', code: 'ALREADY_ABNORMAL' });
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'ABNORMAL',
    module_type || application.current_module,
    null,
    'merchant_operations',
    application.version,
    {
      previous_status: application.status,
      previous_module: application.current_module,
      abnormal_reason: reason || '异常'
    }
  );
  
  addException(id, module_type || application.current_module, reason_type || 'STATUS_CONFLICT', reason || '标记异常', user.username);
  
  addProcessingRecord(
    id,
    module_type || application.current_module,
    'MARK_ABNORMAL',
    '标记异常',
    application.status,
    'ABNORMAL',
    user.username,
    user.role,
    reason || '标记为异常',
    newVersion
  );
  
  addAuditNote(id, 'MARK_ABNORMAL', user.username, user.role, `标记异常: ${reason || '异常'}`);
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/recheck', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['platform_reviewer']);
  validateStatus(application, ['ABNORMAL']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  db.prepare(`
    UPDATE exception_reasons
    SET status = 'RESOLVED', resolved_at = CURRENT_TIMESTAMP
    WHERE application_id = ? AND status = 'OPEN'
  `).run(id);
  
  const returnStatus = application.previous_status || 'PENDING_CONFIRMATION';
  const returnModule = application.previous_module || 'account_period';
  
  const newVersion = updateApplicationStatus(
    id,
    'RECHECKED',
    returnModule,
    null,
    'platform_reviewer',
    application.version,
    {
      abnormal_reason: null,
      previous_status: null,
      previous_module: null
    }
  );
  
  addProcessingRecord(
    id,
    returnModule,
    'RECHECK',
    '复查异常',
    application.status,
    'RECHECKED',
    user.username,
    user.role,
    remark || '异常已复查通过',
    newVersion
  );
  
  addAuditNote(id, 'RECHECK', user.username, user.role, remark || '异常已复查通过');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.post('/:id/reject', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  validateRolePermission(user.role, ['platform_reviewer']);
  validateStatus(application, ['PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION', 'RECHECKED']);
  
  if (version) {
    validateVersion(application, version);
  }
  
  const newVersion = updateApplicationStatus(
    id,
    'REJECTED',
    null,
    null,
    null,
    application.version
  );
  
  addProcessingRecord(
    id,
    null,
    'REJECT',
    '驳回',
    application.status,
    'REJECTED',
    user.username,
    user.role,
    remark || '授信申请被驳回',
    newVersion
  );
  
  addAuditNote(id, 'REJECT', user.username, user.role, remark || '授信申请被驳回');
  
  const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  res.json({
    application: {
      ...updated,
      roleText: getRoleText(updated.current_handler_role || ''),
      moduleText: getModuleText(updated.current_module || '')
    }
  });
});

router.use((err, req, res, next) => {
  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.message, code: err.code });
  }
  console.error(err);
  res.status(500).json({ error: '服务器内部错误', code: 'INTERNAL_ERROR' });
});

module.exports = router;

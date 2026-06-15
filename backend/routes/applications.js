const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');
const { UnifiedValidationChain } = require('../middleware/validation');
const { ValidationError } = require('../utils/validator');
const { getStatusText, getRoleText, getModuleText } = require('../utils/status');

function generateApplicationNo() {
  const date = new Date();
  const dateStr = date.getFullYear().toString() +
    (date.getMonth() + 1).toString().padStart(2, '0') +
    date.getDate().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `SQ${dateStr}${random}`;
}

function persistAuditNote(applicationId, action, operator, operatorRole, detail, batchId = null) {
  return db.prepare(`
    INSERT INTO audit_notes (application_id, batch_id, action, operator, operator_role, detail)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(applicationId || null, batchId, action, operator, operatorRole, detail || '');
}

function persistProcessingRecord(applicationId, moduleType, action, actionText, fromStatus, toStatus, handler, handlerRole, remark, version, evidenceRequired = 0, evidenceProvided = 0) {
  return db.prepare(`
    INSERT INTO processing_records (application_id, module_type, action, action_text, from_status, to_status, handler, handler_role, remark, evidence_required, evidence_provided, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, action, actionText, fromStatus, toStatus, handler, handlerRole, remark, evidenceRequired, evidenceProvided, version);
}

function persistException(applicationId, moduleType, reasonType, description, reportedBy) {
  return db.prepare(`
    INSERT INTO exception_reasons (application_id, module_type, reason_type, description, reported_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, reasonType, description, reportedBy);
}

function persistAttachment(applicationId, moduleType, evidenceType, fileName, fileUrl, uploadedBy) {
  return db.prepare(`
    INSERT INTO attachments (application_id, module_type, evidence_type, file_name, file_url, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(applicationId, moduleType, evidenceType, fileName, fileUrl, uploadedBy);
}

function updateApplicationStatusAndVersion(id, newStatus, newModule, handler, handlerRole, currentVersion, extraUpdates = {}) {
  const newVersion = currentVersion + 1;
  const statusText = getStatusText(newStatus);
  
  let updateSql = 'UPDATE credit_applications SET status = ?, status_text = ?, current_module = ?, current_handler = ?, current_handler_role = ?, version = ?, updated_at = CURRENT_TIMESTAMP';
  const params = [newStatus, statusText, newModule, handler, handlerRole, newVersion];
  
  for (const [key, value] of Object.entries(extraUpdates)) {
    updateSql += `, ${key} = ?`;
    params.push(value);
  }
  
  updateSql += ' WHERE id = ? AND version = ?';
  params.push(id, currentVersion);
  
  const result = db.prepare(updateSql).run(...params);
  
  if (result.changes === 0) {
    throw new ValidationError('数据已被修改，请刷新后重试', 'VERSION_CONFLICT');
  }
  
  return newVersion;
}

function countAttachmentsByModule(applicationId, moduleType) {
  return db.prepare(`
    SELECT COUNT(*) as count FROM attachments
    WHERE application_id = ? AND module_type = ?
  `).get(applicationId, moduleType).count;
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
  } else if (user.role === 'merchant_operations') {
    whereClauses.push("status IN ('ABNORMAL', 'PENDING_CORRECTION')");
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
    ORDER BY 
      CASE status 
        WHEN 'ABNORMAL' THEN 0
        WHEN 'PENDING_CORRECTION' THEN 1
        WHEN 'PENDING_CONFIRMATION' THEN 2
        WHEN 'ACCOUNT_PERIOD_PROCESSING' THEN 3
        WHEN 'LIMIT_REVIEW_PROCESSING' THEN 4
        WHEN 'PENDING_REVIEW' THEN 5
        WHEN 'EFFECTIVE_CONFIRMATION' THEN 6
        WHEN 'RECHECKED' THEN 7
        WHEN 'EFFECTIVE' THEN 8
        WHEN 'DRAFT' THEN 9
        ELSE 10
      END,
      created_at DESC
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
  } else if (user.role === 'merchant_operations') {
    whereClauses.push("status IN ('ABNORMAL', 'PENDING_CORRECTION')");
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
  
  res.json({ statistics: stats, total });
});

router.get('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (user.role === 'credit_clerk' && application.created_by !== user.username) {
    return res.status(403).json({ error: '无权查看此申请', code: 'PERMISSION_DENIED' });
  }
  
  const attachments = db.prepare('SELECT * FROM attachments WHERE application_id = ? ORDER BY module_type, created_at DESC').all(id);
  const records = db.prepare('SELECT * FROM processing_records WHERE application_id = ? ORDER BY created_at DESC').all(id);
  const exceptions = db.prepare('SELECT * FROM exception_reasons WHERE application_id = ? ORDER BY created_at DESC').all(id);
  const auditNotes = db.prepare('SELECT * FROM audit_notes WHERE application_id = ? ORDER BY created_at DESC').all(id);
  
  const attCount = {
    account_period: countAttachmentsByModule(id, 'account_period'),
    limit_review: countAttachmentsByModule(id, 'limit_review'),
    effective_confirmation: countAttachmentsByModule(id, 'effective_confirmation')
  };
  
  res.json({
    application: {
      ...application,
      roleText: getRoleText(application.current_handler_role || ''),
      moduleText: getModuleText(application.current_module || ''),
      attachment_counts: attCount
    },
    attachments,
    records: records.map(r => ({
      ...r,
      handlerRoleText: getRoleText(r.handler_role),
      moduleText: getModuleText(r.module_type || '')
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
  
  if (!['credit_clerk', 'credit_supervisor'].includes(user.role)) {
    return res.status(403).json({ error: '无权创建申请', code: 'PERMISSION_DENIED' });
  }
  
  if (!merchant_name || !merchant_name.trim()) {
    return res.status(400).json({ error: '商家名称不能为空', code: 'MISSING_FIELDS' });
  }
  
  const applicationNo = generateApplicationNo();
  
  const tx = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO credit_applications (application_no, merchant_name, credit_limit, account_period_days, created_by, created_by_role, source, offline_ledger_no)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      applicationNo,
      merchant_name.trim(),
      credit_limit || 0,
      account_period_days || 0,
      user.username,
      user.role,
      source,
      offline_ledger_no || null
    );
    
    const appId = result.lastInsertRowid;
    
    persistProcessingRecord(appId, null, 'CREATE', '创建申请', null, 'DRAFT', user.username, user.role, '创建授信申请', 1);
    persistAuditNote(appId, 'CREATE', user.username, user.role, `创建授信申请: ${merchant_name}，申请单号: ${applicationNo}，来源: ${source}${offline_ledger_no ? '，离线台账号: ' + offline_ledger_no : ''}`);
    
    return appId;
  });
  
  try {
    const appId = tx();
    const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(appId);
    
    res.status(201).json({
      application: {
        ...application,
        roleText: getRoleText(application.current_handler_role || ''),
        moduleText: getModuleText(application.current_module || '')
      }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '创建失败', code: 'CREATE_FAILED' });
  }
});

router.put('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { merchant_name, credit_limit, account_period_days, version } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (user.role === 'credit_clerk' && application.created_by !== user.username) {
    return res.status(403).json({ error: '无权编辑此申请', code: 'PERMISSION_DENIED' });
  }
  
  if (!['DRAFT', 'PENDING_CORRECTION'].includes(application.status)) {
    return res.status(400).json({ error: `当前状态${application.status_text}不允许编辑`, code: 'STATUS_CONFLICT' });
  }
  
  if (version !== undefined && version !== application.version) {
    return res.status(400).json({ error: '数据已被修改，请刷新后重试', code: 'VERSION_CONFLICT' });
  }
  
  const newVersion = application.version + 1;
  
  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE credit_applications
      SET merchant_name = ?, credit_limit = ?, account_period_days = ?, version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND version = ?
    `).run(
      merchant_name || application.merchant_name,
      credit_limit !== undefined ? credit_limit : application.credit_limit,
      account_period_days !== undefined ? account_period_days : application.account_period_days,
      newVersion,
      id,
      application.version
    );
    
    persistAuditNote(id, 'UPDATE', user.username, user.role,
      `更新授信申请: 商家=${merchant_name || application.merchant_name}, 额度=${credit_limit !== undefined ? credit_limit : application.credit_limit}, 账期=${account_period_days !== undefined ? account_period_days : application.account_period_days}天`
    );
  });
  
  try {
    tx();
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '更新失败', code: 'UPDATE_FAILED' });
  }
});

router.post('/:id/submit', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('SUBMIT', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const tx = db.transaction(() => {
      const newVersion = updateApplicationStatusAndVersion(
        id, 'PENDING_CONFIRMATION', 'account_period',
        null, 'credit_supervisor', application.version
      );
      
      persistProcessingRecord(id, 'account_period', 'SUBMIT', '提交申请',
        application.status, 'PENDING_CONFIRMATION',
        user.username, user.role, remark || '提交授信申请', newVersion);
      
      persistAuditNote(id, 'SUBMIT', user.username, user.role,
        `提交授信申请，备注: ${remark || '无'}，版本 v${application.version} → v${newVersion}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/process-account-period', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, credit_limit, account_period_days } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('PROCESS_ACCOUNT_PERIOD', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const attCount = countAttachmentsByModule(id, 'account_period');
    
    const tx = db.transaction(() => {
      const newVersion = updateApplicationStatusAndVersion(
        id, 'ACCOUNT_PERIOD_PROCESSING', 'account_period',
        user.username, user.role, application.version,
        {
          credit_limit: credit_limit !== undefined ? credit_limit : application.credit_limit,
          account_period_days: account_period_days !== undefined ? account_period_days : application.account_period_days
        }
      );
      
      persistProcessingRecord(id, 'account_period', 'PROCESS_ACCOUNT_PERIOD', '处理账期授信',
        application.status, 'ACCOUNT_PERIOD_PROCESSING',
        user.username, user.role, remark || '账期授信审核通过',
        newVersion, 1, attCount > 0 ? 1 : 0);
      
      persistAuditNote(id, 'PROCESS_ACCOUNT_PERIOD', user.username, user.role,
        `处理账期授信: 额度=${credit_limit !== undefined ? credit_limit : application.credit_limit}元, 账期=${account_period_days !== undefined ? account_period_days : application.account_period_days}天，备注: ${remark || '无'}，证据数: ${attCount}份`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/process-limit-review', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, credit_limit } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('PROCESS_LIMIT_REVIEW', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const tx = db.transaction(() => {
      const newVersion = updateApplicationStatusAndVersion(
        id, 'LIMIT_REVIEW_PROCESSING', 'limit_review',
        user.username, user.role, application.version,
        { credit_limit: credit_limit !== undefined ? credit_limit : application.credit_limit }
      );
      
      persistProcessingRecord(id, 'limit_review', 'PROCESS_LIMIT_REVIEW', '处理额度审核',
        application.status, 'LIMIT_REVIEW_PROCESSING',
        user.username, user.role, remark || '额度审核通过', newVersion);
      
      persistAuditNote(id, 'PROCESS_LIMIT_REVIEW', user.username, user.role,
        `处理额度审核: 额度=${credit_limit !== undefined ? credit_limit : application.credit_limit}元，备注: ${remark || '无'}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/submit-for-review', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('SUBMIT_FOR_REVIEW', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const tx = db.transaction(() => {
      const newVersion = updateApplicationStatusAndVersion(
        id, 'PENDING_REVIEW', 'effective_confirmation',
        null, 'platform_reviewer', application.version
      );
      
      persistProcessingRecord(id, 'effective_confirmation', 'SUBMIT_FOR_REVIEW', '提交复核',
        application.status, 'PENDING_REVIEW',
        user.username, user.role, remark || '提交平台复核', newVersion);
      
      persistAuditNote(id, 'SUBMIT_FOR_REVIEW', user.username, user.role,
        `提交平台复核，备注: ${remark || '无'}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/confirm-effective', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('CONFIRM_EFFECTIVE', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const attCount = countAttachmentsByModule(id, 'effective_confirmation');
    
    const tx = db.transaction(() => {
      const newVersion = updateApplicationStatusAndVersion(
        id, 'EFFECTIVE_CONFIRMATION', 'effective_confirmation',
        user.username, user.role, application.version
      );
      
      persistProcessingRecord(id, 'effective_confirmation', 'CONFIRM_EFFECTIVE', '生效确认',
        application.status, 'EFFECTIVE_CONFIRMATION',
        user.username, user.role, remark || '生效确认通过',
        newVersion, 1, attCount > 0 ? 1 : 0);
      
      persistAuditNote(id, 'CONFIRM_EFFECTIVE', user.username, user.role,
        `生效确认通过，备注: ${remark || '无'}，证据数: ${attCount}份`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/archive', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('ARCHIVE', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const tx = db.transaction(() => {
      const newVersion = updateApplicationStatusAndVersion(
        id, 'EFFECTIVE', null, null, null, application.version
      );
      
      persistProcessingRecord(id, null, 'ARCHIVE', '归档',
        application.status, 'EFFECTIVE',
        user.username, user.role, remark || '授信申请已生效归档', newVersion);
      
      persistAuditNote(id, 'ARCHIVE', user.username, user.role,
        `归档完成，授信生效，备注: ${remark || '无'}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/return-correction', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, reason, exception_types } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('RETURN_CORRECTION', req);
    validation.loadApplication(id).checkApplicationExists().checkReturnCorrectionNeedReason();
    const { application } = validation.checkVersion().execute();
    
    const tx = db.transaction(() => {
      const types = exception_types && exception_types.length > 0 ? exception_types : ['MISSING_MATERIAL'];
      
      for (const etype of types) {
        persistException(id, application.current_module || 'system', etype,
          `退回补正原因: ${reason}${remark ? '，说明: ' + remark : ''}`, user.username);
      }
      
      const newVersion = updateApplicationStatusAndVersion(
        id, 'PENDING_CORRECTION', application.current_module,
        application.created_by, 'credit_clerk', application.version,
        { audit_remark: reason + (remark ? '；' + remark : '') }
      );
      
      persistProcessingRecord(id, application.current_module, 'RETURN_CORRECTION', '退回补正',
        application.status, 'PENDING_CORRECTION',
        user.username, user.role,
        `原因: ${reason}${remark ? '；说明: ' + remark : ''}`,
        newVersion);
      
      persistAuditNote(id, 'RETURN_CORRECTION', user.username, user.role,
        `退回补正: 原因类型=[${types.join(', ')}], 原因说明: ${reason}${remark ? '；备注: ' + remark : ''}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/mark-abnormal', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, reason, reason_type, module_type } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('MARK_ABNORMAL', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    if (!reason || !reason.trim()) {
      throw new ValidationError('异常原因不能为空', 'MISSING_REASON');
    }
    
    const finalModuleType = module_type || application.current_module || 'system';
    const finalReasonType = reason_type || 'STATUS_CONFLICT';
    
    const tx = db.transaction(() => {
      persistException(id, finalModuleType, finalReasonType, reason, user.username);
      
      const newVersion = updateApplicationStatusAndVersion(
        id, 'ABNORMAL', finalModuleType,
        null, 'merchant_operations', application.version,
        {
          previous_status: application.status,
          previous_module: application.current_module,
          abnormal_reason: reason
        }
      );
      
      persistProcessingRecord(id, finalModuleType, 'MARK_ABNORMAL', '标记异常',
        application.status, 'ABNORMAL',
        user.username, user.role,
        `异常类型: ${finalReasonType}, 原因: ${reason}`,
        newVersion);
      
      persistAuditNote(id, 'MARK_ABNORMAL', user.username, user.role,
        `标记异常: 模块=${finalModuleType}, 类型=${finalReasonType}, 原因=${reason}，当前处理人已转至商家运营`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/recheck', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, exception_ids } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('RECHECK', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const tx = db.transaction(() => {
      if (exception_ids && exception_ids.length > 0) {
        db.prepare(`
          UPDATE exception_reasons
          SET status = 'RESOLVED', resolved_at = CURRENT_TIMESTAMP
          WHERE id IN (${exception_ids.map(() => '?').join(',')}) AND application_id = ?
        `).run(...exception_ids, id);
      } else {
        db.prepare(`
          UPDATE exception_reasons
          SET status = 'RESOLVED', resolved_at = CURRENT_TIMESTAMP
          WHERE application_id = ? AND status = 'OPEN'
        `).run(id);
      }
      
      const returnStatus = application.previous_status || 'PENDING_CONFIRMATION';
      const returnModule = application.previous_module || 'account_period';
      let returnHandler = null;
      let returnHandlerRole = null;
      
      if (['PENDING_CONFIRMATION', 'PENDING_CORRECTION', 'ACCOUNT_PERIOD_PROCESSING'].includes(returnStatus)) {
        returnHandlerRole = 'credit_supervisor';
      } else if (['LIMIT_REVIEW_PROCESSING'].includes(returnStatus)) {
        returnHandlerRole = 'credit_supervisor';
      } else if (['PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION', 'RECHECKED'].includes(returnStatus)) {
        returnHandlerRole = 'platform_reviewer';
      }
      
      const newVersion = updateApplicationStatusAndVersion(
        id, 'RECHECKED', returnModule,
        returnHandler, returnHandlerRole, application.version,
        { abnormal_reason: null, previous_status: null, previous_module: null }
      );
      
      persistProcessingRecord(id, returnModule, 'RECHECK', '复查异常',
        application.status, 'RECHECKED',
        user.username, user.role, remark || '异常已复查通过', newVersion);
      
      persistAuditNote(id, 'RECHECK', user.username, user.role,
        `复查异常: 已处理异常${exception_ids ? exception_ids.length + '条' : '全部'}, 流转至状态=${returnStatus}(${getStatusText(returnStatus)}), 模块=${returnModule}(${getModuleText(returnModule)}), 备注: ${remark || '无'}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/resolve-exception', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { exception_id, resolution, version, reason_type, description, auto_recheck } = req.body;

  try {
    const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    if (!application) {
      return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
    }

    if (application.status !== 'ABNORMAL') {
      return res.status(400).json({ error: '申请不在异常状态', code: 'STATUS_CONFLICT' });
    }

    if (!['merchant_operations', 'platform_reviewer'].includes(user.role)) {
      return res.status(403).json({ error: '无权处理异常', code: 'PERMISSION_DENIED' });
    }

    if (version === undefined || version === null || version === '') {
      throw new ValidationError('缺少版本号，请刷新页面后重试', 'MISSING_VERSION');
    }
    if (parseInt(version, 10) !== application.version) {
      throw new ValidationError(
        `版本冲突：当前版本v${application.version}，您的版本v${version}，请刷新后重试`,
        'VERSION_CONFLICT'
      );
    }

    if (!exception_id) {
      throw new ValidationError('请选择要处理的异常', 'MISSING_EXCEPTION');
    }

    if (!resolution || !resolution.trim()) {
      throw new ValidationError('请填写处理说明', 'MISSING_RESOLUTION');
    }

    const exception = db.prepare('SELECT * FROM exception_reasons WHERE id = ? AND application_id = ?').get(exception_id, id);
    if (!exception) {
      return res.status(404).json({ error: '异常记录不存在', code: 'NOT_FOUND' });
    }

    const finalReasonType = reason_type || exception.reason_type;
    const finalDescription = (description && description.trim()) ? description.trim() : exception.description;

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE exception_reasons
        SET status = 'RESOLVED',
            resolved_at = CURRENT_TIMESTAMP,
            reason_type = ?,
            description = ?,
            resolution_note = ?,
            resolved_by = ?
        WHERE id = ? AND application_id = ?
      `).run(
        finalReasonType,
        finalDescription,
        resolution.trim(),
        user.username,
        exception_id,
        id
      );

      persistAuditNote(id, 'RESOLVE_EXCEPTION', user.username, user.role,
        `处理异常#${exception_id}: 类型=${finalReasonType}, 描述=${finalDescription}, 处理说明: ${resolution.trim()}`);

      if (auto_recheck) {
        const returnStatus = application.previous_status || 'PENDING_CONFIRMATION';
        const returnModule = application.previous_module || 'account_period';
        let returnHandlerRole = 'credit_supervisor';
        if (['PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION', 'RECHECKED'].includes(returnStatus)) {
          returnHandlerRole = 'platform_reviewer';
        }

        db.prepare(`
          UPDATE exception_reasons
          SET status = 'RESOLVED', resolved_at = CURRENT_TIMESTAMP,
              resolution_note = COALESCE(resolution_note, ?),
              resolved_by = COALESCE(resolved_by, ?)
          WHERE application_id = ? AND status = 'OPEN'
        `).run(resolution.trim(), user.username, id);

        const newVersion = updateApplicationStatusAndVersion(
          id, 'RECHECKED', returnModule,
          null, returnHandlerRole, application.version,
          { abnormal_reason: null, previous_status: null, previous_module: null }
        );

        persistProcessingRecord(id, returnModule, 'RECHECK', '复查异常(处理时自动流转)',
          application.status, 'RECHECKED',
          user.username, user.role, `自动复查: ${resolution.trim()}`, newVersion);

        persistAuditNote(id, 'AUTO_RECHECK_AFTER_RESOLVE', user.username, user.role,
          `异常#${exception_id}处理后自动流转至 RECHECKED 状态`);
      }
    });

    tx();

    const updatedApp = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      message: '异常已处理',
      application: {
        ...updatedApp,
        roleText: getRoleText(updatedApp.current_handler_role || ''),
        moduleText: getModuleText(updatedApp.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.post('/:id/reject', authMiddleware, (req, res, next) => {
  const { id } = req.params;
  const user = req.user;
  const { version, remark, reason } = req.body;
  
  try {
    const validation = new UnifiedValidationChain('REJECT', req);
    validation.loadApplication(id).checkApplicationExists();
    const { application } = validation.checkVersion().execute();
    
    const finalReason = reason || remark || '申请不符合要求';
    
    const tx = db.transaction(() => {
      persistException(id, application.current_module || 'effective_confirmation', 'STATUS_CONFLICT',
        `驳回原因: ${finalReason}`, user.username);
      
      const newVersion = updateApplicationStatusAndVersion(
        id, 'REJECTED', null, null, null, application.version
      );
      
      persistProcessingRecord(id, null, 'REJECT', '驳回',
        application.status, 'REJECTED',
        user.username, user.role, `驳回原因: ${finalReason}`, newVersion);
      
      persistAuditNote(id, 'REJECT', user.username, user.role,
        `驳回申请: 原因=${finalReason}`);
      
      return newVersion;
    });
    
    tx();
    
    const updated = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    res.json({
      application: {
        ...updated,
        roleText: getRoleText(updated.current_handler_role || ''),
        moduleText: getModuleText(updated.current_module || '')
      }
    });
  } catch (e) { next(e); }
});

router.use((err, req, res, next) => {
  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.message, code: err.code });
  }
  console.error('Route Error:', err);
  res.status(500).json({ error: '服务器内部错误', code: 'INTERNAL_ERROR' });
});

module.exports = router;

const db = require('./db');

class ValidationError extends Error {
  constructor(message, code = 'VALIDATION_ERROR') {
    super(message);
    this.name = 'ValidationError';
    this.code = code;
  }
}

function validateRolePermission(userRole, allowedRoles) {
  if (!allowedRoles.includes(userRole)) {
    throw new ValidationError('无权执行此操作', 'PERMISSION_DENIED');
  }
}

function validateStatus(application, allowedStatuses) {
  if (!allowedStatuses.includes(application.status)) {
    throw new ValidationError(`当前状态${application.status_text}不允许此操作`, 'STATUS_CONFLICT');
  }
}

function validateVersion(application, expectedVersion) {
  if (application.version !== expectedVersion) {
    throw new ValidationError('数据已被修改，请刷新后重试', 'VERSION_CONFLICT');
  }
}

function validateCurrentHandler(application, username) {
  if (application.current_handler && application.current_handler !== username) {
    throw new ValidationError(`当前处理人为 ${application.current_handler}，您无权操作`, 'HANDLER_MISMATCH');
  }
}

function validateRequiredFields(data, fields) {
  const missing = fields.filter(f => !data[f]);
  if (missing.length > 0) {
    throw new ValidationError(`缺少必填字段: ${missing.join(', ')}`, 'MISSING_FIELDS');
  }
}

function validateEvidence(applicationId, moduleType) {
  const attachments = db.prepare(`
    SELECT COUNT(*) as count FROM attachments
    WHERE application_id = ? AND module_type = ?
  `).get(applicationId, moduleType);

  if (attachments.count === 0) {
    throw new ValidationError('缺少必要的证据材料', 'EVIDENCE_MISSING');
  }
}

function validateDuplicateSubmit(application, action) {
  const recentRecord = db.prepare(`
    SELECT id FROM processing_records
    WHERE application_id = ? AND action = ?
    ORDER BY created_at DESC LIMIT 1
  `).get(application.id, action);

  if (recentRecord && recentRecord.version === application.version) {
    throw new ValidationError('请勿重复提交', 'DUPLICATE_SUBMIT');
  }
}

function validateAccountPeriodMaterials(applicationId) {
  const requiredTypes = ['business_license', 'tax_certificate', 'financial_statement'];
  const attachments = db.prepare(`
    SELECT evidence_type FROM attachments
    WHERE application_id = ? AND module_type = 'account_period'
  `).all(applicationId);

  const existingTypes = attachments.map(a => a.evidence_type);
  const missing = requiredTypes.filter(t => !existingTypes.includes(t));

  if (missing.length > 0) {
    const typeNames = {
      business_license: '营业执照',
      tax_certificate: '税务登记证',
      financial_statement: '财务报表'
    };
    const missingNames = missing.map(t => typeNames[t] || t).join('、');
    throw new ValidationError(`账期授信材料不完整，缺少: ${missingNames}`, 'MISSING_MATERIAL');
  }
}

function validateLimitReviewTimeline(application) {
  if (application.status === 'PENDING_CONFIRMATION' || application.status === 'ACCOUNT_PERIOD_PROCESSING') {
    return;
  }
  
  const reviewRecord = db.prepare(`
    SELECT created_at FROM processing_records
    WHERE application_id = ? AND action = 'PROCESS_LIMIT_REVIEW'
    ORDER BY created_at DESC LIMIT 1
  `).get(application.id);

  if (reviewRecord) {
    const reviewTime = new Date(reviewRecord.created_at).getTime();
    const now = Date.now();
    const hoursPassed = (now - reviewTime) / (1000 * 60 * 60);
    
    if (hoursPassed > 48) {
      throw new ValidationError('额度审核已超时（超过48小时）', 'OVERTIME');
    }
  }
}

function validateEffectiveConfirmationEvidence(applicationId) {
  const requiredTypes = ['contract', 'approval_doc', 'signature'];
  const attachments = db.prepare(`
    SELECT evidence_type FROM attachments
    WHERE application_id = ? AND module_type = 'effective_confirmation'
  `).all(applicationId);

  const existingTypes = attachments.map(a => a.evidence_type);
  const missing = requiredTypes.filter(t => !existingTypes.includes(t));

  if (missing.length > 0) {
    const typeNames = {
      contract: '授信合同',
      approval_doc: '审批文件',
      signature: '签字确认'
    };
    const missingNames = missing.map(t => typeNames[t] || t).join('、');
    throw new ValidationError(`生效确认证据不完整，缺少: ${missingNames}`, 'EVIDENCE_MISSING');
  }
}

function validateDuplicateBackfill(applicationNo, source) {
  const existing = db.prepare(`
    SELECT id, source FROM credit_applications WHERE application_no = ?
  `).get(applicationNo);

  if (existing && existing.source === 'OFFLINE_IMPORT' && source === 'OFFLINE_IMPORT') {
    throw new ValidationError(`申请单号 ${applicationNo} 已存在，禁止重复回填`, 'DUPLICATE_BACKFILL');
  }

  if (existing && existing.source !== source) {
    throw new ValidationError(`申请单号 ${applicationNo} 已存在${existing.source === 'ONLINE' ? '线上' : '线下'}记录，存在线上线下冲突`, 'ONLINE_OFFLINE_CONFLICT');
  }
}

function validateOverwrite(applicationId, batchId) {
  const app = db.prepare('SELECT import_batch_id FROM credit_applications WHERE id = ?').get(applicationId);
  if (app && app.import_batch_id && app.import_batch_id !== batchId) {
    throw new ValidationError('该申请已被其他批次导入，禁止覆盖', 'OVERWRITE_REQUEST');
  }
}

module.exports = {
  ValidationError,
  validateRolePermission,
  validateStatus,
  validateVersion,
  validateCurrentHandler,
  validateRequiredFields,
  validateEvidence,
  validateDuplicateSubmit,
  validateAccountPeriodMaterials,
  validateLimitReviewTimeline,
  validateEffectiveConfirmationEvidence,
  validateDuplicateBackfill,
  validateOverwrite
};

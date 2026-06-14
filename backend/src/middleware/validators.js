import { canTransition, canPerformAction, ROLES } from '../auth/roles.js';

export const EVIDENCE_LABELS = {
  customer_application: '客户申请单',
  identity_verification: '身份核验记录',
  site_survey: '现场勘查记录',
  meter_replacement: '气表更换作业单',
  construction_dispatch: '施工派单凭证',
  acceptance_confirmation: '验收确认单',
  material_supplement: '补件材料',
  customer_signature: '用户签字确认',
  timeout_warning: '超时预警通知',
  correction_notice: '退回补正通知书',
  receipt_confirmation: '收料回单',
  pressure_test: '试压合格记录',
  other: '其他附件',
};

export function createException(db, opts = {}) {
  const { applicationId, batchOperationId, importBatchId, type, detail } = opts;
  if (!type || !detail) return null;
  const stmt = db.prepare(`
    INSERT INTO processing_exceptions (id, application_id, batch_operation_id, import_batch_id, exception_type, exception_detail)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const id = 'exc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  stmt.run(id, applicationId || null, batchOperationId || null, importBatchId || null, type, detail);
  return id;
}

export function validateRole(context, requiredRoles) {
  const role = context.get('role');
  if (!role) return { valid: false, error: '未提供角色信息' };
  if (requiredRoles && !requiredRoles.includes(role)) {
    return { valid: false, error: '越权操作：当前角色无权限执行此操作' };
  }
  return { valid: true };
}

export function validateVersion(db, applicationId, expectedVersion, opts = {}) {
  const app = db.prepare('SELECT version, current_status, dispatch_verified FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) return { valid: false, error: '换表申请不存在', code: 'not_found' };
  if (expectedVersion !== undefined && app.version !== expectedVersion) {
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'version_conflict', detail: `版本冲突：预期${expectedVersion}当前${app.version}` });
    return { valid: false, error: '版本冲突：数据已被更新，请刷新后重试', code: 'version_conflict', application: app };
  }
  return { valid: true, application: app };
}

export function validateStatusTransition(db, applicationId, fromStatus, toStatus, role, opts = {}) {
  const app = db.prepare('SELECT id, current_status, current_handler, dispatch_verified FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) return { valid: false, error: '换表申请不存在', code: 'not_found' };
  if (fromStatus && app.current_status !== fromStatus) {
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'status_conflict', detail: `状态冲突：当前${app.current_status}，预期${fromStatus}` });
    return { valid: false, error: `状态冲突：当前状态已变更为「${app.current_status}」，请刷新后重试`, code: 'status_conflict', application: app };
  }
  if (fromStatus && toStatus && fromStatus !== toStatus && !canTransition(fromStatus, toStatus, role)) {
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'permission_denied', detail: `越权：${role}从${fromStatus}到${toStatus}` });
    return { valid: false, error: '越权操作：当前角色无权执行此状态变更', code: 'permission_denied', application: app };
  }
  return { valid: true, application: app };
}

export function validateActionPermission(db, action, role, applicationId, opts = {}) {
  if (!canPerformAction(action, role)) {
    if (applicationId) {
      createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'permission_denied', detail: `越权：${role}执行${action}` });
    }
    return { valid: false, error: '越权操作：当前角色无权执行此操作', code: 'permission_denied' };
  }
  return { valid: true };
}

export function validateHandler(db, applicationId, userId, opts = {}) {
  const app = db.prepare('SELECT id, current_handler, assignee FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) return { valid: false, error: '换表申请不存在', code: 'not_found' };
  if (app.current_handler && app.current_handler !== userId) {
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'permission_denied', detail: `处理人越权：当前处理人${app.current_handler}，操作人${userId}` });
    return { valid: false, error: '越权操作：此单据当前由其他人员处理中', code: 'handler_mismatch', application: app };
  }
  return { valid: true, application: app };
}

export function validateRequiredEvidence(db, applicationId, requiredTypes, opts = {}) {
  if (!requiredTypes || requiredTypes.length === 0) return { valid: true };
  const placeholders = requiredTypes.map(() => '?').join(',');
  const evidences = db.prepare(`
    SELECT DISTINCT evidence_type FROM attachments WHERE application_id = ? AND evidence_type IN (${placeholders})
  `).all(applicationId, ...requiredTypes);
  const existingTypes = evidences.map(e => e.evidence_type);
  const missing = requiredTypes.filter(t => !existingTypes.includes(t));
  if (missing.length > 0) {
    const labels = missing.map(t => EVIDENCE_LABELS[t] || t).join('、');
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'evidence_missing', detail: `缺少证据：${missing.join(',')}` });
    return { valid: false, error: `缺少必填证据材料：${labels}，请先上传`, code: 'evidence_missing', missing };
  }
  return { valid: true };
}

export function validateDispatchVerified(db, applicationId, opts = {}) {
  const app = db.prepare('SELECT id, dispatch_verified FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) return { valid: false, error: '换表申请不存在', code: 'not_found' };
  if (!app.dispatch_verified) {
    const cnt = db.prepare("SELECT COUNT(*) as cnt FROM attachments WHERE application_id = ? AND evidence_type = 'construction_dispatch'").get(applicationId).cnt;
    if (cnt === 0) {
      createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'dispatch_not_verified', detail: '施工派单未核对且未上传凭证' });
      return { valid: false, error: '验收前必须完成施工派单核对，请先上传施工派单凭证并完成核对', code: 'dispatch_not_verified' };
    }
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'dispatch_not_verified', detail: '施工派单凭证已上传但未执行核对动作' });
    return { valid: false, error: '验收前必须完成施工派单核对动作（安检主管已上传派单凭证但尚未确认核对）', code: 'dispatch_not_verified' };
  }
  return { valid: true };
}

export function checkDuplicateSubmission(db, applicationId, actionType, opts = {}) {
  const recent = db.prepare(`
    SELECT id FROM processing_records
    WHERE application_id = ? AND action_type = ?
    AND operation_at > datetime('now', '-5 seconds')
    ORDER BY operation_at DESC LIMIT 1
  `).get(applicationId, actionType);
  if (recent) {
    createException(db, { applicationId, batchOperationId: opts.batchOperationId, type: 'duplicate_submission', detail: `5秒内重复${actionType}` });
    return { isDuplicate: true, error: '操作过于频繁，请勿重复提交', code: 'duplicate_submission' };
  }
  return { isDuplicate: false };
}

export function checkDataConflict(db, applicationId, offlineLedgerNo, opts = {}) {
  if (!offlineLedgerNo) return { hasConflict: false };
  const existing = db.prepare(`
    SELECT id FROM import_batches
    WHERE offline_ledger_no = ? AND id != (SELECT batch_id FROM meter_replace_applications WHERE id = ?)
  `).get(offlineLedgerNo, applicationId || '');
  if (existing) {
    createException(db, { applicationId, importBatchId: opts.importBatchId, type: 'data_conflict', detail: `离线台账冲突：${offlineLedgerNo}` });
    return { hasConflict: true, error: '离线台账号冲突，该台账已存在于其他批次', code: 'data_conflict' };
  }
  return { hasConflict: false };
}

export function validateOperationContext(db, params = {}, opts = {}) {
  const { applicationId, action, fromStatus, toStatus, version, userId, role, evidenceRequirements, requireDispatchVerified } = params;
  if (action) {
    const r = validateActionPermission(db, action, role, applicationId, opts);
    if (!r.valid) return r;
  }
  if (version !== undefined) {
    const r = validateVersion(db, applicationId, version, opts);
    if (!r.valid) return r;
  }
  if (fromStatus || toStatus) {
    const r = validateStatusTransition(db, applicationId, fromStatus, toStatus, role, opts);
    if (!r.valid) return r;
  }
  if (userId) {
    const r = validateHandler(db, applicationId, userId, opts);
    if (!r.valid) return r;
  }
  if (requireDispatchVerified) {
    const r = validateDispatchVerified(db, applicationId, opts);
    if (!r.valid) return r;
  }
  if (evidenceRequirements && evidenceRequirements.length) {
    const r = validateRequiredEvidence(db, applicationId, evidenceRequirements, opts);
    if (!r.valid) return r;
  }
  const app = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(applicationId);
  return { valid: true, application: app };
}

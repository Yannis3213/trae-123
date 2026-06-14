import { getDb } from '../db/connection.js';
import { canTransition, canPerformAction, ROLES } from '../auth/roles.js';

export const EVIDENCE_LABELS = {
  meter_replacement: '气表更换作业单',
  safety_inspection: '安检合格报告',
  construction_dispatch: '施工派单凭证',
  acceptance_confirmation: '验收确认单',
  material_supplement: '补件材料',
  customer_signature: '用户签字确认',
  timeout_warning: '超时预警通知',
  correction_notice: '退回补正通知书',
  receipt_confirmation: '收料回单',
  id_verification: '身份核验记录',
  pressure_test: '试压合格记录',
  other: '其他附件',
};

export function createException(applicationId, type, detail, db) {
  const stmt = db.prepare(`
    INSERT INTO processing_exceptions (id, application_id, exception_type, exception_detail)
    VALUES (?, ?, ?, ?)
  `);
  const id = 'exc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  stmt.run(id, applicationId, type, detail);
  return id;
}

export function validateRole(context, requiredRoles) {
  const role = context.get('role');
  if (!role) {
    return { valid: false, error: '未提供角色信息' };
  }
  if (requiredRoles && !requiredRoles.includes(role)) {
    return { valid: false, error: `越权操作：当前角色无权限执行此操作` };
  }
  return { valid: true };
}

export function validateVersion(applicationId, expectedVersion, db) {
  const app = db.prepare('SELECT version, current_status FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) {
    return { valid: false, error: '换表申请不存在' };
  }
  if (app.version !== expectedVersion) {
    createException(applicationId, 'version_conflict', `版本冲突：预期版本${expectedVersion}，当前版本${app.version}`, db);
    return { valid: false, error: `版本冲突：数据已被更新，请刷新后重试` };
  }
  return { valid: true, application: app };
}

export function validateStatusTransition(applicationId, fromStatus, toStatus, role, db) {
  const app = db.prepare('SELECT id, current_status, current_handler FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) {
    return { valid: false, error: '换表申请不存在' };
  }
  if (app.current_status !== fromStatus) {
    createException(applicationId, 'status_conflict', `状态冲突：当前状态${app.current_status}，操作预期${fromStatus}`, db);
    return { valid: false, error: `状态冲突：当前状态已变更为「${app.current_status}」，请刷新后重试` };
  }
  if (!canTransition(fromStatus, toStatus, role)) {
    createException(applicationId, 'permission_denied', `越权操作：角色${role}无权从${fromStatus}变更为${toStatus}`, db);
    return { valid: false, error: `越权操作：当前角色无权执行此状态变更` };
  }
  return { valid: true, application: app };
}

export function validateActionPermission(action, role, applicationId, db) {
  if (!canPerformAction(action, role)) {
    if (applicationId) {
      createException(applicationId, 'permission_denied', `越权操作：角色${role}无权执行${action}`, db);
    }
    return { valid: false, error: `越权操作：当前角色无权执行此操作` };
  }
  return { valid: true };
}

export function validateHandler(applicationId, userId, db) {
  const app = db.prepare('SELECT id, current_handler, assignee FROM meter_replace_applications WHERE id = ?').get(applicationId);
  if (!app) {
    return { valid: false, error: '换表申请不存在' };
  }
  if (app.current_handler && app.current_handler !== userId) {
    createException(applicationId, 'permission_denied', `越权操作：当前处理人${app.current_handler}，操作人${userId}`, db);
    return { valid: false, error: `越权操作：此单据当前由其他人员处理中` };
  }
  return { valid: true, application: app };
}

export function validateRequiredEvidence(applicationId, requiredTypes, db) {
  if (!requiredTypes || requiredTypes.length === 0) {
    return { valid: true };
  }
  const placeholders = requiredTypes.map(() => '?').join(',');
  const evidences = db.prepare(`
    SELECT DISTINCT evidence_type FROM attachments WHERE application_id = ? AND evidence_type IN (${placeholders})
  `).all(applicationId, ...requiredTypes);
  const existingTypes = evidences.map(e => e.evidence_type);
  const missing = requiredTypes.filter(t => !existingTypes.includes(t));
  if (missing.length > 0) {
    const missingLabels = missing.map(t => EVIDENCE_LABELS[t] || t).join('、');
    createException(applicationId, 'evidence_missing', `缺少必填证据：${missing.join(',')}`, db);
    return { valid: false, error: `缺少必填证据材料：${missingLabels}，请先上传` };
  }
  return { valid: true };
}

export function checkDuplicateSubmission(applicationId, actionType, db) {
  const recent = db.prepare(`
    SELECT id FROM processing_records
    WHERE application_id = ? AND action_type = ?
    AND operation_at > datetime('now', '-5 seconds')
    ORDER BY operation_at DESC LIMIT 1
  `).get(applicationId, actionType);
  if (recent) {
    createException(applicationId, 'duplicate_submission', `重复提交：5秒内重复${actionType}操作`, db);
    return { isDuplicate: true, error: '操作过于频繁，请勿重复提交' };
  }
  return { isDuplicate: false };
}

export function checkDataConflict(applicationId, offlineLedgerNo, db) {
  const existing = db.prepare(`
    SELECT id FROM import_batches
    WHERE offline_ledger_no = ? AND id != (SELECT batch_id FROM meter_replace_applications WHERE id = ?)
  `).get(offlineLedgerNo || '', applicationId);
  if (existing) {
    createException(applicationId, 'data_conflict', `离线台账冲突：${offlineLedgerNo}已存在于其他批次`, db);
    return { hasConflict: true, error: '离线台账号冲突，该台账已存在于其他批次' };
  }
  return { hasConflict: false };
}

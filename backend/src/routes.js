import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { getDb, initDbEngine } from './db/connection.js';
import { initDatabase } from './db/init.js';
import { EVIDENCE_REQUIREMENTS } from './db/schema.js';
import { ROLES, ROLE_LABELS, STATUS_LABELS, EVIDENCE_TYPE_LABELS } from './auth/roles.js';
import {
  validateOperationContext, validateActionPermission, checkDuplicateSubmission,
  checkDataConflict, validateRequiredEvidence, validateDispatchVerified,
  validateVersion, validateStatusTransition, createException,
} from './middleware/validators.js';

const app = new Hono();
const FRONTEND_PORT = process.env.FRONTEND_PORT || 3105;
const BACKEND_PORT = process.env.BACKEND_PORT || 8105;
const FRONTEND_ORIGINS = [
  `http://localhost:${FRONTEND_PORT}`,
  `http://127.0.0.1:${FRONTEND_PORT}`,
];

app.use('*', cors({
  origin: FRONTEND_ORIGINS,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-User-Id', 'X-User-Role', 'X-Role'],
  exposeHeaders: ['Content-Length'],
  credentials: true,
  maxAge: 86400,
}));

app.use('*', async (c, next) => {
  const userId = c.req.header('X-User-Id');
  const role = c.req.header('X-User-Role') || c.req.header('X-Role');
  c.set('userId', userId);
  c.set('role', role);
  c.set('db', await getDb());
  await next();
});

app.get('/api/health', (c) => c.json({ status: 'ok', port: BACKEND_PORT, time: new Date().toISOString() }));

app.post('/api/db/init', async (c) => {
  const result = await initDatabase();
  return c.json({ success: true, data: result });
});

app.get('/api/meta/labels', (c) => c.json({
  roles: ROLE_LABELS,
  statuses: STATUS_LABELS,
  evidenceTypes: EVIDENCE_TYPE_LABELS,
}));

app.post('/api/auth/login', async (c) => {
  const db = c.get('db');
  const { username, password } = await c.req.json();
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (!user) return c.json({ success: false, error: '账号或密码错误' }, 401);
  return c.json({ success: true, data: { id: user.id, username: user.username, realName: user.real_name, role: user.role } });
});

app.get('/api/users', (c) => {
  const db = c.get('db');
  const users = db.prepare('SELECT id, username, real_name, role FROM users').all();
  return c.json({ success: true, data: users.map(u => ({ id: u.id, username: u.username, realName: u.real_name, role: u.role, roleLabel: ROLE_LABELS[u.role] })) });
});

app.get('/api/applications', (c) => {
  const db = c.get('db');
  const { status, handler, batch, keyword = '', dispatchVerified } = c.req.query();
  let sql = `SELECT a.*, u.real_name as handler_name, u2.real_name as assignee_name,
    b.batch_no, u3.real_name as dispatch_verifier_name FROM meter_replace_applications a
    LEFT JOIN users u ON a.current_handler = u.id
    LEFT JOIN users u2 ON a.assignee = u2.id
    LEFT JOIN import_batches b ON a.batch_id = b.id
    LEFT JOIN users u3 ON a.dispatch_verified_by = u3.id WHERE 1=1`;
  const params = [];
  if (status) { sql += ' AND a.current_status = ?'; params.push(status); }
  if (handler) { sql += ' AND a.current_handler = ?'; params.push(handler); }
  if (batch) { sql += ' AND a.batch_id = ?'; params.push(batch); }
  if (dispatchVerified !== undefined) { sql += ' AND a.dispatch_verified = ?'; params.push(dispatchVerified === '1' ? 1 : 0); }
  if (keyword) {
    sql += ' AND (a.customer_name LIKE ? OR a.application_no LIKE ? OR a.old_meter_no LIKE ? OR a.customer_address LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  sql += ' ORDER BY a.created_at DESC';
  const rows = db.prepare(sql).all(...params);
  const data = rows.map(r => ({
    id: r.id, applicationNo: r.application_no, batchNo: r.batch_no,
    customerName: r.customer_name, customerAddress: r.customer_address,
    customerPhone: r.customer_phone, oldMeterNo: r.old_meter_no,
    newMeterNo: r.new_meter_no, meterType: r.meter_type,
    replaceReason: r.replace_reason, deadlineDate: r.deadline_date,
    currentStatus: r.current_status, currentStatusLabel: STATUS_LABELS[r.current_status],
    handlerId: r.current_handler, handlerName: r.handler_name,
    assigneeId: r.assignee, assigneeName: r.assignee_name,
    dispatchVerified: !!r.dispatch_verified, dispatchVerifiedAt: r.dispatch_verified_at,
    dispatchVerifiedBy: r.dispatch_verified_by, dispatchVerifierName: r.dispatch_verifier_name,
    exceptionReason: r.exception_reason, nextAction: r.next_action,
    version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
  }));
  const stats = db.prepare(`SELECT current_status, COUNT(*) as cnt FROM meter_replace_applications GROUP BY current_status`).all();
  const statsMap = {}; for (const s of stats) statsMap[s.current_status] = s.cnt;
  const dstat = db.prepare('SELECT dispatch_verified, COUNT(*) as cnt FROM meter_replace_applications GROUP BY dispatch_verified').all();
  return c.json({ success: true, data, stats: { byStatus: statsMap, byDispatchVerified: dstat, total: data.length } });
});

app.get('/api/applications/:id', (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const a = db.prepare(`SELECT a.*, b.batch_no, b.source as batch_source, b.offline_ledger_no,
    u1.real_name as handler_name, u2.real_name as assignee_name, u3.real_name as dispatch_verifier_name
    FROM meter_replace_applications a
    LEFT JOIN import_batches b ON a.batch_id = b.id
    LEFT JOIN users u1 ON a.current_handler = u1.id
    LEFT JOIN users u2 ON a.assignee = u2.id
    LEFT JOIN users u3 ON a.dispatch_verified_by = u3.id WHERE a.id = ?`).get(id);
  if (!a) return c.json({ success: false, error: '申请不存在' }, 404);
  const attachments = db.prepare('SELECT att.*, u.real_name as uploader_name FROM attachments att LEFT JOIN users u ON att.uploaded_by = u.id WHERE att.application_id = ? ORDER BY att.uploaded_at DESC').all(id);
  const records = db.prepare('SELECT pr.*, u.real_name as operator_name FROM processing_records pr LEFT JOIN users u ON pr.operator_id = u.id WHERE pr.application_id = ? ORDER BY pr.operation_at DESC').all(id);
  const audits = db.prepare('SELECT an.*, u.real_name as user_name FROM audit_notes an LEFT JOIN users u ON an.user_id = u.id WHERE an.application_id = ? ORDER BY an.created_at DESC').all(id);
  const exceptions = db.prepare('SELECT pe.*, u.real_name as handler_name FROM processing_exceptions pe LEFT JOIN users u ON pe.handler_id = u.id WHERE pe.application_id = ? OR pe.batch_operation_id IN (SELECT DISTINCT batch_operation_id FROM processing_records WHERE application_id = ?) ORDER BY pe.created_at DESC LIMIT 50').all(id, id);
  const evSum = {};
  for (const t of ['customer_application','identity_verification','site_survey','meter_replacement','construction_dispatch','acceptance_confirmation','pressure_test']) {
    evSum[t] = attachments.filter(x => x.evidence_type === t).map(x => ({ id: x.id, fileName: x.file_name, uploadedAt: x.uploaded_at, uploaderName: x.uploader_name }));
  }
  return c.json({ success: true, data: {
    application: {
      id: a.id, applicationNo: a.application_no, batchNo: a.batch_no, batchSource: a.batch_source, offlineLedgerNo: a.offline_ledger_no,
      customerName: a.customer_name, customerAddress: a.customer_address, customerPhone: a.customer_phone,
      oldMeterNo: a.old_meter_no, newMeterNo: a.new_meter_no, meterType: a.meter_type,
      replaceReason: a.replace_reason, deadlineDate: a.deadline_date,
      currentStatus: a.current_status, currentStatusLabel: STATUS_LABELS[a.current_status],
      handlerId: a.current_handler, handlerName: a.handler_name,
      assigneeId: a.assignee, assigneeName: a.assignee_name,
      dispatchVerified: !!a.dispatch_verified, dispatchVerifiedAt: a.dispatch_verified_at,
      dispatchVerifiedBy: a.dispatch_verified_by, dispatchVerifierName: a.dispatch_verifier_name,
      exceptionReason: a.exception_reason, nextAction: a.next_action,
      version: a.version, createdAt: a.created_at, updatedAt: a.updated_at,
    },
    attachments: attachments.map(x => ({ id:x.id, evidenceType:x.evidence_type, evidenceTypeLabel:EVIDENCE_TYPE_LABELS[x.evidence_type], fileName:x.file_name, fileUrl:x.file_url, fileSize:x.file_size, uploadedBy:x.uploaded_by, uploaderName:x.uploader_name, uploadedAt:x.uploaded_at, remark:x.remark })),
    records: records.map(x => ({ id:x.id, actionType:x.action_type, fromStatus:x.from_status?STATUS_LABELS[x.from_status]:null, toStatus:x.to_status?STATUS_LABELS[x.to_status]:null, operatorId:x.operator_id, operatorName:x.operator_name, operatorRole:x.operator_role, remark:x.remark, operationAt:x.operation_at, batchOperationId:x.batch_operation_id, versionBefore:x.version_before, versionAfter:x.version_after })),
    audits: audits.map(x => ({ id:x.id, content:x.content, noteType:x.note_type, userId:x.user_id, userName:x.user_name, userRole:x.user_role, createdAt:x.created_at })),
    exceptions: exceptions.map(x => ({ id:x.id, applicationId:x.application_id, batchOperationId:x.batch_operation_id, importBatchId:x.import_batch_id, exceptionType:x.exception_type, errorCode:x.error_code, detail:x.exception_detail, retryable:!!x.retryable, versionBefore:x.version_before, versionAfter:x.version_after, operatorId:x.operator_id, operatorRole:x.operator_role, isResolved:!!x.is_resolved, resolution:x.resolution, createdAt:x.created_at })),
    evidenceSummary: evSum,
  }});
});

function genId(prefix) { return prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8); }

function addProcessingRecord(db, applicationId, actionType, fromStatus, toStatus, operatorId, operatorRole, remark, vb, va, batchOperationId) {
  const stmt = db.prepare(`INSERT INTO processing_records (id, application_id, action_type, from_status, to_status, operator_id, operator_role, remark, version_before, version_after, batch_operation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  stmt.run(genId('pr'), applicationId, actionType, fromStatus || null, toStatus || null, operatorId, operatorRole, remark || null, vb, va, batchOperationId || null);
}

function addProcessingException(db, { applicationId, batchOperationId, importBatchId, exceptionType, errorCode, detail, retryable, versionBefore, versionAfter, operatorId, operatorRole }) {
  const stmt = db.prepare(`INSERT INTO processing_exceptions (id, application_id, batch_operation_id, import_batch_id, exception_type, error_code, exception_detail, retryable, version_before, version_after, operator_id, operator_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  stmt.run(genId('pe'), applicationId || null, batchOperationId || null, importBatchId || null, exceptionType || 'data_conflict', errorCode || null, detail || '', retryable ? 1 : 0, versionBefore ?? null, versionAfter ?? null, operatorId || null, operatorRole || null);
}

function runTx(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch(_){}
    throw e;
  }
}

function requiredEvidenceFor(db, status, role) {
  return EVIDENCE_REQUIREMENTS.filter(r => r.status === status && r.role === role).map(r => r.required_evidence);
}

function applyApplicationUpdates(db, id, fields, newVersion) {
  const updates = [];
  const params = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) {
      updates.push(`${k} = ?`);
      params.push(v);
    }
  }
  updates.push('version = ?');
  params.push(newVersion);
  updates.push("updated_at = datetime('now', 'localtime')");
  params.push(id);
  if (updates.length > 0) {
    db.prepare(`UPDATE meter_replace_applications SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }
}

function errorCodeToRetryable(code) {
  return code === 'version_conflict' || code === 'status_conflict' || code === 'handler_mismatch' || code === 'evidence_missing' || code === 'dispatch_not_verified';
}

app.post('/api/applications/:id/action', async (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const userId = c.get('userId');
  const role = c.get('role');
  const body = await c.req.json();
  const { action, fromStatus, toStatus, version, remark, assigneeId, exceptionReason, nextAction, auditNote } = body;

  if (!userId || !role) return c.json({ success:false, error:'缺少认证信息，请先登录' }, 401);
  const dup = checkDuplicateSubmission(db, id, action);
  if (dup.isDuplicate) return c.json({ success:false, error: dup.error }, 409);

  let txResult;
  try {
    const tx = () => {
      const curr = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(id);
      if (!curr) return { ok:false, error:'申请不存在', status:404 };
      const evidenceReqs = requiredEvidenceFor(db, curr.current_status, role);
      const requireDispatchVerified = action === 'confirm_acceptance';
      const ctx = validateOperationContext(db, {
        applicationId: id, action, fromStatus, toStatus, version, userId, role,
        evidenceRequirements: evidenceReqs, requireDispatchVerified,
      });
      if (!ctx.valid) return { ok:false, error: ctx.error, status: ctx.code === 'permission_denied' || ctx.code === 'handler_mismatch' ? 403 : (ctx.code === 'version_conflict' || ctx.code === 'status_conflict' ? 409 : 400) };

      const app = ctx.application;
      const newVersion = app.version + 1;
      const fields = {};
      if (toStatus) fields.current_status = toStatus;
      if (assigneeId) { fields.assignee = assigneeId; fields.current_handler = assigneeId; }
      if (exceptionReason !== undefined) fields.exception_reason = exceptionReason;
      if (nextAction !== undefined) fields.next_action = nextAction;

      if (action === 'verify_dispatch') {
        const dispatchAtts = db.prepare("SELECT COUNT(*) as cnt FROM attachments WHERE application_id = ? AND evidence_type = 'construction_dispatch'").get(id).cnt;
        if (dispatchAtts === 0) return { ok:false, error:'施工派单核对失败：请先上传施工派单凭证', status:400 };
        fields.dispatch_verified = 1;
        fields.dispatch_verified_at = new Date().toISOString().replace('T',' ').slice(0,19);
        fields.dispatch_verified_by = userId;
      }

      applyApplicationUpdates(db, id, fields, newVersion);
      addProcessingRecord(db, id, action, fromStatus || app.current_status, toStatus || app.current_status, userId, role, remark || null, app.version, newVersion, null);

      if (auditNote) {
        db.prepare('INSERT INTO audit_notes (id, application_id, user_id, user_role, content) VALUES (?, ?, ?, ?, ?)').run(genId('an'), id, userId, role, auditNote);
      }
      const app2 = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(id);
      return { ok:true, version:newVersion, app:app2 };
    };
    txResult = runTx(db, tx);
  } catch (e) {
    return c.json({ success:false, error:'事务执行失败：' + e.message }, 500);
  }
  if (!txResult.ok) return c.json({ success:false, error: txResult.error }, txResult.status || 400);
  return c.json({ success:true, data:{ version:txResult.version, status: txResult.app.current_status, dispatchVerified: !!txResult.app.dispatch_verified }});
});

app.get('/api/batch-operations', (c) => {
  const db = c.get('db');
  const rows = db.prepare(`SELECT bo.*, u.real_name as operator_name FROM batch_operations bo LEFT JOIN users u ON bo.operator_id = u.id ORDER BY bo.created_at DESC LIMIT 100`).all();
  return c.json({ success: true, data: rows.map(r => ({
    id: r.id, operationType: r.operation_type, operatorId: r.operator_id, operatorName: r.operator_name,
    operatorRole: r.operator_role, total: r.total, successCount: r.success_count, failCount: r.fail_count,
    retryCount: r.retry_count, operationParams: r.operation_params ? JSON.parse(r.operation_params) : null, remark: r.remark, createdAt: r.created_at,
  })) });
});

app.get('/api/batch-operations/:id', (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const op = db.prepare(`SELECT bo.*, u.real_name as operator_name FROM batch_operations bo LEFT JOIN users u ON bo.operator_id = u.id WHERE bo.id = ?`).get(id);
  if (!op) return c.json({ success:false, error:'批量操作不存在' }, 404);
  const items = db.prepare('SELECT * FROM batch_operation_items WHERE batch_operation_id = ? ORDER BY created_at').all(id);
  return c.json({ success:true, data:{
    operation: { id:op.id, operationType:op.operation_type, operatorId:op.operator_id, operatorName:op.operator_name, operatorRole:op.operator_role, total:op.total, successCount:op.success_count, failCount:op.fail_count, retryCount:op.retry_count, operationParams:op.operation_params ? JSON.parse(op.operation_params) : null, remark:op.remark, createdAt:op.created_at },
    items: items.map(i => ({ id:i.id, applicationId:i.application_id, applicationNo:i.application_no, isSuccess:!!i.is_success, errorCode:i.error_code, errorMessage:i.error_message, retryable:!!i.retryable, retried:!!i.retried, versionBefore:i.version_before, versionAfter:i.version_after, operatorId:i.operator_id, operatorRole:i.operator_role, createdAt:i.created_at })),
  }});
});

app.post('/api/applications/batch-action', async (c) => {
  const db = c.get('db');
  const userId = c.get('userId');
  const role = c.get('role');
  const body = await c.req.json();
  const { ids, action, fromStatus, toStatus, versionMap = {}, remark, assigneeId, exceptionReason, nextAction } = body;

  if (!userId || !role) return c.json({ success:false, error:'缺少认证信息' }, 401);
  const perm = validateActionPermission(db, action, role, null);
  if (!perm.valid) return c.json({ success:false, error: perm.error }, 403);

  const batchOpId = genId('bo');
  const operationTypeMap = { dispatch:'batch_dispatch', confirm_acceptance:'batch_acceptance', close:'batch_close', verify_dispatch:'batch_verify', assign_handler:'batch_assign' };
  const opType = operationTypeMap[action] || 'batch_verify';
  const opParams = JSON.stringify({ action, fromStatus, toStatus, assigneeId, exceptionReason, nextAction });

  let outerResult;
  try {
    outerResult = runTx(db, () => {
      db.prepare(`INSERT INTO batch_operations (id, operation_type, operator_id, operator_role, total, operation_params, remark) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(batchOpId, opType, userId, role, ids.length, opParams, remark || null);
      return { batchOpId };
    });
  } catch (e) { return c.json({ success:false, error:'创建批量操作失败：' + e.message }, 500); }

  const results = [];
  let successCount = 0, failCount = 0;

  for (const aid of ids) {
    try {
      const itemId = genId('boi');
      const app = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(aid);
      if (!app) {
        failCount++;
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, 'not_found', '申请不存在', 0, NULL, ?, ?)`).run(itemId, batchOpId, aid, null, userId, role);
        addProcessingException(db, { applicationId: aid, batchOperationId: batchOpId, exceptionType: 'not_found', errorCode: 'not_found', detail: '申请不存在', retryable: false, operatorId: userId, operatorRole: role });
        results.push({ id: aid, success: false, code: 'not_found', error: '申请不存在', retryable: false });
        continue;
      }
      if (versionMap[aid] === undefined || versionMap[aid] === null) {
        failCount++;
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, 'version_missing', '缺少前端提交的版本号', 1, ?, ?, ?)`).run(itemId, batchOpId, aid, app.application_no, app.version, userId, role);
        addProcessingException(db, { applicationId: aid, batchOperationId: batchOpId, exceptionType: 'version_missing', errorCode: 'version_missing', detail: '缺少前端提交的版本号，请刷新后重试', retryable: true, versionBefore: app.version, operatorId: userId, operatorRole: role });
        results.push({ id: aid, applicationNo: app.application_no, success: false, code: 'version_missing', error: '缺少前端提交的版本号，请刷新后重试', retryable: true, version: app.version });
        continue;
      }
      const evidenceReqs = requiredEvidenceFor(db, app.current_status, role);
      const requireDispatchVerified = action === 'confirm_acceptance';

      const tx = () => {
        const ctx = validateOperationContext(db, {
          applicationId: aid, action, fromStatus, toStatus,
          version: versionMap[aid], userId, role,
          evidenceRequirements: evidenceReqs, requireDispatchVerified,
        }, { batchOperationId: batchOpId });
        if (!ctx.valid) return ctx;
        const currentApp = ctx.application;
        const newVersion = currentApp.version + 1;
        const fields = {};
        if (toStatus) fields.current_status = toStatus;
        if (assigneeId) { fields.assignee = assigneeId; fields.current_handler = assigneeId; }
        if (exceptionReason !== undefined) fields.exception_reason = exceptionReason;
        if (nextAction !== undefined) fields.next_action = nextAction;

        if (action === 'verify_dispatch') {
          const cnt = db.prepare("SELECT COUNT(*) as cnt FROM attachments WHERE application_id = ? AND evidence_type = 'construction_dispatch'").get(aid).cnt;
          if (cnt === 0) return { valid:false, error:'请先上传施工派单凭证', code:'dispatch_not_verified' };
          fields.dispatch_verified = 1;
          fields.dispatch_verified_at = new Date().toISOString().replace('T',' ').slice(0,19);
          fields.dispatch_verified_by = userId;
        }

        applyApplicationUpdates(db, aid, fields, newVersion);
        addProcessingRecord(db, aid, action, fromStatus || currentApp.current_status, toStatus || currentApp.current_status, userId, role, remark || '批量操作', currentApp.version, newVersion, batchOpId);
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, version_before, version_after, operator_id, operator_role) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`).run(itemId, batchOpId, aid, currentApp.application_no, currentApp.version, newVersion, userId, role);
        return { valid:true, version: newVersion };
      };

      let r;
      try { r = runTx(db, tx); } catch(e) { r = { valid:false, error:e.message, code:'tx_error' }; }

      if (r.valid) {
        successCount++;
        results.push({ id: aid, applicationNo: app.application_no, success: true, version: r.version });
      } else {
        failCount++;
        const retryable = errorCodeToRetryable(r.code);
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`).run(itemId, batchOpId, aid, app.application_no, r.code || 'unknown', r.error || '未知错误', retryable ? 1 : 0, app.version, userId, role);
        addProcessingException(db, { applicationId: aid, batchOperationId: batchOpId, exceptionType: r.code || 'unknown', errorCode: r.code || 'unknown', detail: r.error || '未知错误', retryable, versionBefore: app.version, operatorId: userId, operatorRole: role });
        results.push({ id: aid, applicationNo: app.application_no, success: false, code: r.code || 'unknown', error: r.error, retryable, version: app.version });
      }
    } catch (e) {
      failCount++;
      db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, 'exception', ?, 1, ?, ?, ?)`).run(genId('boi'), batchOpId, aid, app?.application_no || aid, e.message, app?.version || null, userId, role);
      addProcessingException(db, { applicationId: aid, batchOperationId: batchOpId, exceptionType: 'exception', errorCode: 'exception', detail: e.message, retryable: true, versionBefore: app?.version || null, operatorId: userId, operatorRole: role });
      results.push({ id: aid, applicationNo: app?.application_no || aid, success: false, code: 'exception', error: e.message, retryable: true });
    }
  }

  try {
    runTx(db, () => {
      db.prepare('UPDATE batch_operations SET success_count = ?, fail_count = ? WHERE id = ?').run(successCount, failCount, batchOpId);
    });
  } catch (_) {}

  return c.json({ success: true, data: { batchOperationId: batchOpId, total: ids.length, successCount, failCount, results } });
});

app.post('/api/batch-operations/:id/retry', async (c) => {
  const db = c.get('db');
  const batchOpId = c.req.param('id');
  const userId = c.get('userId');
  const role = c.get('role');
  if (!userId || !role) return c.json({ success:false, error:'缺少认证信息' }, 401);

  const parentOp = db.prepare('SELECT * FROM batch_operations WHERE id = ?').get(batchOpId);
  if (!parentOp) return c.json({ success:false, error:'批量操作不存在' }, 404);

  const failItems = db.prepare(`SELECT * FROM batch_operation_items WHERE batch_operation_id = ? AND is_success = 0 AND retryable = 1 AND retried = 0`).all(batchOpId);
  if (failItems.length === 0) return c.json({ success:true, data: { retryCount:0, message:'无可重试项' }});

  const actionMap = { batch_dispatch:'dispatch', batch_acceptance:'confirm_acceptance', batch_close:'close', batch_verify:'verify_dispatch', batch_assign:'assign_handler' };
  const action = actionMap[parentOp.operation_type] || 'dispatch';
  const opParams = parentOp.operation_params ? JSON.parse(parentOp.operation_params) : {};
  const origToStatus = opParams.toStatus || null;
  const origFromStatus = opParams.fromStatus || null;
  const origAssigneeId = opParams.assigneeId || null;
  const origExceptionReason = opParams.exceptionReason || null;
  const origNextAction = opParams.nextAction || null;

  const retryOpId = genId('bo');
  const retryOpParams = JSON.stringify({ action, fromStatus: origFromStatus, toStatus: origToStatus, assigneeId: origAssigneeId, exceptionReason: origExceptionReason, nextAction: origNextAction, retryOf: batchOpId });
  const results = [];
  let s = 0, f = 0;

  try {
    runTx(db, () => {
      db.prepare(`INSERT INTO batch_operations (id, operation_type, operator_id, operator_role, total, operation_params, remark) VALUES (?, 'batch_retry', ?, ?, ?, ?, ?)`).run(retryOpId, userId, role, failItems.length, retryOpParams, `重试自${batchOpId}`);
    });
  } catch (e) { return c.json({ success:false, error:'创建重试批次失败' }, 500); }

  for (const item of failItems) {
    try {
      const aid = item.application_id;
      const app = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(aid);
      if (!app) {
        f++;
        const iid = genId('boi');
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, 'not_found', '申请不存在', 0, ?, ?, ?)`).run(iid, retryOpId, aid, null, null, userId, role);
        addProcessingException(db, { applicationId: aid, batchOperationId: retryOpId, exceptionType: 'not_found', errorCode: 'not_found', detail: '申请不存在', retryable: false, operatorId: userId, operatorRole: role });
        results.push({ id: aid, success:false, code:'not_found', error:'申请不存在', retryable:false });
        continue;
      }
      const evidenceReqs = requiredEvidenceFor(db, app.current_status, role);
      const requireDispatchVerified = action === 'confirm_acceptance';
      const retryBaseVersion = item.version_before !== null && item.version_before !== undefined ? item.version_before : app.version;
      const tx = () => {
        const ctx = validateOperationContext(db, {
          applicationId: aid, action, fromStatus: origFromStatus, toStatus: origToStatus,
          version: retryBaseVersion, userId, role,
          evidenceRequirements: evidenceReqs, requireDispatchVerified,
        }, { batchOperationId: retryOpId });
        if (!ctx.valid) return ctx;
        const ca = ctx.application;
        const nv = ca.version + 1;
        const fields = {};
        if (origToStatus) fields.current_status = origToStatus;
        if (origAssigneeId) { fields.assignee = origAssigneeId; fields.current_handler = origAssigneeId; }
        if (origExceptionReason !== undefined && origExceptionReason !== null) fields.exception_reason = origExceptionReason;
        if (origNextAction !== undefined && origNextAction !== null) fields.next_action = origNextAction;
        if (action === 'verify_dispatch') {
          const cnt = db.prepare("SELECT COUNT(*) as cnt FROM attachments WHERE application_id = ? AND evidence_type = 'construction_dispatch'").get(aid).cnt;
          if (cnt === 0) return { valid:false, error:'请先上传施工派单凭证', code:'dispatch_not_verified' };
          fields.dispatch_verified = 1;
          fields.dispatch_verified_at = new Date().toISOString().replace('T',' ').slice(0,19);
          fields.dispatch_verified_by = userId;
        }
        applyApplicationUpdates(db, aid, fields, nv);
        addProcessingRecord(db, aid, action, origFromStatus || ca.current_status, origToStatus || ca.current_status, userId, role, '批量重试', ca.version, nv, retryOpId);
        const newItemId = genId('boi');
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, version_before, version_after, operator_id, operator_role) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`).run(newItemId, retryOpId, aid, ca.application_no, ca.version, nv, userId, role);
        return { valid:true, version: nv };
      };
      let r;
      try { r = runTx(db, tx); } catch(e) { r = { valid:false, error:e.message, code:'tx_error' }; }
      if (r.valid) {
        s++;
        db.prepare('UPDATE batch_operation_items SET retried = 1 WHERE id = ?').run(item.id);
        results.push({ id: aid, applicationNo: app.application_no, success:true, version: r.version });
      } else {
        f++;
        const retryable = errorCodeToRetryable(r.code);
        const iid = genId('boi');
        db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`).run(iid, retryOpId, aid, app.application_no, r.code || 'unknown', r.error || '未知错误', retryable ? 1 : 0, app.version, userId, role);
        addProcessingException(db, { applicationId: aid, batchOperationId: retryOpId, exceptionType: r.code || 'unknown', errorCode: r.code || 'unknown', detail: r.error || '未知错误', retryable, versionBefore: app.version, operatorId: userId, operatorRole: role });
        results.push({ id: aid, applicationNo: app.application_no, success:false, code: r.code || 'unknown', error: r.error, retryable });
      }
    } catch (e) {
      f++;
      const iid = genId('boi');
      db.prepare(`INSERT INTO batch_operation_items (id, batch_operation_id, application_id, application_no, is_success, error_code, error_message, retryable, version_before, operator_id, operator_role) VALUES (?, ?, ?, ?, 0, 'exception', ?, 1, ?, ?, ?)`).run(iid, retryOpId, item.application_id, item.application_no || item.application_id, e.message, item.version_before, userId, role);
      addProcessingException(db, { applicationId: item.application_id, batchOperationId: retryOpId, exceptionType: 'exception', errorCode: 'exception', detail: e.message, retryable: true, versionBefore: item.version_before, operatorId: userId, operatorRole: role });
      results.push({ id: item.application_id, applicationNo: item.application_no || item.application_id, success:false, code:'exception', error:e.message, retryable:true });
    }
  }
  runTx(db, () => {
    db.prepare('UPDATE batch_operations SET success_count = ?, fail_count = ? WHERE id = ?').run(s, f, retryOpId);
    db.prepare('UPDATE batch_operations SET retry_count = retry_count + 1 WHERE id = ?').run(batchOpId);
  });
  return c.json({ success:true, data:{ batchOperationId: retryOpId, total: failItems.length, successCount:s, failCount:f, results } });
});

app.post('/api/applications/:id/attachments', async (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const userId = c.get('userId');
  const role = c.get('role');
  if (!userId) return c.json({ success:false, error:'缺少认证信息' }, 401);
  const body = await c.req.json();
  const { evidenceType, fileName, fileUrl, fileSize, remark } = body;
  const aid = genId('att');
  db.prepare('INSERT INTO attachments (id, application_id, evidence_type, file_name, file_url, file_size, uploaded_by, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(aid, id, evidenceType, fileName, fileUrl, fileSize || 0, userId, remark || null);
  addProcessingRecord(db, id, 'note', null, null, userId, role, `上传附件：${fileName}`, null, null, null);
  return c.json({ success: true, data: { id: aid } });
});

app.post('/api/applications/:id/audit-notes', async (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const userId = c.get('userId');
  const role = c.get('role');
  if (!userId) return c.json({ success:false, error:'缺少认证信息' }, 401);
  const body = await c.req.json();
  const { content, noteType } = body;
  const nid = genId('an');
  db.prepare('INSERT INTO audit_notes (id, application_id, user_id, user_role, content, note_type) VALUES (?, ?, ?, ?, ?, ?)').run(nid, id, userId, role, content, noteType || 'general');
  return c.json({ success: true, data: { id: nid } });
});

app.get('/api/import/batches', (c) => {
  const db = c.get('db');
  const rows = db.prepare(`SELECT b.*, u.real_name as imported_name FROM import_batches b LEFT JOIN users u ON b.imported_by = u.id ORDER BY b.created_at DESC`).all();
  return c.json({ success: true, data: rows.map(r => ({
    id: r.id, batchNo: r.batch_no, source: r.source, offlineLedgerNo: r.offline_ledger_no,
    importDate: r.import_date, importedBy: r.imported_by, importedName: r.imported_name,
    total: r.total_records, success: r.success_records, failed: r.failed_records,
    remark: r.remark, createdAt: r.created_at,
  })) });
});

app.get('/api/import/batches/:id/results', (c) => {
  const db = c.get('db');
  const bid = c.req.param('id');
  const rows = db.prepare('SELECT * FROM import_batch_results WHERE batch_id = ? ORDER BY created_at').all(bid);
  return c.json({ success: true, data: rows.map(r => ({
    id:r.id, oldMeterNo:r.old_meter_no, applicationId:r.application_id, applicationNo:r.application_no,
    isSuccess:!!r.is_success, errorCode:r.error_code, errorMessage:r.error_message, conflictType:r.conflict_type, createdAt:r.created_at,
  })) });
});

app.post('/api/import/batches', async (c) => {
  const db = c.get('db');
  const userId = c.get('userId');
  const role = c.get('role');
  if (!userId) return c.json({ success:false, error:'缺少认证信息' }, 401);
  const body = await c.req.json();
  const { batchNo, source, offlineLedgerNo, records, remark } = body;
  const existing = db.prepare('SELECT id FROM import_batches WHERE batch_no = ? OR offline_ledger_no = ?').get(batchNo, offlineLedgerNo || '');
  if (existing) return c.json({ success:false, error:'批次号或离线台账已存在，禁止重复导入' }, 409);
  const bid = genId('b');
  let r;
  const tx = () => {
    db.prepare('INSERT INTO import_batches (id, batch_no, source, offline_ledger_no, imported_by, total_records, success_records, failed_records, remark) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)').run(bid, batchNo, source, offlineLedgerNo || null, userId, records.length, remark || null);
    let s = 0, f = 0;
    const results = [];
    for (const rec of records) {
      try {
        const dupApp = db.prepare('SELECT id FROM meter_replace_applications WHERE old_meter_no = ?').get(rec.oldMeterNo);
        if (dupApp) {
          f++;
          createException(db, { importBatchId: bid, type: 'cover_request', detail: `重复回填：旧表号${rec.oldMeterNo}已存在` });
          db.prepare('INSERT INTO import_batch_results (id, batch_id, old_meter_no, is_success, error_code, error_message, conflict_type) VALUES (?, ?, ?, 0, ?, ?, ?)').run(genId('ibr'), bid, rec.oldMeterNo, 'duplicate_old_meter', '旧表号已存在，线上线下冲突', 'cover_request');
          results.push({ oldMeterNo: rec.oldMeterNo, success: false, error: '旧表号已存在，线上线下冲突' });
          continue;
        }
        const dupBatch = db.prepare('SELECT id FROM import_batch_results WHERE batch_id = ? AND old_meter_no = ?').get(bid, rec.oldMeterNo);
        if (dupBatch) {
          f++;
          db.prepare('INSERT INTO import_batch_results (id, batch_id, old_meter_no, is_success, error_code, error_message, conflict_type) VALUES (?, ?, ?, 0, ?, ?, ?)').run(genId('ibr'), bid, rec.oldMeterNo, 'duplicate_in_batch', '本批次内重复', 'duplicate_submission');
          results.push({ oldMeterNo: rec.oldMeterNo, success: false, error: '本批次内重复' });
          continue;
        }
        const aid = genId('app');
        const appNo = 'HB' + new Date().getFullYear() + String(new Date().getMonth()+1).padStart(2,'0') + String(Date.now()).slice(-6);
        db.prepare("INSERT INTO meter_replace_applications (id, application_no, batch_id, customer_name, customer_address, customer_phone, old_meter_no, new_meter_no, meter_type, replace_reason, deadline_date, current_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_dispatch')").run(aid, appNo, bid, rec.customerName, rec.customerAddress, rec.customerPhone || null, rec.oldMeterNo, rec.newMeterNo || null, rec.meterType || null, rec.replaceReason || null, rec.deadlineDate || null);
        addProcessingRecord(db, aid, 'create', null, 'pending_dispatch', userId, role, '批次导入创建', null, 1, null);
        db.prepare('INSERT INTO import_batch_results (id, batch_id, old_meter_no, application_id, application_no, is_success) VALUES (?, ?, ?, ?, ?, 1)').run(genId('ibr'), bid, rec.oldMeterNo, aid, appNo);
        s++;
        results.push({ oldMeterNo: rec.oldMeterNo, success: true, applicationId: aid, applicationNo: appNo });
      } catch (e) {
        f++;
        db.prepare('INSERT INTO import_batch_results (id, batch_id, old_meter_no, is_success, error_code, error_message) VALUES (?, ?, ?, 0, ?, ?)').run(genId('ibr'), bid, rec.oldMeterNo, 'exception', e.message);
        results.push({ oldMeterNo: rec.oldMeterNo, success: false, error: e.message });
      }
    }
    db.prepare('UPDATE import_batches SET success_records = ?, failed_records = ? WHERE id = ?').run(s, f, bid);
    return { bid, s, f, results };
  };
  r = runTx(db, tx);
  return c.json({ success: true, data: { batchId: r.bid, total: records.length, success: r.s, failed: r.f, results: r.results } });
});

app.get('/api/dashboard/summary', (c) => {
  const db = c.get('db');
  const byStatus = db.prepare('SELECT current_status as status, COUNT(*) as count FROM meter_replace_applications GROUP BY current_status').all();
  const total = byStatus.reduce((a,b)=>a+b.count,0);
  const byRole = db.prepare(`SELECT u.role, COUNT(*) as count FROM meter_replace_applications a LEFT JOIN users u ON a.current_handler = u.id WHERE a.current_handler IS NOT NULL GROUP BY u.role`).all();
  const exceptionsCount = db.prepare('SELECT COUNT(*) as cnt FROM processing_exceptions WHERE is_resolved = 0').get().cnt;
  const dispatchPending = db.prepare('SELECT COUNT(*) as cnt FROM meter_replace_applications WHERE dispatch_verified = 0 AND current_status != ?').get('closed').cnt;
  return c.json({ success: true, data: { total, byStatus, byRole, unresolvedExceptions: exceptionsCount, dispatchPending } });
});

app.notFound((c) => c.json({ success:false, error:'接口不存在' }, 404));
app.onError((err, c) => c.json({ success:false, error: err.message }, 500));

export { app, BACKEND_PORT, initDbEngine };

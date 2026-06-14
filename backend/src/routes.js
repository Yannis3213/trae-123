import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { getDb, initDbEngine } from './db/connection.js';
import { initDatabase } from './db/init.js';
import { EVIDENCE_REQUIREMENTS } from './db/schema.js';
import { ROLES, ROLE_LABELS, STATUS_LABELS, EVIDENCE_TYPE_LABELS, canTransition } from './auth/roles.js';
import {
  validateRole, validateVersion, validateStatusTransition,
  validateActionPermission, validateHandler, validateRequiredEvidence,
  checkDuplicateSubmission, checkDataConflict, createException,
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
  const { status, handler, batch, keyword = '' } = c.req.query();
  let sql = `SELECT a.*, u.real_name as handler_name, u2.real_name as assignee_name,
    b.batch_no FROM meter_replace_applications a
    LEFT JOIN users u ON a.current_handler = u.id
    LEFT JOIN users u2 ON a.assignee = u2.id
    LEFT JOIN import_batches b ON a.batch_id = b.id WHERE 1=1`;
  const params = [];
  if (status) { sql += ' AND a.current_status = ?'; params.push(status); }
  if (handler) { sql += ' AND a.current_handler = ?'; params.push(handler); }
  if (batch) { sql += ' AND a.batch_id = ?'; params.push(batch); }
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
    exceptionReason: r.exception_reason, nextAction: r.next_action,
    version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
  }));
  const stats = db.prepare(`SELECT current_status, COUNT(*) as cnt FROM meter_replace_applications GROUP BY current_status`).all();
  const statsMap = {}; for (const s of stats) statsMap[s.current_status] = s.cnt;
  return c.json({ success: true, data, stats: { byStatus: statsMap, total: data.length } });
});

app.get('/api/applications/:id', (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const a = db.prepare(`SELECT a.*, b.batch_no, b.source as batch_source, b.offline_ledger_no,
    u1.real_name as handler_name, u2.real_name as assignee_name
    FROM meter_replace_applications a
    LEFT JOIN import_batches b ON a.batch_id = b.id
    LEFT JOIN users u1 ON a.current_handler = u1.id
    LEFT JOIN users u2 ON a.assignee = u2.id WHERE a.id = ?`).get(id);
  if (!a) return c.json({ success: false, error: '申请不存在' }, 404);
  const attachments = db.prepare('SELECT att.*, u.real_name as uploader_name FROM attachments att LEFT JOIN users u ON att.uploaded_by = u.id WHERE att.application_id = ? ORDER BY att.uploaded_at DESC').all(id);
  const records = db.prepare('SELECT pr.*, u.real_name as operator_name FROM processing_records pr LEFT JOIN users u ON pr.operator_id = u.id WHERE pr.application_id = ? ORDER BY pr.operation_at DESC').all(id);
  const audits = db.prepare('SELECT an.*, u.real_name as user_name FROM audit_notes an LEFT JOIN users u ON an.user_id = u.id WHERE an.application_id = ? ORDER BY an.created_at DESC').all(id);
  const exceptions = db.prepare('SELECT pe.*, u.real_name as handler_name FROM processing_exceptions pe LEFT JOIN users u ON pe.handler_id = u.id WHERE pe.application_id = ? ORDER BY pe.created_at DESC').all(id);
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
      exceptionReason: a.exception_reason, nextAction: a.next_action,
      version: a.version, createdAt: a.created_at, updatedAt: a.updated_at,
    },
    attachments: attachments.map(x => ({ id:x.id, evidenceType:x.evidence_type, evidenceTypeLabel:EVIDENCE_TYPE_LABELS[x.evidence_type], fileName:x.file_name, fileUrl:x.file_url, fileSize:x.file_size, uploadedBy:x.uploaded_by, uploaderName:x.uploader_name, uploadedAt:x.uploaded_at, remark:x.remark })),
    records: records.map(x => ({ id:x.id, actionType:x.action_type, fromStatus:x.from_status?STATUS_LABELS[x.from_status]:null, toStatus:x.to_status?STATUS_LABELS[x.to_status]:null, operatorId:x.operator_id, operatorName:x.operator_name, operatorRole:x.operator_role, remark:x.remark, operationAt:x.operation_at })),
    audits: audits.map(x => ({ id:x.id, content:x.content, noteType:x.note_type, userId:x.user_id, userName:x.user_name, userRole:x.user_role, createdAt:x.created_at })),
    exceptions: exceptions.map(x => ({ id:x.id, exceptionType:x.exception_type, detail:x.exception_detail, isResolved:!!x.is_resolved, resolution:x.resolution, createdAt:x.created_at })),
    evidenceSummary: evSum,
  }});
});

function genId(prefix) { return prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8); }

function addProcessingRecord(db, applicationId, actionType, fromStatus, toStatus, operatorId, operatorRole, remark, vb, va) {
  const stmt = db.prepare(`INSERT INTO processing_records (id, application_id, action_type, from_status, to_status, operator_id, operator_role, remark, version_before, version_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  stmt.run(genId('pr'), applicationId, actionType, fromStatus, toStatus, operatorId, operatorRole, remark, vb, va);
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

app.post('/api/applications/:id/action', async (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  const userId = c.get('userId');
  const role = c.get('role');
  const body = await c.req.json();
  const { action, fromStatus, toStatus, version, remark, assigneeId, evidenceTypes, exceptionReason, nextAction, auditNote } = body;

  if (!userId || !role) return c.json({ success:false, error:'缺少认证信息，请先登录' }, 401);
  const roleCheck = validateActionPermission(action, role, id, db);
  if (!roleCheck.valid) return c.json({ success:false, error: roleCheck.error }, 403);
  const dup = checkDuplicateSubmission(id, action, db);
  if (dup.isDuplicate) return c.json({ success:false, error: dup.error }, 409);

  let txResult;
  try {
    const tx = () => {
      if (version !== undefined) {
        const vcheck = validateVersion(id, version, db);
        if (!vcheck.valid) return { ok:false, error: vcheck.error, status:409 };
      }
      const currentApp = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(id);
      const newVersion = (currentApp.version + 1);
      if (fromStatus && toStatus && fromStatus !== toStatus) {
        const tcheck = validateStatusTransition(id, fromStatus, toStatus, role, db);
        if (!tcheck.valid) return { ok:false, error: tcheck.error, status:403 };
      }
      if (action === 'confirm_acceptance') {
        const dispatchAtts = db.prepare("SELECT COUNT(*) as cnt FROM attachments WHERE application_id = ? AND evidence_type = 'construction_dispatch'").get(id);
        if (dispatchAtts.cnt === 0) return { ok:false, error:'验收前必须完成施工派单核对，请先上传施工派单凭证', status:400 };
        const reqs = EVIDENCE_REQUIREMENTS.filter(r => r.status === currentApp.current_status && r.role === role).map(r => r.required_evidence);
        if (reqs.length) {
          const echeck = validateRequiredEvidence(id, reqs, db);
          if (!echeck.valid) return { ok:false, error: echeck.error, status:400 };
        }
      }
      const updates = []; const params = [];
      if (toStatus) { updates.push('current_status = ?'); params.push(toStatus); }
      if (assigneeId) { updates.push('assignee = ?'); params.push(assigneeId); updates.push('current_handler = ?'); params.push(assigneeId); }
      if (exceptionReason !== undefined) { updates.push('exception_reason = ?'); params.push(exceptionReason); }
      if (nextAction !== undefined) { updates.push('next_action = ?'); params.push(nextAction); }
      updates.push('version = ?'); params.push(newVersion);
      updates.push("updated_at = datetime('now', 'localtime')");
      params.push(id);
      if (updates.length > 0) {
        db.prepare(`UPDATE meter_replace_applications SET ${updates.join(', ')} WHERE id = ?`).run(...params);
      }
      addProcessingRecord(db, id, action, fromStatus || null, toStatus || null, userId, role, remark || null, currentApp.version, newVersion);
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
  return c.json({ success:true, data:{ version:txResult.version, status: txResult.app.current_status }});
});

app.post('/api/applications/batch-action', async (c) => {
  const db = c.get('db');
  const userId = c.get('userId');
  const role = c.get('role');
  const body = await c.req.json();
  const { ids, action, fromStatus, toStatus, versionMap, remark } = body;
  if (!userId || !role) return c.json({ success:false, error:'缺少认证信息' }, 401);
  const roleCheck = validateActionPermission(action, role, null, db);
  if (!roleCheck.valid) return c.json({ success:false, error: roleCheck.error }, 403);

  const results = [];
  for (const aid of ids) {
    try {
      const txres = runTx(db, () => {
        const app = db.prepare('SELECT * FROM meter_replace_applications WHERE id = ?').get(aid);
        if (!app) return { id: aid, success: false, error: '申请不存在' };
        if (!canTransition(app.current_status, toStatus, role)) {
          createException(aid, 'permission_denied', `批量操作越权：${role}从${app.current_status}到${toStatus}`, db);
          return { id: aid, applicationNo: app.application_no, success: false, error: '状态变更越权' };
        }
        if (action === 'confirm_acceptance') {
          const reqs = EVIDENCE_REQUIREMENTS.filter(r => r.status === app.current_status && r.role === role).map(r => r.required_evidence);
          const echeck = validateRequiredEvidence(aid, reqs, db);
          if (!echeck.valid) return { id: aid, applicationNo: app.application_no, success: false, error: echeck.error };
        }
        const newVersion = app.version + 1;
        db.prepare("UPDATE meter_replace_applications SET current_status = ?, version = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(toStatus, newVersion, aid);
        addProcessingRecord(db, aid, action, app.current_status, toStatus, userId, role, remark || '批量操作', app.version, newVersion);
        return { id: aid, applicationNo: app.application_no, success: true, version: newVersion };
      });
      results.push(txres);
    } catch (e) {
      results.push({ id: aid, success: false, error: e.message });
    }
  }
  const successCount = results.filter(r => r.success).length;
  return c.json({ success: true, data: { total: ids.length, successCount, failCount: ids.length - successCount, results } });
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
  addProcessingRecord(db, id, 'note', null, null, userId, role, `上传附件：${fileName}`, null, null);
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
          f++; createException(null, 'cover_request', `重复回填：旧表号${rec.oldMeterNo}已存在`, db);
          results.push({ oldMeterNo: rec.oldMeterNo, success: false, error: '旧表号已存在，线上线下冲突' }); continue;
        }
        const aid = genId('app');
        const appNo = 'HB' + new Date().getFullYear() + String(new Date().getMonth()+1).padStart(2,'0') + String(Date.now()).slice(-6);
        db.prepare("INSERT INTO meter_replace_applications (id, application_no, batch_id, customer_name, customer_address, customer_phone, old_meter_no, new_meter_no, meter_type, replace_reason, deadline_date, current_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_dispatch')").run(aid, appNo, bid, rec.customerName, rec.customerAddress, rec.customerPhone || null, rec.oldMeterNo, rec.newMeterNo || null, rec.meterType || null, rec.replaceReason || null, rec.deadlineDate || null);
        addProcessingRecord(db, aid, 'create', null, 'pending_dispatch', userId, role, '批次导入创建', null, 1);
        s++; results.push({ oldMeterNo: rec.oldMeterNo, success: true, applicationId: aid, applicationNo: appNo });
      } catch (e) { f++; results.push({ oldMeterNo: rec.oldMeterNo, success: false, error: e.message }); }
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
  return c.json({ success: true, data: { total, byStatus, byRole, unresolvedExceptions: exceptionsCount } });
});

app.notFound((c) => c.json({ success:false, error:'接口不存在' }, 404));
app.onError((err, c) => c.json({ success:false, error: err.message }, 500));

export { app, BACKEND_PORT, initDbEngine };

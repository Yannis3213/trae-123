import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './db.js';
import {
  requireAuth,
  getUserFromHeader,
  STATUSES,
  STATUS_LABELS,
  ROLES,
  ROLE_LABELS,
  PRIORITY_LABELS,
  EXCEPTION_LABELS,
  validateStateTransition,
  getNextHandler,
  canView,
  checkDeadline,
  generateId,
} from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const app = new Hono();

app.use('*', cors({
  origin: ['http://localhost:3105', 'http://127.0.0.1:3105'],
  allowHeaders: ['X-User-Id', 'Content-Type'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}));

app.get('/api/health', (c) => c.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.get('/api/users', (c) => {
  const db = getDb();
  const users = db.prepare('SELECT id, name, role, department FROM users').all();
  return c.json(users.map(u => ({ ...u, role_label: ROLE_LABELS[u.role] })));
});

app.get('/api/meta/statuses', (c) => c.json(
  Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))
));
app.get('/api/meta/roles', (c) => c.json(
  Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))
));
app.get('/api/meta/priorities', (c) => c.json(
  Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }))
));
app.get('/api/meta/exceptions', (c) => c.json(
  Object.entries(EXCEPTION_LABELS).map(([value, label]) => ({ value, label }))
));

app.get('/api/me', (c) => {
  const user = getUserFromHeader(c);
  if (!user) return c.json({ error: '未登录' }, 401);
  return c.json({ ...user, role_label: ROLE_LABELS[user.role] });
});

function serializeAdjustment(row) {
  if (!row) return null;
  const dl = checkDeadline(row.deadline);
  return {
    ...row,
    status_label: STATUS_LABELS[row.status] || row.status,
    priority_label: PRIORITY_LABELS[row.priority] || row.priority,
    exception_tags: JSON.parse(row.exception_tags || '[]'),
    overdue: dl.overdue,
  };
}

app.get('/api/budget-adjustments', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const params = [];
  const conditions = [];

  const status = c.req.query('status');
  const priority = c.req.query('priority');
  const keyword = c.req.query('keyword');
  const mine = c.req.query('mine');

  if (status) {
    conditions.push('ba.status = ?');
    params.push(status);
  }
  if (priority) {
    conditions.push('ba.priority = ?');
    params.push(priority);
  }
  if (keyword) {
    conditions.push('(ba.title LIKE ? OR ba.doc_no LIKE ? OR ba.department LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }
  if (mine === '1') {
    if (user.role === ROLES.REQUESTER) {
      conditions.push('ba.requester_id = ?');
      params.push(user.id);
    } else {
      conditions.push('(ba.current_handler_id = ? OR ba.requester_id = ?)');
      params.push(user.id, user.id);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db.prepare(`
    SELECT ba.*,
           u_req.name as requester_name,
           u_handler.name as handler_name
    FROM budget_adjustments ba
    LEFT JOIN users u_req ON ba.requester_id = u_req.id
    LEFT JOIN users u_handler ON ba.current_handler_id = u_handler.id
    ${where}
    ORDER BY ba.created_at DESC
  `).all(...params);

  const list = rows
    .filter(r => canView(user, r))
    .map(r => ({
      ...serializeAdjustment(r),
      requester_name: r.requester_name,
      handler_name: r.handler_name,
    }));

  return c.json({ list, total: list.length });
});

app.get('/api/budget-adjustments/:id', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const row = db.prepare(`
    SELECT ba.*,
           u_req.name as requester_name,
           u_handler.name as handler_name
    FROM budget_adjustments ba
    LEFT JOIN users u_req ON ba.requester_id = u_req.id
    LEFT JOIN users u_handler ON ba.current_handler_id = u_handler.id
    WHERE ba.id = ?
  `).get(c.req.param('id'));

  if (!row) return c.json({ error: '单据不存在' }, 404);
  if (!canView(user, row)) return c.json({ error: '无权限查看该单据' }, 403);

  const attachments = db.prepare(`
    SELECT a.*, u.name as uploader_name
    FROM attachments a
    LEFT JOIN users u ON a.uploader_id = u.id
    WHERE a.adjustment_id = ?
    ORDER BY a.created_at DESC
  `).all(row.id);

  const records = db.prepare(`
    SELECT pr.*, u.name as operator_name
    FROM processing_records pr
    LEFT JOIN users u ON pr.operator_id = u.id
    WHERE pr.adjustment_id = ?
    ORDER BY pr.created_at ASC
  `).all(row.id).map(r => ({
    ...r,
    from_status_label: STATUS_LABELS[r.from_status] || r.from_status,
    to_status_label: STATUS_LABELS[r.to_status] || r.to_status,
  }));

  const remarks = db.prepare(`
    SELECT ar.*, u.name as operator_name
    FROM audit_remarks ar
    LEFT JOIN users u ON ar.operator_id = u.id
    WHERE ar.adjustment_id = ?
    ORDER BY ar.created_at DESC
  `).all(row.id);

  return c.json({
    ...serializeAdjustment(row),
    requester_name: row.requester_name,
    handler_name: row.handler_name,
    attachments,
    processing_records: records,
    audit_remarks: remarks,
  });
});

app.post('/api/budget-adjustments', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  if (user.role !== ROLES.REQUESTER) {
    return c.json({ error: '只有报销专员可以创建预算调整单' }, 403);
  }

  const db = getDb();
  const body = await c.req.json();

  if (!body.title || !body.department || body.adjust_amount == null) {
    return c.json({ error: '标题、部门、调整金额为必填项' }, 400);
  }

  const id = generateId('ba');
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const count = db.prepare("SELECT COUNT(*) as cnt FROM budget_adjustments WHERE doc_no LIKE ?").get(`BA-${dateStr}%`).cnt;
  const docNo = `BA-${dateStr}-${String(count + 1).padStart(4, '0')}`;

  const priority = body.priority || 'normal';
  const deadline = body.deadline || null;

  const info = db.prepare(`
    INSERT INTO budget_adjustments
    (id, doc_no, title, department, requester_id, current_handler_id, responsible_person,
     priority, deadline, original_budget, adjust_amount, adjust_reason,
     status, version, exception_tags)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 1, '[]')
  `).run(
    id, docNo, body.title, body.department, user.id, user.id,
    body.responsible_person || user.name,
    priority, deadline,
    body.original_budget || 0,
    body.adjust_amount,
    body.adjust_reason || ''
  );

  db.prepare(`
    INSERT INTO processing_records (id, adjustment_id, operator_id, from_status, to_status, action, comment, version)
    VALUES (?, ?, ?, NULL, 'draft', 'create', ?, 1)
  `).run(generateId('pr'), id, user.id, '创建单据');

  const row = db.prepare('SELECT * FROM budget_adjustments WHERE id = ?').get(id);
  return c.json(serializeAdjustment(row), 201);
});

app.post('/api/budget-adjustments/:id/action', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const id = c.req.param('id');
  const body = await c.req.json();
  const { action, comment, return_reason, audit_remark, client_version, required_evidence } = body;

  const adjustment = db.prepare('SELECT * FROM budget_adjustments WHERE id = ?').get(id);
  if (!adjustment) return c.json({ error: '单据不存在' }, 404);

  if (client_version !== undefined && client_version !== adjustment.version) {
    return c.json({
      error: '版本冲突：您提交的版本已过期，请刷新页面后重试',
      code: 'version_conflict',
      server_version: adjustment.version,
    }, 409);
  }

  if (!canView(user, adjustment)) return c.json({ error: '无权限操作该单据' }, 403);

  const errors = validateStateTransition(adjustment, action, user);
  if (errors.length) {
    return c.json({ error: errors[0].message, code: errors[0].code, errors }, 400);
  }

  const currentStatus = adjustment.status;
  let nextStatus = null;
  let bumpVersion = false;
  let processResult = null;

  if (action === 'submit') {
    if (!required_evidence || required_evidence.length < 1) {
      const attCount = db.prepare('SELECT COUNT(*) as cnt FROM attachments WHERE adjustment_id = ?').get(id).cnt;
      if (attCount < 1) {
        return c.json({ error: '提交前请至少上传一个附件作为凭证', code: 'missing_evidence' }, 400);
      }
    }
    nextStatus = currentStatus === STATUSES.RETURNED ? STATUSES.RESUBMITTED : STATUSES.SUBMITTED;
    bumpVersion = currentStatus === STATUSES.RETURNED;
  } else if (action === 'resubmit') {
    nextStatus = STATUSES.RESUBMITTED;
    bumpVersion = true;
    const attCount = db.prepare('SELECT COUNT(*) as cnt FROM attachments WHERE adjustment_id = ?').get(id).cnt;
    if (attCount < 1) {
      return c.json({ error: '重新提交前请补充附件', code: 'missing_evidence' }, 400);
    }
  } else if (action === 'confirm') {
    nextStatus = STATUSES.DEPT_CONFIRMED;
    processResult = '费用会计确认通过';
  } else if (action === 'return') {
    if (!return_reason) {
      return c.json({ error: '退回请填写退回原因', code: 'missing_reason' }, 400);
    }
    nextStatus = STATUSES.RETURNED;
  } else if (action === 'approve') {
    nextStatus = STATUSES.APPROVED;
    processResult = '财务经理审批通过';
  } else if (action === 'effect') {
    nextStatus = STATUSES.EFFECTIVE;
    processResult = '预算已生效';
  } else {
    return c.json({ error: `未知操作: ${action}` }, 400);
  }

  if (adjustment.status === nextStatus) {
    return c.json({
      error: `状态冲突：单据已处于「${STATUS_LABELS[nextStatus]}」状态，请勿重复操作`,
      code: 'duplicate_submit',
    }, 409);
  }

  const allUsers = db.prepare('SELECT * FROM users').all();
  const nextHandler = getNextHandler(currentStatus, nextStatus, allUsers);

  const newVersion = bumpVersion ? adjustment.version + 1 : adjustment.version;
  const newTags = JSON.parse(adjustment.exception_tags || '[]');
  if (nextStatus === STATUSES.RESUBMITTED && !newTags.includes('resubmitted_multi')) {
    if (newVersion >= 3) newTags.push('resubmitted_multi');
  }
  if (checkDeadline(adjustment.deadline).overdue && !newTags.includes('overdue')) {
    newTags.push('overdue');
  }

  const trx = db.transaction(() => {
    db.prepare(`
      UPDATE budget_adjustments
      SET status = ?,
          version = ?,
          current_handler_id = ?,
          return_reason = ?,
          process_result = ?,
          audit_remark = COALESCE(?, audit_remark),
          exception_tags = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      nextStatus,
      newVersion,
      nextHandler || adjustment.current_handler_id,
      action === 'return' ? return_reason : adjustment.return_reason,
      processResult,
      audit_remark || null,
      JSON.stringify(newTags),
      id
    );

    db.prepare(`
      INSERT INTO processing_records
      (id, adjustment_id, operator_id, from_status, to_status, action, comment, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      generateId('pr'),
      id,
      user.id,
      currentStatus,
      nextStatus,
      action,
      comment || return_reason || '',
      newVersion
    );

    if (audit_remark) {
      db.prepare(`
        INSERT INTO audit_remarks (id, adjustment_id, operator_id, remark)
        VALUES (?, ?, ?, ?)
      `).run(generateId('ar'), id, user.id, audit_remark);
    }
  });

  trx();

  const updated = db.prepare(`
    SELECT ba.*,
           u_req.name as requester_name,
           u_handler.name as handler_name
    FROM budget_adjustments ba
    LEFT JOIN users u_req ON ba.requester_id = u_req.id
    LEFT JOIN users u_handler ON ba.current_handler_id = u_handler.id
    WHERE ba.id = ?
  `).get(id);

  return c.json({
    ...serializeAdjustment(updated),
    requester_name: updated.requester_name,
    handler_name: updated.handler_name,
  });
});

app.get('/api/budget-adjustments/:id/audit-trail', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const id = c.req.param('id');
  const adjustment = db.prepare('SELECT * FROM budget_adjustments WHERE id = ?').get(id);
  if (!adjustment) return c.json({ error: '单据不存在' }, 404);
  if (!canView(user, adjustment)) return c.json({ error: '无权限查看' }, 403);

  const records = db.prepare(`
    SELECT pr.*, u.name as operator_name, u.role as operator_role
    FROM processing_records pr
    LEFT JOIN users u ON pr.operator_id = u.id
    WHERE pr.adjustment_id = ?
    ORDER BY pr.created_at ASC
  `).all(id).map(r => ({
    ...r,
    from_status_label: STATUS_LABELS[r.from_status] || r.from_status,
    to_status_label: STATUS_LABELS[r.to_status] || r.to_status,
    operator_role_label: ROLE_LABELS[r.operator_role] || r.operator_role,
  }));

  const remarks = db.prepare(`
    SELECT ar.*, u.name as operator_name, u.role as operator_role
    FROM audit_remarks ar
    LEFT JOIN users u ON ar.operator_id = u.id
    WHERE ar.adjustment_id = ?
    ORDER BY ar.created_at DESC
  `).all(id).map(r => ({
    ...r,
    operator_role_label: ROLE_LABELS[r.operator_role] || r.operator_role,
  }));

  return c.json({ records, remarks });
});

app.post('/api/budget-adjustments/batch-action', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const body = await c.req.json();
  const { ids, action, comment, return_reason, audit_remark } = body;

  if (!ids || !ids.length) return c.json({ error: '请选择要批量操作的单据' }, 400);

  const batchId = generateId('ib');
  const batchNo = `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;

  const results = [];
  let successCount = 0;
  let failCount = 0;

  for (const id of ids) {
    try {
      const adjustment = db.prepare('SELECT * FROM budget_adjustments WHERE id = ?').get(id);
      if (!adjustment) {
        failCount++;
        results.push({ id, success: false, error_code: 'not_found', error_message: '单据不存在' });
        continue;
      }

      if (!canView(user, adjustment)) {
        failCount++;
        results.push({ id, doc_no: adjustment.doc_no, success: false, error_code: 'permission_denied', error_message: '无权限操作该单据' });
        continue;
      }

      const errors = validateStateTransition(adjustment, action, user);
      if (errors.length) {
        failCount++;
        results.push({ id, doc_no: adjustment.doc_no, success: false, error_code: errors[0].code, error_message: errors[0].message });
        continue;
      }

      if (adjustment.status === STATUSES.RETURNED && (action === 'submit' || action === 'resubmit')) {
        const attCount = db.prepare('SELECT COUNT(*) as cnt FROM attachments WHERE adjustment_id = ?').get(id).cnt;
        if (attCount < 1) {
          failCount++;
          results.push({ id, doc_no: adjustment.doc_no, success: false, error_code: 'missing_evidence', error_message: '缺少附件凭证' });
          continue;
        }
      }

      if (action === 'return' && !return_reason) {
        failCount++;
        results.push({ id, doc_no: adjustment.doc_no, success: false, error_code: 'missing_reason', error_message: '退回需填写原因' });
        continue;
      }

      let nextStatus = null;
      let bumpVersion = false;
      let processResult = null;

      if (action === 'submit') {
        nextStatus = adjustment.status === STATUSES.RETURNED ? STATUSES.RESUBMITTED : STATUSES.SUBMITTED;
        bumpVersion = adjustment.status === STATUSES.RETURNED;
      } else if (action === 'resubmit') {
        nextStatus = STATUSES.RESUBMITTED;
        bumpVersion = true;
      } else if (action === 'confirm') {
        nextStatus = STATUSES.DEPT_CONFIRMED;
        processResult = '费用会计批量确认通过';
      } else if (action === 'return') {
        nextStatus = STATUSES.RETURNED;
      } else if (action === 'approve') {
        nextStatus = STATUSES.APPROVED;
        processResult = '财务经理批量审批通过';
      } else if (action === 'effect') {
        nextStatus = STATUSES.EFFECTIVE;
        processResult = '预算批量生效';
      }

      if (adjustment.status === nextStatus) {
        failCount++;
        results.push({ id, doc_no: adjustment.doc_no, success: false, error_code: 'duplicate_submit', error_message: `单据已处于「${STATUS_LABELS[nextStatus]}」状态` });
        continue;
      }

      const allUsers = db.prepare('SELECT * FROM users').all();
      const nextHandler = getNextHandler(adjustment.status, nextStatus, allUsers);
      const newVersion = bumpVersion ? adjustment.version + 1 : adjustment.version;

      const newTags = JSON.parse(adjustment.exception_tags || '[]');
      if (nextStatus === STATUSES.RESUBMITTED && newVersion >= 3 && !newTags.includes('resubmitted_multi')) {
        newTags.push('resubmitted_multi');
      }
      if (checkDeadline(adjustment.deadline).overdue && !newTags.includes('overdue')) {
        newTags.push('overdue');
      }

      const trx = db.transaction(() => {
        db.prepare(`
          UPDATE budget_adjustments
          SET status = ?, version = ?, current_handler_id = ?,
              return_reason = ?, process_result = ?, audit_remark = COALESCE(?, audit_remark),
              exception_tags = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(
          nextStatus, newVersion, nextHandler || adjustment.current_handler_id,
          action === 'return' ? return_reason : adjustment.return_reason,
          processResult, audit_remark || null,
          JSON.stringify(newTags), id
        );

        db.prepare(`
          INSERT INTO processing_records
          (id, adjustment_id, operator_id, from_status, to_status, action, comment, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(generateId('pr'), id, user.id, adjustment.status, nextStatus, action, comment || return_reason || '', newVersion);
      });

      trx();
      successCount++;
      results.push({ id, doc_no: adjustment.doc_no, success: true });
    } catch (e) {
      failCount++;
      results.push({ id, success: false, error_code: 'internal_error', error_message: e.message });
    }
  }

  db.prepare(`
    INSERT INTO import_batches
    (id, batch_no, source, imported_by, total_count, success_count, fail_count, diff_summary)
    VALUES (?, ?, 'batch_action', ?, ?, ?, ?, ?)
  `).run(batchId, batchNo, user.id, ids.length, successCount, failCount, JSON.stringify({ action }));

  for (const r of results) {
    db.prepare(`
      INSERT INTO batch_results (id, batch_id, adjustment_id, success, error_code, error_message)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateId('br'), batchId, r.id, r.success ? 1 : 0, r.error_code || null, r.error_message || null);
  }

  return c.json({
    batch_id: batchId,
    batch_no: batchNo,
    total: ids.length,
    success: successCount,
    failed: failCount,
    results,
  });
});

app.get('/api/import-batches', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const rows = db.prepare(`
    SELECT ib.*, u.name as imported_by_name
    FROM import_batches ib
    LEFT JOIN users u ON ib.imported_by = u.id
    ORDER BY ib.created_at DESC
    LIMIT 50
  `).all();
  return c.json(rows);
});

app.get('/api/import-batches/:id/results', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  const rows = db.prepare(`
    SELECT br.*, ba.doc_no, ba.title
    FROM batch_results br
    LEFT JOIN budget_adjustments ba ON br.adjustment_id = ba.id
    WHERE br.batch_id = ?
    ORDER BY br.created_at ASC
  `).all(c.req.param('id'));
  return c.json(rows);
});

app.get('/api/stats/summary', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  const db = getDb();
  let handlerCond = '';
  const params = [];
  if (user.role === ROLES.REQUESTER) {
    handlerCond = 'WHERE requester_id = ?';
    params.push(user.id);
  } else {
    handlerCond = 'WHERE current_handler_id = ? OR requester_id = ?';
    params.push(user.id, user.id);
  }

  const byStatus = db.prepare(`
    SELECT status, COUNT(*) as cnt
    FROM budget_adjustments
    ${handlerCond}
    GROUP BY status
  `).all(...params);

  const totals = byStatus.reduce((acc, r) => ({ ...acc, [r.status]: r.cnt }), {});

  return c.json({
    draft: totals.draft || 0,
    submitted: totals.submitted || 0,
    returned: totals.returned || 0,
    resubmitted: totals.resubmitted || 0,
    dept_confirmed: totals.dept_confirmed || 0,
    approved: totals.approved || 0,
    effective: totals.effective || 0,
    my_pending: user.role !== ROLES.REQUESTER
      ? (totals.submitted || 0) + (totals.resubmitted || 0) + (totals.dept_confirmed || 0)
      : (totals.returned || 0) + (totals.draft || 0),
  });
});

app.post('/api/import/upload', (c) => {
  const user = requireAuth(c);
  if (!user || user.error) return user;

  if (user.role !== ROLES.REQUESTER && user.role !== ROLES.ACCOUNTANT) {
    return c.json({ error: '无权限批量导入' }, 403);
  }

  const db = getDb();
  const body = await c.req.json();
  const { items, source = 'import_excel', batch_no } = body;

  if (!items || !items.length) return c.json({ error: '导入数据为空' }, 400);

  const realBatchNo = batch_no || `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
  const batchId = generateId('ib');

  const results = [];
  let successCount = 0;
  let failCount = 0;
  const duplicates = [];
  const conflicts = [];

  for (const item of items) {
    try {
      if (!item.doc_no && !item.title) {
        failCount++;
        results.push({ success: false, error_code: 'missing_field', error_message: '缺少单据编号或标题' });
        continue;
      }

      if (item.doc_no) {
        const exists = db.prepare('SELECT id FROM budget_adjustments WHERE doc_no = ?').get(item.doc_no);
        if (exists) {
          failCount++;
          duplicates.push(item.doc_no);
          results.push({ doc_no: item.doc_no, success: false, error_code: 'duplicate_doc_no', error_message: `单据编号 ${item.doc_no} 已存在，禁止重复回填` });
          continue;
        }
      }

      if (item.existing_id) {
        const existing = db.prepare('SELECT * FROM budget_adjustments WHERE id = ?').get(item.existing_id);
        if (existing) {
          if (existing.source === 'online' && source === 'import_excel') {
            failCount++;
            conflicts.push(item.existing_id);
            results.push({ doc_no: existing.doc_no, success: false, error_code: 'online_offline_conflict', error_message: `单据 ${existing.doc_no} 为线上创建，不允许线下导入覆盖` });
            continue;
          }
        }
      }

      const id = generateId('ba');
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const count = db.prepare("SELECT COUNT(*) as cnt FROM budget_adjustments WHERE doc_no LIKE ?").get(`BA-${dateStr}%`).cnt;
      const docNo = item.doc_no || `BA-${dateStr}-${String(count + 1).padStart(4, '0')}`;

      db.prepare(`
        INSERT INTO budget_adjustments
        (id, batch_no, source, doc_no, title, department, requester_id, current_handler_id,
         responsible_person, priority, deadline, original_budget, adjust_amount, adjust_reason,
         status, version, exception_tags)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 1, '[]')
      `).run(
        id, realBatchNo, source, docNo,
        item.title || '导入预算调整单',
        item.department || user.department || '未指定',
        user.id, user.id,
        item.responsible_person || user.name,
        item.priority || 'normal',
        item.deadline || null,
        item.original_budget || 0,
        item.adjust_amount || 0,
        item.adjust_reason || ''
      );

      db.prepare(`
        INSERT INTO processing_records (id, adjustment_id, operator_id, from_status, to_status, action, comment, version)
        VALUES (?, ?, ?, NULL, 'draft', 'import', ?, 1)
      `).run(generateId('pr'), id, user.id, `从 ${source} 批量导入`);

      successCount++;
      results.push({ id, doc_no: docNo, success: true });
    } catch (e) {
      failCount++;
      results.push({ success: false, error_code: 'internal_error', error_message: e.message });
    }
  }

  db.prepare(`
    INSERT INTO import_batches
    (id, batch_no, source, imported_by, total_count, success_count, fail_count, diff_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(batchId, realBatchNo, source, user.id, items.length, successCount, failCount,
    JSON.stringify({ imported: successCount, duplicates, conflicts, failed: failCount }));

  for (let i = 0; i < results.length; i++) {
    db.prepare(`
      INSERT INTO batch_results (id, batch_id, adjustment_id, success, error_code, error_message)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateId('br'), batchId, results[i].id || null, results[i].success ? 1 : 0, results[i].error_code || null, results[i].error_message || null);
  }

  return c.json({
    batch_id: batchId,
    batch_no: realBatchNo,
    total: items.length,
    success: successCount,
    failed: failCount,
    results,
    diff_summary: { imported: successCount, duplicates, conflicts, failed: failCount },
  });
});

const PORT = 8105;
console.log(`Starting budget adjustment backend on port ${PORT}...`);
serve({
  fetch: app.fetch,
  port: PORT,
});

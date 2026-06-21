import { Hono } from 'hono';
import { cors } from 'hono/cors';
import Database from 'better-sqlite3';
import { getDb } from './db.js';
import { runSeed } from './seed.js';
import { STATUS_FLOW, EXCEPTION_TYPE_LABEL } from './types.js';
import type {
  ChangeRequest, ChangeRequestStatus, ProcessRecord, Attachment,
  AuditNote, ExceptionRecord, ExceptionType, User, ProcessAction, AuditNoteType, ChangeType, UserRole
} from './types.js';
import { z } from 'zod';

const app = new Hono();

app.use('*', cors({
  origin: ['http://localhost:3001'],
  allowHeaders: ['Content-Type', 'X-User-Role', 'X-User-Name'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  exposeHeaders: ['Content-Length'],
  maxAge: 600,
  credentials: false,
}));

const db = getDb();
runSeed();

const getUserFromHeaders = (c: any): { username: string; role: UserRole; name: string } | null => {
  const username = c.req.header('X-User-Name');
  const role = c.req.header('X-User-Role') as UserRole;
  if (!username || !role) return null;
  return { username, role, name: username };
};

app.get('/api/meta', (c) => {
  return c.json({
    statuses: STATUS_FLOW,
    exceptionTypes: EXCEPTION_TYPE_LABEL,
    changeTypes: {
      transfer: '调岗',
      salary_adjust: '调薪',
      transfer_and_salary: '调岗调薪',
    },
    roles: {
      hr_specialist: '人事专员',
      salary_supervisor: '薪酬主管',
      hrbp_manager: 'HRBP负责人',
    },
    urgencies: {
      low: '低',
      normal: '普通',
      high: '紧急',
    },
  });
});

app.get('/api/users', (c) => {
  const users = db.prepare('SELECT id, username, name, role, department FROM users').all() as User[];
  return c.json(users);
});

const listFilterSchema = z.object({
  status: z.string().optional(),
  assignee_role: z.string().optional(),
  keyword: z.string().optional(),
  created_by: z.string().optional(),
  exception_type: z.string().optional(),
});

app.get('/api/change-requests', (c) => {
  const query = c.req.query();
  const parsed = listFilterSchema.safeParse(query);
  const filters = parsed.success ? parsed.data : {};

  const whereClauses: string[] = [];
  const params: Record<string, any> = {};

  if (filters.status) {
    const allowed: ChangeRequestStatus[] = ['draft', 'pending_correction', 'rejected'];
    if (filters.status === 'pending_review') {
      whereClauses.push(`cr.status IN ('pending_transfer_salary_review','pending_budget_verify','pending_effective_confirm')`);
    } else if (allowed.includes(filters.status as ChangeRequestStatus) || filters.status === 'archived') {
      whereClauses.push('cr.status = @status');
      params.status = filters.status;
    }
  }

  if (filters.assignee_role) {
    whereClauses.push('cr.assignee_role = @assignee_role');
    params.assignee_role = filters.assignee_role;
  }

  if (filters.keyword) {
    whereClauses.push(`(cr.employee_name LIKE @keyword OR cr.request_no LIKE @keyword OR cr.employee_id LIKE @keyword)`);
    params.keyword = `%${filters.keyword}%`;
  }

  if (filters.created_by) {
    whereClauses.push('cr.created_by = @created_by');
    params.created_by = filters.created_by;
  }

  let joinException = '';
  if (filters.exception_type) {
    joinException = 'INNER JOIN exception_records ex ON ex.request_id = cr.id';
    whereClauses.push('ex.exception_type = @exception_type');
    params.exception_type = filters.exception_type;
  }

  const where = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const sql = `
    SELECT DISTINCT cr.*
    FROM change_requests cr
    ${joinException}
    ${where}
    ORDER BY
      CASE cr.status
        WHEN 'pending_correction' THEN 0
        WHEN 'pending_transfer_salary_review' THEN 1
        WHEN 'pending_budget_verify' THEN 2
        WHEN 'pending_effective_confirm' THEN 3
        WHEN 'draft' THEN 4
        WHEN 'rejected' THEN 5
        WHEN 'archived' THEN 6
        ELSE 7
      END,
      cr.is_overdue DESC,
      cr.is_near_due DESC,
      cr.updated_at DESC
  `;

  const rows = db.prepare(sql).all(params) as ChangeRequest[];

  const groups: Record<string, ChangeRequest[]> = {
    overdue: [],
    near_due: [],
    normal: [],
  };
  for (const r of rows) {
    if (r.is_overdue) groups.overdue.push(r);
    else if (r.is_near_due) groups.near_due.push(r);
    else groups.normal.push(r);
  }

  return c.json({ list: rows, groups, total: rows.length });
});

app.get('/api/change-requests/:id', (c) => {
  const id = Number(c.req.param('id'));
  const cr = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id) as ChangeRequest | undefined;
  if (!cr) return c.json({ error: 'Not found' }, 404);

  const attachments = db.prepare('SELECT * FROM attachments WHERE request_id = ? ORDER BY uploaded_at DESC').all(id) as Attachment[];
  const processRecords = db.prepare('SELECT * FROM process_records WHERE request_id = ? ORDER BY created_at DESC').all(id) as ProcessRecord[];
  const auditNotes = db.prepare('SELECT * FROM audit_notes WHERE request_id = ? ORDER BY created_at DESC').all(id) as AuditNote[];
  const exceptions = db.prepare('SELECT * FROM exception_records WHERE request_id = ? ORDER BY created_at DESC').all(id) as ExceptionRecord[];

  return c.json({
    request: cr,
    attachments,
    processRecords,
    auditNotes,
    exceptions,
  });
});

const createSchema = z.object({
  employee_id: z.string(),
  employee_name: z.string(),
  employee_department: z.string(),
  current_position: z.string(),
  current_salary: z.number(),
  change_type: z.enum(['transfer', 'salary_adjust', 'transfer_and_salary']),
  target_department: z.string().optional(),
  target_position: z.string().optional(),
  target_salary: z.number().optional(),
  effective_date: z.string(),
  urgency: z.enum(['low', 'normal', 'high']).optional().default('normal'),
  due_date: z.string().optional(),
});

app.post('/api/change-requests', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  if (user.role !== 'hr_specialist') return c.json({ error: 'Forbidden' }, 403);

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const d = parsed.data;

  const datePrefix = new Date().toISOString().slice(0, 7).replace('-', '');
  const nextSeq = (db.prepare('SELECT COALESCE(MAX(id),0)+1 as n FROM change_requests').get() as { n: number }).n;
  const request_no = `CR-${datePrefix}-${String(nextSeq).padStart(4, '0')}`;

  const budget_impact = Math.max(0, (d.target_salary ?? d.current_salary) - d.current_salary);

  const info = db.prepare(`
    INSERT INTO change_requests (
      request_no, employee_id, employee_name, employee_department,
      current_position, current_salary, change_type, target_department,
      target_position, target_salary, effective_date, budget_impact,
      status, assignee_role, urgency, due_date, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'hr_specialist', ?, ?, ?)
  `).run(
    request_no, d.employee_id, d.employee_name, d.employee_department,
    d.current_position, d.current_salary, d.change_type,
    d.target_department ?? null, d.target_position ?? null,
    d.target_salary ?? null, d.effective_date, budget_impact,
    d.urgency, d.due_date ?? null, user.username
  );

  const id = Number(info.lastInsertRowid);
  db.prepare(`
    INSERT INTO process_records (request_id, action, from_status, to_status, operator_role, operator, comment)
    VALUES (?, 'create', NULL, 'draft', ?, ?, ?)
  `).run(id, user.role, user.username, '创建异动申请');

  const created = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id);
  return c.json({ request: created }, 201);
});

const updateSchema = z.object({
  employee_id: z.string().optional(),
  employee_name: z.string().optional(),
  employee_department: z.string().optional(),
  current_position: z.string().optional(),
  current_salary: z.number().optional(),
  change_type: z.enum(['transfer', 'salary_adjust', 'transfer_and_salary']).optional(),
  target_department: z.string().optional().nullable(),
  target_position: z.string().optional().nullable(),
  target_salary: z.number().optional().nullable(),
  effective_date: z.string().optional(),
  urgency: z.enum(['low', 'normal', 'high']).optional(),
  due_date: z.string().optional().nullable(),
});

app.put('/api/change-requests/:id', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  const existing = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id) as ChangeRequest | undefined;
  if (!existing) return c.json({ error: 'Not found' }, 404);

  if (existing.last_locked_by && existing.last_locked_by !== user.username) {
    const lockedTime = existing.last_locked_at ? new Date(existing.last_locked_at).getTime() : 0;
    if (Date.now() - lockedTime < 5 * 60 * 1000) {
      db.prepare(`
        INSERT INTO exception_records (request_id, exception_type, exception_reason, status, operator)
        VALUES (?, 'concurrent_conflict', ?, 'open', ?)
      `).run(id, `用户 ${existing.last_locked_by} 正在编辑，存在并发冲突`, user.username);
      return c.json({ error: '该申请正被其他用户编辑，请稍后再试', type: 'concurrent_conflict' }, 409);
    }
  }

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const d = parsed.data;

  const editableStatuses: ChangeRequestStatus[] = ['draft', 'pending_correction'];
  if (!editableStatuses.includes(existing.status)) {
    return c.json({ error: '当前状态不可编辑' }, 400);
  }

  const fields = Object.entries(d).filter(([_, v]) => v !== undefined);
  if (fields.length === 0) return c.json({ request: existing });

  const sets = fields.map(([k]) => `${k} = ?`).join(', ');
  const values = fields.map(([_, v]) => v);
  values.push(id);

  const newCurrentSalary = d.current_salary ?? existing.current_salary;
  const newTargetSalary = d.target_salary ?? existing.target_salary ?? existing.current_salary;
  const budget_impact = Math.max(0, newTargetSalary - newCurrentSalary);

  db.prepare(`UPDATE change_requests SET ${sets}, budget_impact = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1 WHERE id = ?`)
    .run(...values.slice(0, -1), budget_impact, id);

  if (existing.status === 'pending_correction') {
    db.prepare(`
      INSERT INTO process_records (request_id, action, from_status, to_status, operator_role, operator, comment)
      VALUES (?, 'correction_submit', 'pending_correction', 'pending_correction', ?, ?, '补正申请信息')
    `).run(id, user.role, user.username);
  }

  const updated = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id);
  return c.json({ request: updated });
});

app.post('/api/change-requests/:id/lock', (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  const existing = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id) as ChangeRequest | undefined;
  if (!existing) return c.json({ error: 'Not found' }, 404);

  if (existing.last_locked_by && existing.last_locked_by !== user.username) {
    const lockedTime = existing.last_locked_at ? new Date(existing.last_locked_at).getTime() : 0;
    if (Date.now() - lockedTime < 5 * 60 * 1000) {
      return c.json({ error: '该申请正被其他用户编辑', lockedBy: existing.last_locked_by }, 409);
    }
  }

  db.prepare('UPDATE change_requests SET last_locked_by = ?, last_locked_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(user.username, id);
  return c.json({ ok: true });
});

app.post('/api/change-requests/:id/unlock', (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  db.prepare('UPDATE change_requests SET last_locked_by = NULL, last_locked_at = NULL WHERE id = ?').run(id);
  return c.json({ ok: true });
});

const actionSchema = z.object({
  action: z.enum([
    'submit',
    'transfer_salary_review_pass', 'transfer_salary_review_reject',
    'budget_verify_pass', 'budget_verify_reject',
    'effective_confirm_pass', 'effective_confirm_reject',
    'return', 'archive',
  ]),
  comment: z.string().optional(),
  evidence: z.string().optional(),
  exception_type: z.enum(['missing_materials', 'overdue', 'returned']).optional(),
  exception_reason: z.string().optional(),
  audit_note: z.string().optional(),
  expected_version: z.number().optional(),
});

type ActionInfo = {
  from: ChangeRequestStatus[];
  to: ChangeRequestStatus;
  role: UserRole;
  assignee: UserRole | null;
};

const ACTION_MAP: Record<ProcessAction, ActionInfo> = {
  create: { from: [], to: 'draft', role: 'hr_specialist', assignee: 'hr_specialist' },
  submit: { from: ['draft', 'pending_correction'], to: 'pending_transfer_salary_review', role: 'hr_specialist', assignee: 'salary_supervisor' },
  transfer_salary_review_pass: { from: ['pending_transfer_salary_review'], to: 'pending_budget_verify', role: 'salary_supervisor', assignee: 'salary_supervisor' },
  transfer_salary_review_reject: { from: ['pending_transfer_salary_review'], to: 'pending_correction', role: 'salary_supervisor', assignee: 'hr_specialist' },
  budget_verify_pass: { from: ['pending_budget_verify'], to: 'pending_effective_confirm', role: 'salary_supervisor', assignee: 'hrbp_manager' },
  budget_verify_reject: { from: ['pending_budget_verify'], to: 'pending_correction', role: 'salary_supervisor', assignee: 'hr_specialist' },
  effective_confirm_pass: { from: ['pending_effective_confirm'], to: 'archived', role: 'hrbp_manager', assignee: null },
  effective_confirm_reject: { from: ['pending_effective_confirm'], to: 'pending_correction', role: 'hrbp_manager', assignee: 'hr_specialist' },
  correction_submit: { from: ['pending_correction'], to: 'pending_correction', role: 'hr_specialist', assignee: 'hr_specialist' },
  return: { from: ['pending_transfer_salary_review', 'pending_budget_verify', 'pending_effective_confirm'], to: 'pending_correction', role: 'salary_supervisor', assignee: 'hr_specialist' },
  archive: { from: ['archived', 'pending_effective_confirm'], to: 'archived', role: 'hrbp_manager', assignee: null },
};

function validateRoleQueue(userRole: UserRole, assigneeRole: UserRole | null, actionRole: UserRole): { ok: boolean; error?: string } {
  if (actionRole !== null && userRole !== actionRole) {
    return { ok: false, error: `该操作应由${actionRole}处理，当前用户无权限` };
  }

  if (assigneeRole && userRole !== assigneeRole) {
    return { ok: false, error: `该申请指定由${assigneeRole}处理，请移交对应角色` };
  }

  return { ok: true };
}

function writeStatusTransition(
  tx: Database.Transaction,
  requestId: number,
  action: ProcessAction,
  fromStatus: ChangeRequestStatus | null,
  toStatus: ChangeRequestStatus,
  userRole: UserRole,
  username: string,
  evidence: string | null,
  comment: string | null
) {
  db.prepare(`
    UPDATE change_requests
    SET status = ?, assignee_role = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
    WHERE id = ?
  `).run(toStatus, ACTION_MAP[action].assignee, requestId);

  db.prepare(`
    INSERT INTO process_records (request_id, action, from_status, to_status, operator_role, operator, evidence, comment)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(requestId, action, fromStatus, toStatus, userRole, username, evidence, comment);
}

function writeException(
  requestId: number,
  exceptionType: ExceptionType,
  exceptionReason: string,
  username: string
) {
  db.prepare(`
    INSERT INTO exception_records (request_id, exception_type, exception_reason, status, operator)
    VALUES (?, ?, ?, 'open', ?)
  `).run(requestId, exceptionType, exceptionReason, username);
}

function writeAuditNote(
  requestId: number,
  noteType: AuditNoteType,
  content: string,
  username: string,
  userRole: UserRole
) {
  db.prepare(`
    INSERT INTO audit_notes (request_id, note_type, content, operator, operator_role)
    VALUES (?, ?, ?, ?, ?)
  `).run(requestId, noteType, content, username, userRole);
}

app.post('/api/change-requests/:id/action', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const { action, comment, evidence, exception_type, exception_reason, audit_note, expected_version } = parsed.data;

  const existing = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id) as ChangeRequest | undefined;
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const info = ACTION_MAP[action];
  if (!info) return c.json({ error: 'Invalid action' }, 400);

  const roleCheck = validateRoleQueue(user.role, existing.assignee_role as UserRole | null, info.role);
  if (!roleCheck.ok) return c.json({ error: roleCheck.error }, 403);

  if (!info.from.includes(existing.status as ChangeRequestStatus) && action !== 'archive') {
    return c.json({ error: `当前状态(${existing.status})不能执行此操作` }, 400);
  }

  if (existing.version !== (expected_version ?? existing.version)) {
    writeException(id, 'concurrent_conflict', `数据版本冲突：本地版本v${existing.version}已过期，请刷新后重试`, user.username);
    return c.json({ error: '数据版本冲突，请刷新后重试', type: 'concurrent_conflict' }, 409);
  }

  if ((action.includes('reject') || action === 'return') && !exception_reason) {
    return c.json({ error: '退回操作必须填写异常原因' }, 400);
  }

  const tx = db.transaction(() => {
    writeStatusTransition(
      tx, id, action, existing.status as ChangeRequestStatus, info.to,
      user.role, user.username, evidence ?? null, comment ?? null
    );

    if ((action.includes('reject') || action === 'return') && exception_type && exception_reason) {
      writeException(id, exception_type, exception_reason, user.username);
    }

    if (audit_note && audit_note.trim()) {
      writeAuditNote(id, action.includes('reject') || action === 'return' ? 'exception' : 'comment', audit_note, user.username, user.role);
    }

    if (action === 'effective_confirm_pass') {
      db.prepare("UPDATE exception_records SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE request_id = ? AND status = 'open'")
        .run(id);
      writeAuditNote(id, 'flag', '异动申请已生效确认，所有异常已标记处理完成', user.username, user.role);
    }
  });
  tx();

  const updated = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id);
  return c.json({ request: updated });
});

const batchActionSchema = z.object({
  ids: z.array(z.number()),
  action: z.enum([
    'submit',
    'transfer_salary_review_pass', 'transfer_salary_review_reject',
    'budget_verify_pass', 'budget_verify_reject',
    'effective_confirm_pass', 'effective_confirm_reject',
    'return', 'archive',
  ]),
  comment: z.string().optional(),
  evidence: z.string().optional(),
  exception_type: z.enum(['missing_materials', 'overdue', 'returned']).optional(),
  exception_reason: z.string().optional(),
  audit_note: z.string().optional(),
});

app.post('/api/change-requests/batch-action', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const parsed = batchActionSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);
  const { ids, action, comment, evidence, exception_type, exception_reason, audit_note } = parsed.data;

  const info = ACTION_MAP[action];
  if (!info) return c.json({ error: 'Invalid action' }, 400);

  if ((action.includes('reject') || action === 'return') && !exception_reason) {
    return c.json({ error: '批量退回操作必须填写异常原因' }, 400);
  }

  const roleCheck = validateRoleQueue(user.role, null, info.role);
  if (!roleCheck.ok) return c.json({ error: roleCheck.error }, 403);

  const results: { id: number; success: boolean; error?: string }[] = [];

  const tx = db.transaction(() => {
    for (const id of ids) {
      const existing = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(id) as ChangeRequest | undefined;
      if (!existing) {
        results.push({ id, success: false, error: '申请不存在' });
        continue;
      }
      if (!info.from.includes(existing.status as ChangeRequestStatus) && action !== 'archive') {
        results.push({ id, success: false, error: `状态 ${existing.status} 不可执行此操作` });
        continue;
      }

      writeStatusTransition(
        tx, id, action, existing.status as ChangeRequestStatus, info.to,
        user.role, user.username, evidence ?? null, comment ?? null
      );

      if ((action.includes('reject') || action === 'return') && exception_type && exception_reason) {
        writeException(id, exception_type, exception_reason, user.username);
      }

      if (audit_note && audit_note.trim()) {
        writeAuditNote(id, action.includes('reject') || action === 'return' ? 'exception' : 'comment', audit_note, user.username, user.role);
      }

      if (action === 'effective_confirm_pass') {
        db.prepare("UPDATE exception_records SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE request_id = ? AND status = 'open'")
          .run(id);
        writeAuditNote(id, 'flag', '批量生效确认完成，所有异常已标记处理', user.username, user.role);
      }

      results.push({ id, success: true });
    }
  });
  tx();

  return c.json({ results });
});

app.post('/api/change-requests/:id/attachments', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  const existing = db.prepare('SELECT id FROM change_requests WHERE id = ?').get(id);
  if (!existing) return c.json({ error: 'Not found' }, 404);

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }

  const { file_name, file_type, file_size } = body;
  if (!file_name) return c.json({ error: '缺少文件名' }, 400);

  const info = db.prepare(`
    INSERT INTO attachments (request_id, file_name, file_type, file_size, uploaded_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, file_name, file_type ?? null, file_size ?? 0, user.username);

  const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(Number(info.lastInsertRowid));
  return c.json({ attachment: att }, 201);
});

app.delete('/api/attachments/:id', (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as Attachment | undefined;
  if (!att) return c.json({ error: 'Not found' }, 404);
  if (att.uploaded_by !== user.username && user.role !== 'hrbp_manager') {
    return c.json({ error: '无权删除该附件' }, 403);
  }

  db.prepare('DELETE FROM attachments WHERE id = ?').run(id);
  return c.json({ ok: true });
});

const auditSchema = z.object({
  note_type: z.enum(['comment', 'warning', 'flag', 'exception']),
  content: z.string().min(1),
});

app.post('/api/change-requests/:id/audit-notes', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  const existing = db.prepare('SELECT id FROM change_requests WHERE id = ?').get(id);
  if (!existing) return c.json({ error: 'Not found' }, 404);

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const parsed = auditSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);

  const info = db.prepare(`
    INSERT INTO audit_notes (request_id, note_type, content, operator, operator_role)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, parsed.data.note_type, parsed.data.content, user.username, user.role);

  const note = db.prepare('SELECT * FROM audit_notes WHERE id = ?').get(Number(info.lastInsertRowid));
  return c.json({ note }, 201);
});

const exceptionResolveSchema = z.object({
  resolution: z.string().min(1),
});

app.post('/api/exceptions/:id/resolve', async (c) => {
  const user = getUserFromHeaders(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const id = Number(c.req.param('id'));

  const ex = db.prepare('SELECT * FROM exception_records WHERE id = ?').get(id) as ExceptionRecord | undefined;
  if (!ex) return c.json({ error: 'Not found' }, 404);

  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  const parsed = exceptionResolveSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues }, 400);

  db.prepare(`
    UPDATE exception_records
    SET status = 'resolved', resolution = ?, resolved_at = CURRENT_TIMESTAMP, operator = ?
    WHERE id = ?
  `).run(parsed.data.resolution, user.username, id);

  const updated = db.prepare('SELECT * FROM exception_records WHERE id = ?').get(id);
  return c.json({ exception: updated });
});

app.get('/api/health', (c) => c.json({ ok: true, time: new Date().toISOString() }));

export default app;

import { Hono } from 'hono';
import { z } from 'zod';
import db from '../db.js';
import {
  APPROVAL_STATUS,
  APPROVAL_STATUS_NAMES,
  ROLES,
  RoleType,
  URGENCY_NAMES
} from '../constants.js';
import { authMiddleware, AuthContext, writeAuditLog, getIpAddress, requireRole } from '../middleware.js';
import { calcUrgency, generateFormNo, nowStr, validateDeadline } from '../utils.js';

const app = new Hono();

const createSchema = z.object({
  exhibition_name: z.string().min(1, '展会名称不能为空'),
  booth_no: z.string().min(1, '展位号不能为空'),
  exhibitor_name: z.string().min(1, '展商名称不能为空'),
  contact_person: z.string().optional(),
  contact_phone: z.string().optional(),
  build_area: z.number().optional(),
  build_start_date: z.string().optional(),
  build_end_date: z.string().optional(),
  deadline: z.string().min(1, '截止日期不能为空'),
  remark: z.string().optional()
});

const updateSchema = z.object({
  exhibition_name: z.string().optional(),
  booth_no: z.string().optional(),
  exhibitor_name: z.string().optional(),
  contact_person: z.string().optional(),
  contact_phone: z.string().optional(),
  build_area: z.number().optional(),
  build_start_date: z.string().optional(),
  build_end_date: z.string().optional(),
  deadline: z.string().optional(),
  remark: z.string().optional()
});

app.use('*', authMiddleware);

const checkStateConflict = (current: string, expected: string): boolean => {
  return current !== expected;
};

const formatApproval = (row: any, role: RoleType) => {
  const urgency = calcUrgency(row.deadline);
  const result: any = {
    ...row,
    status_name: APPROVAL_STATUS_NAMES[row.status as keyof typeof APPROVAL_STATUS_NAMES],
    urgency,
    urgency_name: URGENCY_NAMES[urgency],
    deadline_warning: urgency === 'overdue' ? '已逾期' : urgency === 'warning' ? '即将到期' : null
  };

  if (role === ROLES.REGISTRAR) {
    result.allowed_actions = [];
    if (row.status === APPROVAL_STATUS.DRAFT) {
      result.allowed_actions.push('edit', 'delete', 'submit', 'save_draft');
    }
    if (row.status === APPROVAL_STATUS.SUPPLEMENT) {
      result.allowed_actions.push('edit', 'resubmit');
    }
  } else if (role === ROLES.SUPERVISOR) {
    result.allowed_actions = [];
    if (row.status === APPROVAL_STATUS.DRAFT || row.status === APPROVAL_STATUS.SUPPLEMENT) {
      result.allowed_actions.push('supplement');
    }
    if (row.status === APPROVAL_STATUS.DRAFT || row.status === APPROVAL_STATUS.SUPPLEMENT) {
      result.allowed_actions.push('process');
    }
  } else if (role === ROLES.REVIEWER) {
    result.allowed_actions = [];
    if (row.status === APPROVAL_STATUS.PENDING_REVIEW) {
      result.allowed_actions.push('archive', 'return');
    }
  }

  return result;
};

app.get('/', async (c: AuthContext) => {
  const user = c.user!;
  const { status, keyword, urgency, page = 1, page_size = 20 } = c.req.query();

  let whereClause: string[] = [];
  let params: any[] = [];

  if (user.role === ROLES.REGISTRAR) {
    whereClause.push('created_by = ?');
    params.push(user.userId);
  }

  if (status && status !== 'all') {
    whereClause.push('status = ?');
    params.push(status);
  }

  if (urgency && urgency !== 'all') {
    const now = new Date();
    if (urgency === 'overdue') {
      whereClause.push('deadline < ?');
      params.push(now.toISOString().split('T')[0]);
    } else if (urgency === 'warning') {
      const limit = new Date();
      limit.setDate(limit.getDate() + 2);
      whereClause.push('deadline >= ? AND deadline <= ?');
      params.push(now.toISOString().split('T')[0], limit.toISOString().split('T')[0]);
    } else {
      const limit = new Date();
      limit.setDate(limit.getDate() + 2);
      whereClause.push('deadline > ?');
      params.push(limit.toISOString().split('T')[0]);
    }
  }

  if (keyword) {
    whereClause.push('(form_no LIKE ? OR exhibitor_name LIKE ? OR booth_no LIKE ? OR exhibition_name LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }

  const where = whereClause.length ? `WHERE ${whereClause.join(' AND ')}` : '';

  const countStmt = db.prepare(`SELECT COUNT(*) as total FROM approval_forms ${where}`);
  const { total } = countStmt.get(...params) as any;

  const offset = (Number(page) - 1) * Number(page_size);
  const listStmt = db.prepare(`
    SELECT a.*, u.name as creator_name
    FROM approval_forms a
    LEFT JOIN users u ON a.created_by = u.id
    ${where}
    ORDER BY
      CASE a.status
        WHEN 'draft' THEN 1
        WHEN 'supplement' THEN 2
        WHEN 'pending_review' THEN 3
        WHEN 'archived' THEN 4
      END ASC,
      a.deadline ASC,
      a.created_at DESC
    LIMIT ? OFFSET ?
  `);
  const rows = listStmt.all(...params, Number(page_size), offset) as any[];

  const list = rows.map(r => formatApproval(r, user.role));

  const groupCounts = db.prepare(`
    SELECT status, COUNT(*) as count FROM approval_forms
    ${user.role === ROLES.REGISTRAR ? 'WHERE created_by = ?' : ''}
    GROUP BY status
  `);
  const groupRows = (user.role === ROLES.REGISTRAR
    ? groupCounts.all(user.userId)
    : groupCounts.all()) as any[];

  const stats = {
    draft: 0,
    supplement: 0,
    pending_review: 0,
    archived: 0,
    total: Number(total)
  };
  groupRows.forEach((g: any) => {
    stats[g.status as keyof typeof stats] = Number(g.count);
  });
  stats.supplement = stats.supplement;

  return c.json({
    code: 0,
    data: {
      list,
      total: Number(total),
      page: Number(page),
      page_size: Number(page_size),
      stats
    }
  });
});

app.get('/stats', async (c: AuthContext) => {
  const user = c.user!;
  const where = user.role === ROLES.REGISTRAR ? 'WHERE created_by = ?' : '';
  const params = user.role === ROLES.REGISTRAR ? [user.userId] : [];

  const groupRows = db.prepare(`
    SELECT status, COUNT(*) as count FROM approval_forms
    ${where}
    GROUP BY status
  `).all(...params) as any[];

  const stats: any = {
    draft: { count: 0, name: '草稿' },
    supplement: { count: 0, name: '退回补正' },
    pending_review: { count: 0, name: '待复核' },
    archived: { count: 0, name: '已归档' },
    all: { count: 0, name: '全部' }
  };

  let total = 0;
  groupRows.forEach((g: any) => {
    if (stats[g.status]) {
      stats[g.status].count = Number(g.count);
      total += Number(g.count);
    }
  });
  stats.all.count = total;

  return c.json({ code: 0, data: stats });
});

app.get('/:id', async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));

  const row = db.prepare(`
    SELECT a.*, u.name as creator_name
    FROM approval_forms a
    LEFT JOIN users u ON a.created_by = u.id
    WHERE a.id = ?
  `).get(id) as any;

  if (!row) {
    return c.json({ code: 404, message: '搭建审批单不存在' }, 404);
  }

  if (user.role === ROLES.REGISTRAR && row.created_by !== user.userId) {
    return c.json({ code: 403, message: '无权访问该审批单' }, 403);
  }

  const buildApp = db.prepare('SELECT * FROM build_applications WHERE approval_id = ?').get(id);
  const drawingReview = db.prepare('SELECT * FROM drawing_reviews WHERE approval_id = ?').get(id);
  const entryRelease = db.prepare('SELECT * FROM entry_releases WHERE approval_id = ?').get(id);
  const auditLogs = db.prepare(`
    SELECT * FROM audit_logs
    WHERE approval_id = ? OR (approval_id IS NULL AND module = '认证')
    ORDER BY created_at DESC
    LIMIT 100
  `).all(id) as any[];

  const form = formatApproval(row, user.role);
  form.modules_ready = {
    build_application: !!buildApp,
    drawing_review: !!drawingReview,
    entry_release: !!entryRelease
  };

  return c.json({
    code: 0,
    data: {
      ...form,
      build_application: buildApp || null,
      drawing_review: drawingReview || null,
      entry_release: entryRelease || null,
      audit_logs: auditLogs
    }
  });
});

app.post('/', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ code: 400, message: parsed.error.errors[0].message }, 400);
  }

  const dlCheck = validateDeadline(parsed.data.deadline);
  if (!dlCheck.valid) {
    return c.json({ code: 400, message: dlCheck.message }, 400);
  }

  const formNo = generateFormNo();
  const stmt = db.prepare(`
    INSERT INTO approval_forms
    (form_no, exhibition_name, booth_no, exhibitor_name, contact_person, contact_phone,
     build_area, build_start_date, build_end_date, deadline, status, created_by,
     current_handler, responsible_person)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)
  `);

  const result = stmt.run(
    formNo,
    parsed.data.exhibition_name,
    parsed.data.booth_no,
    parsed.data.exhibitor_name,
    parsed.data.contact_person || '',
    parsed.data.contact_phone || '',
    parsed.data.build_area || 0,
    parsed.data.build_start_date || '',
    parsed.data.build_end_date || '',
    parsed.data.deadline,
    user.userId,
    user.name,
    user.name
  );

  const id = result.lastInsertRowid as number;

  db.prepare(`
    INSERT INTO build_applications (approval_id, created_at, updated_at)
    VALUES (?, datetime('now', 'localtime'), datetime('now', 'localtime'))
  `).run(id);
  db.prepare(`
    INSERT INTO drawing_reviews (approval_id, created_at, updated_at)
    VALUES (?, datetime('now', 'localtime'), datetime('now', 'localtime'))
  `).run(id);
  db.prepare(`
    INSERT INTO entry_releases (approval_id, created_at, updated_at)
    VALUES (?, datetime('now', 'localtime'), datetime('now', 'localtime'))
  `).run(id);

  writeAuditLog(id, user, '创建审批单', '搭建审批单', `单号: ${formNo}`, null, 'draft', getIpAddress(c));

  return c.json({ code: 0, message: '创建成功', data: { id, form_no: formNo } });
});

app.put('/:id', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const body = await c.req.json();

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) {
    return c.json({ code: 404, message: '审批单不存在' }, 404);
  }

  if (existing.created_by !== user.userId) {
    return c.json({ code: 403, message: '无权修改该审批单' }, 403);
  }

  if (![APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(existing.status)) {
    return c.json({ code: 409, message: `当前状态「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」不允许修改，存在状态冲突` }, 409);
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ code: 400, message: parsed.error.errors[0].message }, 400);
  }

  if (parsed.data.deadline) {
    const dlCheck = validateDeadline(parsed.data.deadline);
    if (!dlCheck.valid) {
      return c.json({ code: 400, message: dlCheck.message }, 400);
    }
  }

  const updates: string[] = [];
  const params: any[] = [];
  Object.entries(parsed.data).forEach(([k, v]) => {
    if (v !== undefined) {
      updates.push(`${k} = ?`);
      params.push(v);
    }
  });
  updates.push('updated_at = ?');
  params.push(nowStr());
  params.push(id);

  db.prepare(`UPDATE approval_forms SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  writeAuditLog(id, user, '修改审批单', '搭建审批单', '', existing.status, existing.status, getIpAddress(c));

  return c.json({ code: 0, message: '修改成功' });
});

app.delete('/:id', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) {
    return c.json({ code: 404, message: '审批单不存在' }, 404);
  }

  if (existing.created_by !== user.userId) {
    return c.json({ code: 403, message: '无权删除该审批单' }, 403);
  }

  if (existing.status !== APPROVAL_STATUS.DRAFT) {
    return c.json({ code: 409, message: `仅草稿状态可删除，当前状态「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」` }, 409);
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM build_applications WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM drawing_reviews WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM entry_releases WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM audit_logs WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM approval_forms WHERE id = ?').run(id);
  });
  tx();

  writeAuditLog(null, user, '删除审批单', '搭建审批单', `已删除ID: ${id}, 单号: ${existing.form_no}`, existing.status, null, getIpAddress(c));

  return c.json({ code: 0, message: '删除成功' });
});

app.post('/:id/submit', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (existing.created_by !== user.userId) return c.json({ code: 403, message: '无权操作' }, 403);

  if (checkStateConflict(existing.status, APPROVAL_STATUS.DRAFT)) {
    return c.json({ code: 409, message: `状态冲突：当前为「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」，仅「草稿」可提交` }, 409);
  }

  db.prepare(`
    UPDATE approval_forms
    SET status = 'draft', updated_at = ?, current_handler = '搭建审核主管'
    WHERE id = ?
  `).run(nowStr(), id);

  writeAuditLog(id, user, '提交审批单', '搭建审批单', '登记员已提交，等待搭建审核办理', 'draft', 'draft', getIpAddress(c));

  return c.json({ code: 0, message: '提交成功，请等待搭建审核办理' });
});

app.post('/:id/resubmit', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { remark } = await c.req.json();

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (existing.created_by !== user.userId) return c.json({ code: 403, message: '无权操作' }, 403);

  if (checkStateConflict(existing.status, APPROVAL_STATUS.SUPPLEMENT)) {
    return c.json({ code: 409, message: `状态冲突：当前为「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」，仅「退回补正」可重新提交` }, 409);
  }

  db.prepare(`
    UPDATE approval_forms
    SET status = 'draft', updated_at = ?, supplement_reason = NULL, current_handler = '搭建审核主管'
    WHERE id = ?
  `).run(nowStr(), id);

  writeAuditLog(id, user, '补正后重新提交', '搭建审批单', remark || '已补正，重新提交审核', 'supplement', 'draft', getIpAddress(c));

  return c.json({ code: 0, message: '补正后重新提交成功' });
});

app.post('/:id/supplement', requireRole(ROLES.SUPERVISOR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { reason } = await c.req.json();

  if (!reason || !reason.trim()) {
    return c.json({ code: 400, message: '退回补正必须填写原因' }, 400);
  }

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (![APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(existing.status)) {
    return c.json({ code: 409, message: `状态冲突：当前为「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」，仅草稿或退回补正状态可发起补正` }, 409);
  }

  const creator = db.prepare('SELECT name FROM users WHERE id = ?').get(existing.created_by) as any;

  db.prepare(`
    UPDATE approval_forms
    SET status = 'supplement', supplement_reason = ?, updated_at = ?,
        current_handler = ?, responsible_person = ?
    WHERE id = ?
  `).run(reason, nowStr(), creator?.name || '登记员', creator?.name || '登记员', id);

  writeAuditLog(id, user, '发起退回补正', '搭建审批单', `补正原因: ${reason}`, existing.status, 'supplement', getIpAddress(c));

  return c.json({ code: 0, message: '已退回补正，等待登记员处理' });
});

app.post('/:id/process', requireRole(ROLES.SUPERVISOR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { remark } = await c.req.json();

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (![APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(existing.status)) {
    return c.json({ code: 409, message: `状态冲突：当前为「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」，无法办理` }, 409);
  }

  const buildApp = db.prepare('SELECT * FROM build_applications WHERE approval_id = ?').get(id) as any;
  const drawing = db.prepare('SELECT * FROM drawing_reviews WHERE approval_id = ?').get(id) as any;
  const entry = db.prepare('SELECT * FROM entry_releases WHERE approval_id = ?').get(id) as any;

  if (!buildApp || buildApp.review_status !== 'approved') {
    return c.json({ code: 400, message: '搭建申请模块未审核通过，无法办理提交' }, 400);
  }
  if (!drawing || drawing.review_status !== 'approved') {
    return c.json({ code: 400, message: '图纸审核模块未审核通过，无法办理提交' }, 400);
  }
  if (!entry || entry.review_status !== 'approved') {
    return c.json({ code: 400, message: '进场放行模块未审核通过，无法办理提交' }, 400);
  }

  db.prepare(`
    UPDATE approval_forms
    SET status = 'pending_review', updated_at = ?, reviewed_at = ?,
        current_handler = '项目负责人', responsible_person = '项目负责人'
    WHERE id = ?
  `).run(nowStr(), nowStr(), id);

  writeAuditLog(id, user, '办理完成，送复核', '搭建审批单', remark || '三个业务模块均已通过，提交项目负责人复核归档', existing.status, 'pending_review', getIpAddress(c));

  return c.json({ code: 0, message: '办理完成，已送项目负责人复核' });
});

app.post('/:id/archive', requireRole(ROLES.REVIEWER), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { remark } = await c.req.json();

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (checkStateConflict(existing.status, APPROVAL_STATUS.PENDING_REVIEW)) {
    return c.json({ code: 409, message: `状态冲突：当前为「${APPROVAL_STATUS_NAMES[existing.status as keyof typeof APPROVAL_STATUS_NAMES]}」，仅「待复核」可归档` }, 409);
  }

  db.prepare(`
    UPDATE approval_forms
    SET status = 'archived', updated_at = ?, archived_at = ?,
        current_handler = NULL, responsible_person = 'system'
    WHERE id = ?
  `).run(nowStr(), nowStr(), id);

  writeAuditLog(id, user, '复核归档', '搭建审批单', remark || '项目负责人已确认归档', 'pending_review', 'archived', getIpAddress(c));

  return c.json({ code: 0, message: '已完成归档，流程闭环' });
});

app.post('/:id/return', requireRole(ROLES.REVIEWER), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { reason } = await c.req.json();

  if (!reason || !reason.trim()) {
    return c.json({ code: 400, message: '退回必须填写原因' }, 400);
  }

  const existing = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as any;
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (checkStateConflict(existing.status, APPROVAL_STATUS.PENDING_REVIEW)) {
    return c.json({ code: 409, message: `状态冲突：仅「待复核」可退回` }, 409);
  }

  const creator = db.prepare('SELECT name FROM users WHERE id = ?').get(existing.created_by) as any;

  db.prepare(`
    UPDATE approval_forms
    SET status = 'supplement', supplement_reason = ?, updated_at = ?,
        current_handler = ?, responsible_person = ?
    WHERE id = ?
  `).run(`复核退回: ${reason}`, nowStr(), creator?.name || '登记员', creator?.name || '登记员', id);

  writeAuditLog(id, user, '复核退回', '搭建审批单', `退回原因: ${reason}`, 'pending_review', 'supplement', getIpAddress(c));

  return c.json({ code: 0, message: '已退回登记员补正' });
});

app.post('/batch/action', async (c: AuthContext) => {
  const user = c.user!;
  const { ids, action, reason } = await c.req.json();
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return c.json({ code: 400, message: '请选择要操作的审批单' }, 400);
  }

  const results: { id: number; success: boolean; message: string }[] = [];
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT * FROM approval_forms WHERE id IN (${placeholders})`).all(...ids) as any[];

  for (const row of rows) {
    let success = false;
    let message = '';

    try {
      if (action === 'supplement' && user.role === ROLES.SUPERVISOR) {
        if ([APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(row.status)) {
          const creator = db.prepare('SELECT name FROM users WHERE id = ?').get(row.created_by) as any;
          db.prepare(`
            UPDATE approval_forms SET status = 'supplement', supplement_reason = ?,
            updated_at = ?, current_handler = ?, responsible_person = ? WHERE id = ?
          `).run(reason || '批量补正', nowStr(), creator?.name || '', creator?.name || '', row.id);
          writeAuditLog(row.id, user, '批量发起补正', '搭建审批单', reason || '', row.status, 'supplement', getIpAddress(c));
          success = true; message = '已退回补正';
        } else {
          message = `状态冲突: ${APPROVAL_STATUS_NAMES[row.status as keyof typeof APPROVAL_STATUS_NAMES]}`;
        }
      } else if (action === 'process' && user.role === ROLES.SUPERVISOR) {
        if ([APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(row.status)) {
          const buildApp = db.prepare('SELECT review_status FROM build_applications WHERE approval_id = ?').get(row.id) as any;
          const drawing = db.prepare('SELECT review_status FROM drawing_reviews WHERE approval_id = ?').get(row.id) as any;
          const entry = db.prepare('SELECT review_status FROM entry_releases WHERE approval_id = ?').get(row.id) as any;
          if (buildApp?.review_status === 'approved' && drawing?.review_status === 'approved' && entry?.review_status === 'approved') {
            db.prepare(`
              UPDATE approval_forms SET status = 'pending_review', updated_at = ?, reviewed_at = ?,
              current_handler = '项目负责人', responsible_person = '项目负责人' WHERE id = ?
            `).run(nowStr(), nowStr(), row.id);
            writeAuditLog(row.id, user, '批量办理', '搭建审批单', '', row.status, 'pending_review', getIpAddress(c));
            success = true; message = '已送复核';
          } else {
            message = '业务模块未全部通过';
          }
        } else {
          message = `状态冲突`;
        }
      } else if (action === 'archive' && user.role === ROLES.REVIEWER) {
        if (row.status === APPROVAL_STATUS.PENDING_REVIEW) {
          db.prepare(`
            UPDATE approval_forms SET status = 'archived', updated_at = ?, archived_at = ?,
            current_handler = NULL, responsible_person = 'system' WHERE id = ?
          `).run(nowStr(), nowStr(), row.id);
          writeAuditLog(row.id, user, '批量归档', '搭建审批单', '', row.status, 'archived', getIpAddress(c));
          success = true; message = '已归档';
        } else {
          message = `状态冲突`;
        }
      } else if (action === 'delete' && user.role === ROLES.REGISTRAR) {
        if (row.status === APPROVAL_STATUS.DRAFT && row.created_by === user.userId) {
          const tx = db.transaction(() => {
            db.prepare('DELETE FROM build_applications WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM drawing_reviews WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM entry_releases WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM audit_logs WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM approval_forms WHERE id = ?').run(row.id);
          });
          tx();
          writeAuditLog(null, user, '批量删除', '搭建审批单', `删除单号: ${row.form_no}`, row.status, null, getIpAddress(c));
          success = true; message = '已删除';
        } else {
          message = '无权限或状态不允许';
        }
      } else {
        message = '无权限执行该操作';
      }
    } catch (e: any) {
      message = e.message || '操作异常';
    }

    results.push({ id: row.id, success, message });
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = results.length - successCount;

  return c.json({
    code: 0,
    message: `批量操作完成：成功 ${successCount} 条，失败 ${failCount} 条`,
    data: { results, success_count: successCount, fail_count: failCount }
  });
});

export default app;

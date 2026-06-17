import { Hono } from 'hono';
import { z } from 'zod';
import db from '../db.js';
import {
  APPROVAL_STATUS,
  APPROVAL_STATUS_NAMES,
  ROLES,
  RoleType,
  URGENCY_NAMES,
  REVIEW_STATUS,
  ALLOWED_ACTIONS,
  RESPONSIBLE_NAMES,
  SYSTEM_ACTOR,
} from '../constants.js';
import { authMiddleware, AuthContext, getIpAddress, requireRole } from '../middleware.js';
import { calcUrgency, generateFormNo, validateDeadline } from '../utils.js';
import type { ApprovalFormRow, ApprovalFormView, AuthenticatedUser, BatchResult } from '../types.js';
import {
  checkModulesAllApproved,
  checkStateConflict,
  getApprovalById,
  getCreatorName,
  isExpectedStatus,
  requireOwnership,
  stateConflictMessage,
  transitionApprovalState,
} from '../state-machine.js';

const app = new Hono();

const parseSafeJson = async (c: AuthContext): Promise<any> => {
  try {
    return await c.req.json();
  } catch (e) {
    return {};
  }
};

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
  remark: z.string().optional(),
});

const updateSchema = createSchema.partial();

app.use('*', authMiddleware);

const formatApproval = (row: any, user: AuthenticatedUser): ApprovalFormView => {
  const urgency = calcUrgency(row.deadline);
  const result: any = {
    ...row,
    status_name: APPROVAL_STATUS_NAMES[row.status as keyof typeof APPROVAL_STATUS_NAMES],
    urgency,
    urgency_name: URGENCY_NAMES[urgency],
    deadline_warning:
      urgency === 'overdue' ? '已逾期' : urgency === 'warning' ? '即将到期（2天内）' : null,
  };

  result.allowed_actions = [];
  if (user.role === ROLES.REGISTRAR && row.created_by === user.userId || user.role !== ROLES.REGISTRAR) {
    if (user.role === ROLES.REGISTRAR) {
      if (row.status === APPROVAL_STATUS.DRAFT) {
        result.allowed_actions.push('edit', 'delete', 'submit', 'save_draft');
      }
      if (row.status === APPROVAL_STATUS.SUPPLEMENT) {
        result.allowed_actions.push('edit', 'resubmit');
      }
    } else if (user.role === ROLES.SUPERVISOR) {
      if (row.status === APPROVAL_STATUS.DRAFT || row.status === APPROVAL_STATUS.SUPPLEMENT) {
        result.allowed_actions.push('supplement', 'process');
      }
    } else if (user.role === ROLES.REVIEWER) {
      if (row.status === APPROVAL_STATUS.PENDING_REVIEW) {
        result.allowed_actions.push('archive', 'return');
      }
    }
  }
  return result as ApprovalFormView;
};

app.get('/', async (c: AuthContext) => {
  const user = c.user!;
  const { status, keyword, urgency, page = 1, page_size = 20 } = c.req.query();

  const whereClause: string[] = [];
  const params: any[] = [];

  if (user.role === ROLES.REGISTRAR) {
    whereClause.push('a.created_by = ?');
    params.push(user.userId);
  }
  if (status && status !== 'all') {
    if (status === 'draft') {
      whereClause.push('a.status IN (?, ?)');
      params.push(APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT);
    } else {
      whereClause.push('a.status = ?');
      params.push(status);
    }
  }
  if (urgency && urgency !== 'all') {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    if (urgency === 'overdue') {
      whereClause.push('a.deadline < ?');
      params.push(today);
    } else if (urgency === 'warning') {
      const limit = new Date();
      limit.setDate(limit.getDate() + 2);
      whereClause.push('a.deadline >= ? AND a.deadline <= ?');
      params.push(today, limit.toISOString().split('T')[0]);
    } else {
      const limit = new Date();
      limit.setDate(limit.getDate() + 2);
      whereClause.push('a.deadline > ?');
      params.push(limit.toISOString().split('T')[0]);
    }
  }
  if (keyword) {
    whereClause.push('(a.form_no LIKE ? OR a.exhibitor_name LIKE ? OR a.booth_no LIKE ? OR a.exhibition_name LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }

  const where = whereClause.length ? `WHERE ${whereClause.join(' AND ')}` : '';

  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM approval_forms a ${where}`).get(...params) as any;

  const offset = (Number(page) - 1) * Number(page_size);
  const rows = db.prepare(`
    SELECT a.*, u.name AS creator_name
    FROM approval_forms a
    LEFT JOIN users u ON a.created_by = u.id
    ${where}
    ORDER BY
      CASE a.status
        WHEN '${APPROVAL_STATUS.DRAFT}' THEN 1
        WHEN '${APPROVAL_STATUS.SUPPLEMENT}' THEN 2
        WHEN '${APPROVAL_STATUS.PENDING_REVIEW}' THEN 3
        WHEN '${APPROVAL_STATUS.ARCHIVED}' THEN 4
      END ASC,
      a.deadline ASC,
      a.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(page_size), offset) as any[];

  const list = rows.map(r => formatApproval(r, user));

  const statsStmt = user.role === ROLES.REGISTRAR
    ? db.prepare(`SELECT status, COUNT(*) AS count FROM approval_forms WHERE created_by = ? GROUP BY status`)
    : db.prepare(`SELECT status, COUNT(*) AS count FROM approval_forms GROUP BY status`);
  const statsRows = user.role === ROLES.REGISTRAR
    ? statsStmt.all(user.userId) as any[]
    : statsStmt.all() as any[];

  const stats = {
    draft: 0,
    supplement: 0,
    pending_review: 0,
    archived: 0,
    total: Number(total),
  };
  statsRows.forEach(g => {
    if (g.status in stats) (stats as any)[g.status] = Number(g.count);
  });

  return c.json({
    code: 0,
    data: {
      list,
      total: Number(total),
      page: Number(page),
      page_size: Number(page_size),
      stats,
    },
  });
});

app.get('/stats', async (c: AuthContext) => {
  const user = c.user!;
  const where = user.role === ROLES.REGISTRAR ? 'WHERE created_by = ?' : '';
  const params = user.role === ROLES.REGISTRAR ? [user.userId] : [];
  const groupRows = db.prepare(`SELECT status, COUNT(*) AS count FROM approval_forms ${where} GROUP BY status`).all(...params) as any[];

  const stats: any = {
    draft: { count: 0, name: '草稿' },
    supplement: { count: 0, name: '退回补正' },
    pending_review: { count: 0, name: '待复核' },
    archived: { count: 0, name: '已归档' },
    all: { count: 0, name: '全部' },
  };
  let total = 0;
  groupRows.forEach(g => {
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
    SELECT a.*, u.name AS creator_name
    FROM approval_forms a
    LEFT JOIN users u ON a.created_by = u.id
    WHERE a.id = ?
  `).get(id) as any;
  if (!row) return c.json({ code: 404, message: '搭建审批单不存在' }, 404);
  if (user.role === ROLES.REGISTRAR && row.created_by !== user.userId) {
    return c.json({ code: 403, message: '无权访问该审批单' }, 403);
  }

  const buildApp = db.prepare('SELECT * FROM build_applications WHERE approval_id = ?').get(id);
  const drawingReview = db.prepare('SELECT * FROM drawing_reviews WHERE approval_id = ?').get(id);
  const entryRelease = db.prepare('SELECT * FROM entry_releases WHERE approval_id = ?').get(id);
  const auditLogs = db.prepare(`
    SELECT * FROM audit_logs
    WHERE approval_id = ?
    ORDER BY created_at DESC
    LIMIT 100
  `).all(id) as any[];

  const form = formatApproval(row, user);
  return c.json({
    code: 0,
    data: {
      ...form,
      modules_ready: {
        build_application: !!buildApp,
        drawing_review: !!drawingReview,
        entry_release: !!entryRelease,
      },
      build_application: buildApp || null,
      drawing_review: drawingReview || null,
      entry_release: entryRelease || null,
      audit_logs: auditLogs,
    },
  });
});

app.post('/', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const body = await parseSafeJson(c);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return c.json({ code: 400, message: parsed.error.errors[0].message }, 400);

  const dlCheck = validateDeadline(parsed.data.deadline);
  if (!dlCheck.valid) return c.json({ code: 400, message: dlCheck.message }, 400);

  const formNo = generateFormNo();

  const tx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO approval_forms
        (form_no, exhibition_name, booth_no, exhibitor_name, contact_person, contact_phone,
         build_area, build_start_date, build_end_date, deadline, status, created_by,
         current_handler, responsible_person, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)
    `).run(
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
      user.name,
      parsed.data.remark || ''
    );
    const id = Number(info.lastInsertRowid);

    db.prepare(`INSERT INTO build_applications (approval_id) VALUES (?)`).run(id);
    db.prepare(`INSERT INTO drawing_reviews (approval_id) VALUES (?)`).run(id);
    db.prepare(`INSERT INTO entry_releases (approval_id) VALUES (?)`).run(id);

    db.prepare(`
      INSERT INTO audit_logs (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
      VALUES (?, ?, ?, ?, '创建搭建审批单', '搭建审批单', NULL, 'draft', ?, ?)
    `).run(id, user.userId, user.name, user.role, `单号: ${formNo}`, getIpAddress(c));

    return { id, form_no: formNo };
  });

  return c.json({ code: 0, message: '创建成功', data: tx() });
});

app.put('/:id', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const body = await parseSafeJson(c);

  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(existing, user)) return c.json({ code: 403, message: '无权修改该审批单' }, 403);
  if (!isExpectedStatus(existing.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT])) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT]) + '，不允许修改' }, 409);
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return c.json({ code: 400, message: parsed.error.errors[0].message }, 400);
  if (parsed.data.deadline) {
    const dlCheck = validateDeadline(parsed.data.deadline);
    if (!dlCheck.valid) return c.json({ code: 400, message: dlCheck.message }, 400);
  }

  const updates: string[] = [];
  const params: any[] = [];
  Object.entries(parsed.data).forEach(([k, v]) => {
    if (v !== undefined) {
      updates.push(`${k} = ?`);
      params.push(v);
    }
  });
  if (updates.length === 0) return c.json({ code: 0, message: '未提交修改内容' });
  updates.push('updated_at = ?');
  params.push(new Date().toISOString().replace('T', ' ').substring(0, 19));
  params.push(id);

  const tx = db.transaction(() => {
    db.prepare(`UPDATE approval_forms SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    db.prepare(`
      INSERT INTO audit_logs (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
      VALUES (?, ?, ?, ?, '修改审批单', '搭建审批单', ?, ?, ?, ?)
    `).run(id, user.userId, user.name, user.role, existing.status, existing.status, '修改基础信息', getIpAddress(c));
  });
  tx();

  return c.json({ code: 0, message: '修改成功' });
});

app.delete('/:id', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(existing, user)) return c.json({ code: 403, message: '无权删除该审批单' }, 403);
  if (existing.status !== APPROVAL_STATUS.DRAFT) {
    return c.json({ code: 409, message: `仅草稿状态可删除，当前状态「${APPROVAL_STATUS_NAMES[existing.status]}」` }, 409);
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM build_applications WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM drawing_reviews WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM entry_releases WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM audit_logs WHERE approval_id = ?').run(id);
    db.prepare('DELETE FROM approval_forms WHERE id = ?').run(id);
    db.prepare(`
      INSERT INTO audit_logs (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
      VALUES (NULL, ?, ?, ?, '删除审批单', '搭建审批单', ?, NULL, ?, ?)
    `).run(user.userId, user.name, user.role, existing.status, `删除单号: ${existing.form_no}`, getIpAddress(c));
  });
  tx();

  return c.json({ code: 0, message: '删除成功' });
});

app.post('/:id/submit', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(existing, user)) return c.json({ code: 403, message: '无权操作' }, 403);
  if (checkStateConflict(existing.status, APPROVAL_STATUS.DRAFT)) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, APPROVAL_STATUS.DRAFT) + '，仅草稿可提交' }, 409);
  }

  const result = transitionApprovalState({
    approvalId: id,
    user,
    ip: getIpAddress(c),
    expectedStatus: APPROVAL_STATUS.DRAFT,
    newStatus: APPROVAL_STATUS.DRAFT,
    action: '提交审批单',
    remark: '登记员已提交，等待搭建审核办理',
    updates: { current_handler: RESPONSIBLE_NAMES[ROLES.SUPERVISOR], responsible_person: RESPONSIBLE_NAMES[ROLES.SUPERVISOR] },
  });
  if (!result.success) return c.json({ code: result.id === id ? 500 : 400, message: result.message }, 400);

  return c.json({ code: 0, message: '提交成功，请等待搭建审核办理' });
});

app.post('/:id/resubmit', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { remark } = await parseSafeJson(c);
  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(existing, user)) return c.json({ code: 403, message: '无权操作' }, 403);
  if (checkStateConflict(existing.status, APPROVAL_STATUS.SUPPLEMENT)) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, APPROVAL_STATUS.SUPPLEMENT) + '，仅退回补正可重新提交' }, 409);
  }

  const result = transitionApprovalState({
    approvalId: id,
    user,
    ip: getIpAddress(c),
    expectedStatus: APPROVAL_STATUS.SUPPLEMENT,
    newStatus: APPROVAL_STATUS.DRAFT,
    action: '补正后重新提交',
    remark: remark || '已补正，重新提交审核',
    updates: { supplement_reason: null as any, current_handler: '搭建审核主管', responsible_person: '搭建审核主管' },
  });
  if (!result.success) return c.json({ code: 400, message: result.message }, 400);

  return c.json({ code: 0, message: '补正后重新提交成功' });
});

app.post('/:id/supplement', requireRole(ROLES.SUPERVISOR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { reason } = await parseSafeJson(c);
  if (!reason || !reason.trim()) return c.json({ code: 400, message: '退回补正必须填写原因' }, 400);

  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!isExpectedStatus(existing.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT])) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT]) }, 409);
  }

  const handlerName = getCreatorName(existing.created_by);
  const result = transitionApprovalState({
    approvalId: id,
    user,
    ip: getIpAddress(c),
    newStatus: APPROVAL_STATUS.SUPPLEMENT,
    action: '发起退回补正',
    remark: `补正原因: ${reason}`,
    updates: { supplement_reason: reason, current_handler: handlerName, responsible_person: handlerName },
  });
  if (!result.success) return c.json({ code: 400, message: result.message }, 400);

  return c.json({ code: 0, message: '已退回补正，等待登记员处理' });
});

app.post('/:id/process', requireRole(ROLES.SUPERVISOR), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { remark } = await parseSafeJson(c);

  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!isExpectedStatus(existing.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT])) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT]) }, 409);
  }

  const modCheck = checkModulesAllApproved(id);
  if (!modCheck.ok) {
    return c.json({ code: 400, message: `以下模块未审核通过，无法办理提交：${(modCheck.failed || []).join('、')}` }, 400);
  }

  const result = transitionApprovalState({
    approvalId: id,
    user,
    ip: getIpAddress(c),
    newStatus: APPROVAL_STATUS.PENDING_REVIEW,
    action: '办理完成，送复核',
    remark: remark || '三个业务模块均已通过，提交项目负责人复核归档',
    updates: {
      reviewed_at: new Date().toISOString().replace('T', ' ').substring(0, 19),
      current_handler: RESPONSIBLE_NAMES[ROLES.REVIEWER],
      responsible_person: RESPONSIBLE_NAMES[ROLES.REVIEWER],
    },
  });
  if (!result.success) return c.json({ code: 400, message: result.message }, 400);

  return c.json({ code: 0, message: '办理完成，已送项目负责人复核' });
});

app.post('/:id/archive', requireRole(ROLES.REVIEWER), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { remark } = await parseSafeJson(c);

  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (checkStateConflict(existing.status, APPROVAL_STATUS.PENDING_REVIEW)) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, APPROVAL_STATUS.PENDING_REVIEW) + '，仅待复核可归档' }, 409);
  }

  const result = transitionApprovalState({
    approvalId: id,
    user,
    ip: getIpAddress(c),
    expectedStatus: APPROVAL_STATUS.PENDING_REVIEW,
    newStatus: APPROVAL_STATUS.ARCHIVED,
    action: '复核归档',
    remark: remark || '项目负责人已确认归档',
    updates: {
      archived_at: new Date().toISOString().replace('T', ' ').substring(0, 19),
      current_handler: null as any,
      responsible_person: SYSTEM_ACTOR,
    },
  });
  if (!result.success) return c.json({ code: 400, message: result.message }, 400);

  return c.json({ code: 0, message: '已完成归档，流程闭环' });
});

app.post('/:id/return', requireRole(ROLES.REVIEWER), async (c: AuthContext) => {
  const user = c.user!;
  const id = Number(c.req.param('id'));
  const { reason } = await parseSafeJson(c);
  if (!reason || !reason.trim()) return c.json({ code: 400, message: '退回必须填写原因' }, 400);

  const existing = getApprovalById(id);
  if (!existing) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (checkStateConflict(existing.status, APPROVAL_STATUS.PENDING_REVIEW)) {
    return c.json({ code: 409, message: stateConflictMessage(existing.status, APPROVAL_STATUS.PENDING_REVIEW) + '，仅待复核可退回' }, 409);
  }

  const handlerName = getCreatorName(existing.created_by);
  const result = transitionApprovalState({
    approvalId: id,
    user,
    ip: getIpAddress(c),
    expectedStatus: APPROVAL_STATUS.PENDING_REVIEW,
    newStatus: APPROVAL_STATUS.SUPPLEMENT,
    action: '复核退回',
    remark: `退回原因: ${reason}`,
    updates: {
      supplement_reason: `复核退回: ${reason}`,
      current_handler: handlerName,
      responsible_person: handlerName,
    },
  });
  if (!result.success) return c.json({ code: 400, message: result.message }, 400);

  return c.json({ code: 0, message: '已退回登记员补正' });
});

app.post('/batch/action', async (c: AuthContext) => {
  const user = c.user!;
  const { ids, action, reason } = await parseSafeJson(c);
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return c.json({ code: 400, message: '请选择要操作的审批单' }, 400);
  }

  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT * FROM approval_forms WHERE id IN (${placeholders})`).all(...ids) as ApprovalFormRow[];

  const results: BatchResult[] = [];

  for (const row of rows) {
    try {
      if (action === ALLOWED_ACTIONS.SUPPLEMENT && user.role === ROLES.SUPERVISOR) {
        if (!isExpectedStatus(row.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT])) {
          results.push({ id: row.id, success: false, message: stateConflictMessage(row.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT]) });
          continue;
        }
        if (!reason || !reason.trim()) {
          results.push({ id: row.id, success: false, message: '退回补正必须填写原因' });
          continue;
        }
        const handlerName = getCreatorName(row.created_by);
        const r = transitionApprovalState({
          approvalId: row.id, user, ip: getIpAddress(c),
          newStatus: APPROVAL_STATUS.SUPPLEMENT, action: '批量发起补正',
          remark: reason,
          updates: { supplement_reason: reason, current_handler: handlerName, responsible_person: handlerName },
        });
        results.push(r);
      } else if (action === ALLOWED_ACTIONS.PROCESS && user.role === ROLES.SUPERVISOR) {
        if (!isExpectedStatus(row.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT])) {
          results.push({ id: row.id, success: false, message: stateConflictMessage(row.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT]) });
          continue;
        }
        const modCheck = checkModulesAllApproved(row.id);
        if (!modCheck.ok) {
          results.push({ id: row.id, success: false, message: `模块未通过：${(modCheck.failed || []).join('、')}` });
          continue;
        }
        const r = transitionApprovalState({
          approvalId: row.id, user, ip: getIpAddress(c),
          newStatus: APPROVAL_STATUS.PENDING_REVIEW, action: '批量办理送审',
          remark: reason || '',
          updates: {
            reviewed_at: new Date().toISOString().replace('T', ' ').substring(0, 19),
            current_handler: '项目负责人', responsible_person: '项目负责人',
          },
        });
        results.push(r);
      } else if (action === ALLOWED_ACTIONS.ARCHIVE && user.role === ROLES.REVIEWER) {
        if (row.status !== APPROVAL_STATUS.PENDING_REVIEW) {
          results.push({ id: row.id, success: false, message: stateConflictMessage(row.status, APPROVAL_STATUS.PENDING_REVIEW) });
          continue;
        }
        const r = transitionApprovalState({
          approvalId: row.id, user, ip: getIpAddress(c),
          expectedStatus: APPROVAL_STATUS.PENDING_REVIEW,
          newStatus: APPROVAL_STATUS.ARCHIVED, action: '批量归档',
          remark: reason || '',
          updates: {
            archived_at: new Date().toISOString().replace('T', ' ').substring(0, 19),
            current_handler: null as any, responsible_person: 'system',
          },
        });
        results.push(r);
      } else if (action === ALLOWED_ACTIONS.DELETE && user.role === ROLES.REGISTRAR) {
        if (row.status !== APPROVAL_STATUS.DRAFT || row.created_by !== user.userId) {
          results.push({ id: row.id, success: false, message: '无权限或状态不允许' });
          continue;
        }
        try {
          const tx = db.transaction(() => {
            db.prepare('DELETE FROM build_applications WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM drawing_reviews WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM entry_releases WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM audit_logs WHERE approval_id = ?').run(row.id);
            db.prepare('DELETE FROM approval_forms WHERE id = ?').run(row.id);
            db.prepare(`
              INSERT INTO audit_logs (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
              VALUES (NULL, ?, ?, ?, '批量删除', '搭建审批单', ?, NULL, ?, ?)
            `).run(user.userId, user.name, user.role, row.status, `删除单号: ${row.form_no}`, getIpAddress(c));
          });
          tx();
          results.push({ id: row.id, success: true, message: '已删除' });
        } catch (e: any) {
          results.push({ id: row.id, success: false, message: e.message || '删除异常' });
        }
      } else {
        results.push({ id: row.id, success: false, message: '无权限执行该操作' });
      }
    } catch (e: any) {
      results.push({ id: row.id, success: false, message: e.message || '操作异常' });
    }
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = results.length - successCount;

  return c.json({
    code: 0,
    message: `批量操作完成：成功 ${successCount} 条，失败 ${failCount} 条`,
    data: { results, success_count: successCount, fail_count: failCount },
  });
});

export default app;

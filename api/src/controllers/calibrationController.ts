import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';

const calibration = new Hono();

calibration.use('/*', authMiddleware);

calibration.get('/', (c) => {
  const db = getDb();
  const page = Math.max(1, parseInt(c.req.query('page') || '1', 10));
  const pageSize = Math.max(1, Math.min(100, parseInt(c.req.query('pageSize') || '10', 10)));
  const status = c.req.query('status');
  const alertLevel = c.req.query('alertLevel');
  const role = c.req.query('role');
  const search = c.req.query('search');

  const offset = (page - 1) * pageSize;

  let whereClause = 'WHERE 1=1';
  const params: any[] = [];

  if (status) {
    whereClause += ' AND cf.status = ?';
    params.push(status);
  }
  if (alertLevel) {
    whereClause += ' AND cf.alertLevel = ?';
    params.push(alertLevel);
  }
  if (role) {
    whereClause += ' AND u.role = ?';
    params.push(role);
  }
  if (search) {
    whereClause += ' AND (cf.equipmentName LIKE ? OR cf.formNo LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  const countRow = db.prepare(
    `SELECT COUNT(*) as total FROM calibration_forms cf LEFT JOIN users u ON cf.responsiblePersonId = u.id ${whereClause}`
  ).get(...params) as { total: number };

  const rows = db.prepare(
    `SELECT cf.*,
      (SELECT COUNT(*) FROM process_records WHERE formId = cf.id) as processCount,
      (SELECT COUNT(*) FROM audit_notes WHERE formId = cf.id) as auditCount,
      (SELECT COUNT(*) FROM exception_reasons WHERE formId = cf.id) as exceptionCount,
      (SELECT reason FROM exception_reasons WHERE formId = cf.id ORDER BY createdAt DESC LIMIT 1) as latestExceptionReason,
      (SELECT content FROM process_records WHERE formId = cf.id AND action = '责任人变更' ORDER BY createdAt DESC LIMIT 1) as latestReassignContent,
      (SELECT createdAt FROM process_records WHERE formId = cf.id AND action = '责任人变更' ORDER BY createdAt DESC LIMIT 1) as latestReassignAt
    FROM calibration_forms cf LEFT JOIN users u ON cf.responsiblePersonId = u.id ${whereClause} ORDER BY cf.updatedAt DESC LIMIT ? OFFSET ?`
  ).all(...params, pageSize, offset) as any[];

  return c.json({
    list: rows,
    total: countRow.total,
  });
});

calibration.get('/:id', (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const attachments = db.prepare('SELECT * FROM attachments WHERE formId = ? ORDER BY uploadedAt DESC').all(id);
  const processRecords = db.prepare('SELECT * FROM process_records WHERE formId = ? ORDER BY createdAt DESC').all(id);
  const auditNotes = db.prepare('SELECT * FROM audit_notes WHERE formId = ? ORDER BY createdAt DESC').all(id);
  const exceptionReasons = db.prepare('SELECT * FROM exception_reasons WHERE formId = ? ORDER BY createdAt DESC').all(id);
  const usageRecords = db.prepare('SELECT * FROM usage_records WHERE formId = ? ORDER BY createdAt DESC').all(id);

  return c.json({
    ...form,
    attachments,
    processRecords,
    auditNotes,
    exceptionReasons,
    usageRecords,
  });
});

calibration.post('/', async (c) => {
  const db = getDb();
  const body = await c.req.json() as any;
  const user = c.get('user') as AuthUser;

  if (user.role !== 'collector') {
    return c.json({ error: '只有收样员可以创建校准单' }, 403);
  }

  const countRow = db.prepare("SELECT COUNT(*) as count FROM calibration_forms WHERE formNo LIKE 'EQ-2026-%'").get() as { count: number };
  const nextNo = `EQ-2026-${String(countRow.count + 1).padStart(3, '0')}`;

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  const responsiblePersonId = body.responsiblePersonId || dbUser?.id || 1;
  const responsiblePerson = db.prepare('SELECT name FROM users WHERE id = ?').get(responsiblePersonId) as any;
  const responsiblePersonName = body.responsiblePersonName || responsiblePerson?.name || '';

  db.prepare(`
    INSERT INTO calibration_forms (formNo, equipmentName, equipmentModel, calibrationDate, calibrationResult, status, alertLevel, responsiblePersonId, responsiblePersonName, deadline, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    nextNo,
    body.equipmentName || '',
    body.equipmentModel || '',
    body.calibrationDate || '',
    body.calibrationResult || '',
    '待确认',
    body.alertLevel || '正常',
    responsiblePersonId,
    responsiblePersonName,
    body.deadline || '',
    now,
    now,
  );

  const newForm = db.prepare('SELECT * FROM calibration_forms WHERE formNo = ?').get(nextNo) as any;

  db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(newForm.id, '创建校准单', `创建校准单 ${nextNo}`, dbUser?.id || 1, dbUser?.name || '', user.role, '待确认', now);

  db.prepare(
    'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  ).run(newForm.id, `收样员创建校准单 ${nextNo}`, '待确认', dbUser?.name || '', now);

  return c.json(newForm, 201);
});

calibration.put('/:id', async (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  if (user.role !== 'collector') {
    return c.json({ error: '只有收样员可以修改校准单' }, 403);
  }

  if (form.status === '已复查') {
    return c.json({ error: '已复查的校准单不能修改' }, 400);
  }

  if (!SUPPLEMENTABLE_ALERT_LEVELS.includes(form.alertLevel) && form.status !== '待确认') {
    return c.json({ error: `当前预警等级"${form.alertLevel}"不允许修改，仅退回补正/缺材料/逾期状态可补正` }, 400);
  }

  const body = await c.req.json() as any;
  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  const action = body.action || ACTION_TYPES.MODIFY;
  const allowedActions = [ACTION_TYPES.SUPPLEMENT, ACTION_TYPES.RESUBMIT, ACTION_TYPES.MODIFY];
  if (!allowedActions.includes(action)) {
    return c.json({ error: '无效的操作类型' }, 400);
  }

  const fields: string[] = [];
  const params: any[] = [];
  const hasReassign = body.responsiblePersonId !== undefined && body.responsiblePersonId !== form.responsiblePersonId;
  const oldResponsiblePersonName = form.responsiblePersonName;
  const newResponsiblePersonName = body.responsiblePersonName || form.responsiblePersonName;
  const oldAlertLevel = form.alertLevel;
  const newAlertLevel = body.alertLevel || form.alertLevel;

  const allowedFields = ['equipmentName', 'equipmentModel', 'calibrationDate', 'calibrationResult', 'alertLevel', 'responsiblePersonId', 'responsiblePersonName', 'deadline'];
  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      fields.push(`${field} = ?`);
      params.push(body[field]);
    }
  }

  if (fields.length === 0) {
    return c.json({ error: '没有可更新的字段' }, 400);
  }

  fields.push('updatedAt = ?');
  params.push(now);
  params.push(id);

  const contentMap: Record<string, string> = {
    [ACTION_TYPES.SUPPLEMENT]: `收样员补齐材料，预警等级从"${oldAlertLevel}"变更为"${newAlertLevel}"`,
    [ACTION_TYPES.RESUBMIT]: `收样员重新提交，负责人从"${oldResponsiblePersonName}"变更为"${newResponsiblePersonName}"，预警等级从"${oldAlertLevel}"变更为"${newAlertLevel}"`,
    [ACTION_TYPES.MODIFY]: '修改校准单信息',
  };
  const content = contentMap[action] || contentMap[ACTION_TYPES.MODIFY];

  const transaction = db.transaction(() => {
    db.prepare(`UPDATE calibration_forms SET ${fields.join(', ')} WHERE id = ?`).run(...params);

    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, action, content, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

    db.prepare(
      'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(id, `${action}：${content}`, form.status, dbUser?.name || '', now);

    if (hasReassign) {
      db.prepare(
        'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(id, ACTION_TYPES.REASSIGN, `责任人从"${oldResponsiblePersonName}"变更为"${newResponsiblePersonName}"`, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

      db.prepare(
        'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
      ).run(id, `责任人变更：${oldResponsiblePersonName} → ${newResponsiblePersonName}`, form.status, dbUser?.name || '', now);
    }
  });

  transaction();

  const updated = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id);
  return c.json(updated);
});

type CalibrationStatus = '待确认' | '异常' | '已复查';

const ROLE_TRANSITIONS: Record<string, Record<CalibrationStatus, CalibrationStatus[]>> = {
  collector: {
    '待确认': ['异常'],
    '异常': [],
    '已复查': [],
  },
  engineer: {
    '待确认': ['异常', '已复查'],
    '异常': ['已复查'],
    '已复查': [],
  },
  director: {
    '待确认': ['异常', '已复查'],
    '异常': ['待确认', '已复查'],
    '已复查': [],
  },
};

const ACTION_TYPES = {
  CREATE: '创建校准单',
  SUPPLEMENT: '补齐材料',
  RESUBMIT: '重新提交',
  MODIFY: '修改校准单',
  START_PROCESS: '开始办理',
  MARK_EXCEPTION: '标记异常',
  SUBMIT_REVIEW: '提交复核',
  CONFIRM_CLOSE: '确认收口',
  MARK_REVIEWED: '标记已复查',
  REASSIGN: '责任人变更',
  RETURN: '退回补正',
  ADD_USAGE: '添加使用记录',
  ADD_EXCEPTION: '添加异常原因',
  BATCH_EXCEPTION: '批量标记异常',
} as const;

const SUPPLEMENTABLE_ALERT_LEVELS: string[] = ['退回补正', '缺材料', '逾期'];

calibration.put('/:id/status', async (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { status: string; reason?: string };
  const user = c.get('user') as AuthUser;

  const validStatuses: CalibrationStatus[] = ['待确认', '异常', '已复查'];
  if (!validStatuses.includes(body.status as CalibrationStatus)) {
    return c.json({ error: '无效的状态值' }, 400);
  }

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const allowedTransitions = ROLE_TRANSITIONS[user.role]?.[form.status as CalibrationStatus] || [];
  if (!allowedTransitions.includes(body.status as CalibrationStatus)) {
    return c.json({ error: `当前角色(${user.role})不允许将状态从"${form.status}"变更为"${body.status}"` }, 403);
  }

  const now = new Date().toISOString();
  const oldStatus = form.status;
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  const transaction = db.transaction(() => {
    db.prepare('UPDATE calibration_forms SET status = ?, alertLevel = ?, updatedAt = ? WHERE id = ?').run(
      body.status,
      body.status === '已复查' ? '正常' : form.alertLevel,
      now,
      id
    );

    const actionMap: Record<string, string> = {
      '待确认→异常': ACTION_TYPES.MARK_EXCEPTION,
      '待确认→已复查': user.role === 'engineer' ? ACTION_TYPES.SUBMIT_REVIEW : ACTION_TYPES.CONFIRM_CLOSE,
      '异常→已复查': user.role === 'engineer' ? ACTION_TYPES.SUBMIT_REVIEW : ACTION_TYPES.MARK_REVIEWED,
      '异常→待确认': ACTION_TYPES.MARK_REVIEWED,
    };
    const actionKey = `${oldStatus}→${body.status}`;
    const action = actionMap[actionKey] || '状态变更';

    const content = `状态从"${oldStatus}"变更为"${body.status}"${body.reason ? '，原因：' + body.reason : ''}`;
    const finalStatus = body.status as CalibrationStatus;

    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, action, content, dbUser?.id || 1, dbUser?.name || '', user.role, finalStatus, now);

    db.prepare(
      'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(id, content, finalStatus, dbUser?.name || '', now);

    if (body.status === '异常' && body.reason) {
      db.prepare(
        'INSERT INTO exception_reasons (formId, reason, category, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
      ).run(id, body.reason, '状态变更异常', dbUser?.name || '', now);
    }
  });

  transaction();

  const updated = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id);
  return c.json(updated);
});

calibration.put('/:id/return', async (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { returnTo: string; returnTarget: string; reason: string };
  const user = c.get('user') as AuthUser;

  if (user.role !== 'director') {
    return c.json({ error: '只有实验室主任可以退回校准单' }, 403);
  }

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  if (form.status === '已复查') {
    return c.json({ error: '已复查的校准单不能退回' }, 400);
  }

  const returnTo = body.returnTo || body.returnTarget;
  if (!returnTo || !['collector', 'engineer'].includes(returnTo)) {
    return c.json({ error: '无效的退回目标' }, 400);
  }

  if (!body.reason || !body.reason.trim()) {
    return c.json({ error: '请填写退回原因' }, 400);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;
  const oldResponsiblePersonName = form.responsiblePersonName;

  let targetUser: any;
  if (returnTo === 'collector') {
    targetUser = db.prepare("SELECT id, name FROM users WHERE role = 'collector' LIMIT 1").get() as any;
  } else if (returnTo === 'engineer') {
    targetUser = db.prepare("SELECT id, name FROM users WHERE role = 'engineer' LIMIT 1").get() as any;
  }
  const targetLabel = returnTo === 'collector' ? '收样员' : '检测工程师';

  const transaction = db.transaction(() => {
    if (targetUser) {
      db.prepare('UPDATE calibration_forms SET alertLevel = ?, responsiblePersonId = ?, responsiblePersonName = ?, updatedAt = ? WHERE id = ?')
        .run('退回补正', targetUser.id, targetUser.name, now, id);
    } else {
      db.prepare('UPDATE calibration_forms SET alertLevel = ?, updatedAt = ? WHERE id = ?')
        .run('退回补正', now, id);
    }

    const content = `退回至${targetLabel}，原因：${body.reason}`;

    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, ACTION_TYPES.RETURN, content, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

    db.prepare(
      'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(id, content, form.status, dbUser?.name || '', now);

    if (targetUser && targetUser.name !== oldResponsiblePersonName) {
      db.prepare(
        'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(id, ACTION_TYPES.REASSIGN, `责任人从"${oldResponsiblePersonName}"变更为"${targetUser.name}"（退回）`, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

      db.prepare(
        'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
      ).run(id, `责任人变更：${oldResponsiblePersonName} → ${targetUser.name}（退回补正）`, form.status, dbUser?.name || '', now);
    }
  });

  transaction();

  const updated = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id);
  return c.json(updated);
});

calibration.post('/batch-exception', async (c) => {
  const db = getDb();
  const { ids, reason, category } = await c.req.json() as { ids: number[]; reason: string; category: string };
  const user = c.get('user') as AuthUser;

  if (user.role !== 'engineer' && user.role !== 'director') {
    return c.json({ error: '只有检测工程师或实验室主任可以批量标记异常' }, 403);
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    return c.json({ error: '请提供校准单ID列表' }, 400);
  }

  if (!reason || !reason.trim()) {
    return c.json({ error: '请填写异常原因' }, 400);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;
  const results: Array<{ id: number; success: boolean; reason: string }> = [];

  const updateStatus = db.prepare('UPDATE calibration_forms SET status = ?, alertLevel = ?, updatedAt = ? WHERE id = ?');
  const insertProcess = db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insertException = db.prepare(
    'INSERT INTO exception_reasons (formId, reason, category, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  );
  const insertAuditNote = db.prepare(
    'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  );

  const transaction = db.transaction(() => {
    for (const id of ids) {
      try {
        const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
        if (!form) {
          results.push({ id, success: false, reason: '校准单不存在' });
          continue;
        }
        if (form.status === '已复查') {
          results.push({ id, success: false, reason: '已复查的校准单不能标记异常' });
          continue;
        }

        const alertLevel = form.alertLevel === '逾期' ? '逾期' : '缺材料';
        updateStatus.run('异常', alertLevel, now, id);
        insertProcess.run(id, '批量标记异常', reason, dbUser?.id || 1, dbUser?.name || '', user.role, '异常', now);
        insertException.run(id, reason, category || '批量异常', dbUser?.name || '', now);
        insertAuditNote.run(id, `批量标记异常：${reason}`, '异常', dbUser?.name || '', now);

        results.push({ id, success: true, reason: '' });
      } catch (err: any) {
        results.push({ id, success: false, reason: err.message || '操作失败' });
      }
    }
  });

  transaction();

  return c.json({ results });
});

export default calibration;

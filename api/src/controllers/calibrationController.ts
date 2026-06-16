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

  const user = c.get('user') as AuthUser;
  const offset = (page - 1) * pageSize;

  let whereClause = 'WHERE 1=1';
  const params: any[] = [];

  if (status) {
    whereClause += ' AND status = ?';
    params.push(status);
  }
  if (alertLevel) {
    whereClause += ' AND alertLevel = ?';
    params.push(alertLevel);
  }
  if (role === 'collector') {
    whereClause += ' AND responsiblePersonName = ?';
    params.push('张收样');
  } else if (role === 'engineer') {
    whereClause += ' AND responsiblePersonName = ?';
    params.push('李工程师');
  } else if (role === 'director') {
    whereClause += '';
  }

  const countRow = db.prepare(`SELECT COUNT(*) as total FROM calibration_forms ${whereClause}`).get(...params) as { total: number };
  const rows = db.prepare(`SELECT * FROM calibration_forms ${whereClause} ORDER BY updatedAt DESC LIMIT ? OFFSET ?`).all(...params, pageSize, offset) as any[];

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

  const countRow = db.prepare("SELECT COUNT(*) as count FROM calibration_forms WHERE formNo LIKE 'EQ-2026-%'").get() as { count: number };
  const nextNo = `EQ-2026-${String(countRow.count + 1).padStart(3, '0')}`;

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  db.prepare(`
    INSERT INTO calibration_forms (formNo, equipmentName, equipmentModel, calibrationDate, calibrationResult, status, alertLevel, responsiblePersonId, responsiblePersonName, deadline, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    nextNo,
    body.equipmentName || '',
    body.equipmentModel || '',
    body.calibrationDate || '',
    body.calibrationResult || '',
    body.status || '待确认',
    body.alertLevel || '正常',
    body.responsiblePersonId || dbUser?.id || 1,
    body.responsiblePersonName || dbUser?.name || '',
    body.deadline || '',
    now,
    now,
  );

  const newForm = db.prepare('SELECT * FROM calibration_forms WHERE formNo = ?').get(nextNo) as any;

  db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(newForm.id, '创建校准单', `创建校准单 ${nextNo}`, dbUser?.id || 1, dbUser?.name || '', user.role, newForm.status, now);

  return c.json(newForm, 201);
});

calibration.put('/:id', async (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const body = await c.req.json() as any;
  const now = new Date().toISOString();

  const fields: string[] = [];
  const params: any[] = [];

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

  db.prepare(`UPDATE calibration_forms SET ${fields.join(', ')} WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id);
  return c.json(updated);
});

calibration.put('/:id/status', async (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);
  const { status } = await c.req.json() as { status: string };
  const user = c.get('user') as AuthUser;

  const validStatuses = ['待确认', '异常', '已复查'];
  if (!validStatuses.includes(status)) {
    return c.json({ error: '无效的状态值' }, 400);
  }

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const now = new Date().toISOString();
  const oldStatus = form.status;

  db.prepare('UPDATE calibration_forms SET status = ?, updatedAt = ? WHERE id = ?').run(status, now, id);

  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, '状态变更', `状态从"${oldStatus}"变更为"${status}"`, dbUser?.id || 1, dbUser?.name || '', user.role, status, now);

  db.prepare(
    'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  ).run(id, `状态从"${oldStatus}"变更为"${status}"`, status, dbUser?.name || '', now);

  const updated = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id);
  return c.json(updated);
});

calibration.put('/:id/return', async (c) => {
  const db = getDb();
  const id = parseInt(c.req.param('id'), 10);
  const { returnTo, reason } = await c.req.json() as { returnTo: string; reason: string };
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  let targetRole = returnTo;
  let targetUser: any;
  if (returnTo === 'collector') {
    targetUser = db.prepare("SELECT id, name FROM users WHERE role = 'collector' LIMIT 1").get() as any;
  } else if (returnTo === 'engineer') {
    targetUser = db.prepare("SELECT id, name FROM users WHERE role = 'engineer' LIMIT 1").get() as any;
  }

  if (targetUser) {
    db.prepare('UPDATE calibration_forms SET alertLevel = ?, responsiblePersonId = ?, responsiblePersonName = ?, updatedAt = ? WHERE id = ?')
      .run('退回补正', targetUser.id, targetUser.name, now, id);
  }

  db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, '退回补正', `退回至${targetRole}，原因：${reason}`, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

  db.prepare(
    'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  ).run(id, `退回至${targetRole}，原因：${reason}`, form.status, dbUser?.name || '', now);

  const updated = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(id);
  return c.json(updated);
});

calibration.post('/batch-exception', async (c) => {
  const db = getDb();
  const { ids, reason, category } = await c.req.json() as { ids: number[]; reason: string; category: string };
  const user = c.get('user') as AuthUser;

  if (!Array.isArray(ids) || ids.length === 0) {
    return c.json({ error: '请提供校准单ID列表' }, 400);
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

        updateStatus.run('异常', '缺材料', now, id);
        insertProcess.run(id, '批量标记异常', reason, dbUser?.id || 1, dbUser?.name || '', user.role, '异常', now);
        insertException.run(id, reason, category || '其他', dbUser?.name || '', now);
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

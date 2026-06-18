import { Hono } from 'hono';
import { getDb } from '../db/index.js';
import { mkdirSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const FULL_REQ_SQL = `SELECT r.*, u.name as applicant_name, u2.name as current_handler_name, u3.name as safety_reviewer_name FROM requisitions r LEFT JOIN users u ON r.applicant_id = u.id LEFT JOIN users u2 ON r.current_handler_id = u2.id LEFT JOIN users u3 ON r.safety_reviewer_id = u3.id WHERE r.id = ?`;

function forbid(role, reason) {
  return { error: `权限不足：${role}${reason}`, __forbid: true };
}

function checkOperationPermission(user, requisition, operation) {
  const role = user.role;
  switch (operation) {
    case 'create':
      if (role !== '收样员') return forbid(role, '不能创建领用单，仅收样员可创建');
      return null;
    case 'edit':
      if (role !== '收样员') return forbid(role, '不能编辑领用单，仅收样员可编辑');
      if (requisition.applicant_id !== user.id) return forbid(role, '不能编辑他人创建的领用单');
      if (!['待提交', '已退回', '重新提交'].includes(requisition.status)) {
        return forbid(role, `不能在「${requisition.status}」状态下编辑`);
      }
      return null;
    case 'submit':
      if (role !== '收样员') return forbid(role, '不能提交领用单，仅收样员可提交');
      if (requisition.applicant_id !== user.id) return forbid(role, '不能提交他人创建的领用单');
      if (!['待提交', '重新提交'].includes(requisition.status)) {
        return forbid(role, `不能在「${requisition.status}」状态下提交`);
      }
      return null;
    case 'process':
      if (role !== '检测工程师') return forbid(role, '不能处理领用单，仅检测工程师可处理');
      if (requisition.current_handler_id !== user.id) return forbid(role, '不能处理未分配给自己的领用单');
      if (requisition.status !== '处理中') return forbid(role, `不能在「${requisition.status}」状态下处理，仅处理中可以`);
      return null;
    case 'review':
      if (role !== '实验室主任') return forbid(role, '不能复核领用单，仅实验室主任可复核');
      if (requisition.status !== '待复核') return forbid(role, `不能在「${requisition.status}」状态下复核，仅待复核可以`);
      return null;
    case 'return':
      if (requisition.status === '处理中') {
        if (role !== '检测工程师') return forbid(role, '不能在处理中状态退回，仅该单分配的检测工程师可退回');
        if (requisition.current_handler_id !== user.id) return forbid(role, '不能退回未分配给自己的领用单');
      } else if (requisition.status === '待复核') {
        if (role !== '实验室主任') return forbid(role, '不能在待复核状态退回，仅实验室主任可退回');
      } else {
        return forbid(role, `不能在「${requisition.status}」状态下退回`);
      }
      return null;
    case 'resubmit':
      if (role !== '收样员') return forbid(role, '不能重新提交领用单，仅收样员可重新提交');
      if (requisition.applicant_id !== user.id) return forbid(role, '不能重新提交他人创建的领用单');
      if (!['已退回', '待提交', '重新提交'].includes(requisition.status)) {
        return forbid(role, `不能在「${requisition.status}」状态下重新提交`);
      }
      if (requisition.status === '待提交' && !requisition.return_reason) {
        return forbid(role, '该领用单没有退回原因，无需重新提交');
      }
      return null;
    case 'attach':
      if (requisition.status === '已完成') return forbid(role, '不能给已完成的领用单上传附件');
      if (role === '收样员' && requisition.applicant_id !== user.id) {
        return forbid(role, '不能给他人创建的领用单上传附件');
      }
      if (role === '检测工程师' && requisition.current_handler_id !== user.id) {
        return forbid(role, '不能给未分配给自己的领用单上传附件');
      }
      return null;
    default:
      return forbid(role, `未知操作 ${operation}`);
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = new URL('../../data/uploads', import.meta.url).pathname;

const app = new Hono();

function generateOrderNo(db) {
  const year = new Date().getFullYear();
  const last = db.prepare(
    "SELECT order_no FROM requisitions WHERE order_no LIKE ? ORDER BY id DESC LIMIT 1"
  ).get(`RQ-${year}-%`);
  let seq = 1;
  if (last) {
    seq = parseInt(last.order_no.split('-')[2]) + 1;
  }
  return `RQ-${year}-${String(seq).padStart(4, '0')}`;
}

function addAuditTrail(db, requisitionId, action, fromStatus, toStatus, operatorId, operatorName, remark) {
  db.prepare(
    'INSERT INTO audit_trails (requisition_id, action, from_status, to_status, operator_id, operator_name, remark) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(requisitionId, action, fromStatus, toStatus, operatorId, operatorName, remark);
}

app.get('/', (c) => {
  const db = getDb();
  const user = c.get('user');
  const { status, priority, keyword, applicant_id, current_handler_id, page = '1', pageSize = '20' } = c.req.query();
  const p = Number(page);
  const ps = Number(pageSize);
  const conditions = [];
  const params = [];

  let scope_applicant_id = null;
  let scope_current_handler_id = null;
  let scope_note = null;

  if (user.role === '收样员') {
    scope_applicant_id = user.id;
    scope_note = '收样员只能查看自己申请的领用单';
    if (applicant_id && Number(applicant_id) !== user.id) {
      return c.json({ error: `权限不足：${scope_note}，不能指定 applicant_id=${applicant_id}` }, 403);
    }
    if (current_handler_id) {
      return c.json({ error: `权限不足：${scope_note}，不能指定 current_handler_id 参数` }, 403);
    }
  } else if (user.role === '检测工程师') {
    scope_current_handler_id = user.id;
    scope_note = '检测工程师只能查看分配给自己的领用单';
    if (current_handler_id && Number(current_handler_id) !== user.id) {
      return c.json({ error: `权限不足：${scope_note}，不能指定 current_handler_id=${current_handler_id}` }, 403);
    }
    if (applicant_id) {
      return c.json({ error: `权限不足：${scope_note}，不能指定 applicant_id 参数` }, 403);
    }
  } else if (user.role === '实验室主任') {
    scope_note = '实验室主任可以查看全部领用单';
    if (applicant_id && Number(applicant_id) !== user.id) {
      return c.json({ error: `权限不足：${scope_note}，不能筛选其他用户的 applicant_id` }, 403);
    }
    if (current_handler_id && Number(current_handler_id) !== user.id) {
      return c.json({ error: `权限不足：${scope_note}，不能筛选其他用户的 current_handler_id` }, 403);
    }
  }

  if (scope_applicant_id !== null) {
    conditions.push('r.applicant_id = ?');
    params.push(scope_applicant_id);
  }
  if (scope_current_handler_id !== null) {
    conditions.push('r.current_handler_id = ?');
    params.push(scope_current_handler_id);
  }

  if (status) { conditions.push('r.status = ?'); params.push(status); }
  if (priority) { conditions.push('r.priority = ?'); params.push(priority); }
  if (keyword) { conditions.push('(r.order_no LIKE ? OR r.reagent_name LIKE ?)'); params.push(`%${keyword}%`, `%${keyword}%`); }
  if (applicant_id && user.role === '实验室主任' && Number(applicant_id) === user.id) {
    conditions.push('r.applicant_id = ?');
    params.push(Number(applicant_id));
  }
  if (current_handler_id && user.role === '实验室主任' && Number(current_handler_id) === user.id) {
    conditions.push('r.current_handler_id = ?');
    params.push(Number(current_handler_id));
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM requisitions r ${where}`).get(...params).cnt;
  const list = db.prepare(
    `SELECT r.*, u.name as applicant_name, u2.name as current_handler_name FROM requisitions r LEFT JOIN users u ON r.applicant_id = u.id LEFT JOIN users u2 ON r.current_handler_id = u2.id ${where} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
  ).all(...params, ps, (p - 1) * ps);

  return c.json({ list, total, page: p, pageSize: ps, scope: user.role, scope_note });
});

app.get('/:id', (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare(
    'SELECT r.*, u.name as applicant_name, u2.name as current_handler_name, u3.name as safety_reviewer_name FROM requisitions r LEFT JOIN users u ON r.applicant_id = u.id LEFT JOIN users u2 ON r.current_handler_id = u2.id LEFT JOIN users u3 ON r.safety_reviewer_id = u3.id WHERE r.id = ?'
  ).get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);

  if (user.role === '收样员' && requisition.applicant_id !== user.id) {
    return c.json({ error: '权限不足：收样员只能查看自己申请的领用单' }, 403);
  }
  if (user.role === '检测工程师' && requisition.current_handler_id !== user.id) {
    return c.json({ error: '权限不足：检测工程师只能查看分配给自己的领用单' }, 403);
  }

  const attachments = db.prepare('SELECT * FROM attachments WHERE requisition_id = ?').all(id);
  const auditTrails = db.prepare('SELECT * FROM audit_trails WHERE requisition_id = ? ORDER BY created_at DESC').all(id);
  return c.json({ requisition, attachments, auditTrails });
});

app.post('/', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const perm = checkOperationPermission(user, null, 'create');
  if (perm) return c.json(perm, 403);

  const body = await c.req.json();
  const { reagent_name, reagent_spec, quantity, unit, purpose, responsible_person, priority, deadline } = body;

  if (!reagent_name || !reagent_spec || !quantity || !unit) {
    return c.json({ error: '缺少必填字段' }, 400);
  }

  const inv = db.prepare('SELECT * FROM inventory WHERE reagent_name = ? AND reagent_spec = ?').get(reagent_name, reagent_spec);
  if (!inv) return c.json({ error: '试剂不在库存中' }, 400);
  if (inv.stock_quantity < quantity) return c.json({ error: '库存不足' }, 400);

  const orderNo = generateOrderNo(db);
  const info = db.prepare(
    `INSERT INTO requisitions (order_no, reagent_name, reagent_spec, quantity, unit, purpose, applicant_id, responsible_person, priority, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(orderNo, reagent_name, reagent_spec, quantity, unit, purpose || null, user.id, responsible_person || null, priority || '普通', deadline || null);

  addAuditTrail(db, info.lastInsertRowid, '创建', null, '待提交', user.id, user.name, '创建领用单');

  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(info.lastInsertRowid);
  return c.json(requisition, 201);
});

app.put('/:id', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'edit');
  if (perm) return c.json(perm, 403);

  const body = await c.req.json();
  const { reagent_name, reagent_spec, quantity, unit, purpose, responsible_person, priority, deadline } = body;

  if (reagent_name && reagent_spec) {
    const inv = db.prepare('SELECT * FROM inventory WHERE reagent_name = ? AND reagent_spec = ?').get(reagent_name, reagent_spec);
    if (!inv) return c.json({ error: '试剂不在库存中' }, 400);
    if (quantity && inv.stock_quantity < quantity) return c.json({ error: '库存不足' }, 400);
  }

  db.prepare(
    `UPDATE requisitions SET reagent_name = ?, reagent_spec = ?, quantity = ?, unit = ?, purpose = ?, responsible_person = ?, priority = ?, deadline = ?, updated_at = datetime('now','localtime') WHERE id = ?`
  ).run(
    reagent_name || requisition.reagent_name,
    reagent_spec || requisition.reagent_spec,
    quantity || requisition.quantity,
    unit || requisition.unit,
    purpose ?? requisition.purpose,
    responsible_person ?? requisition.responsible_person,
    priority || requisition.priority,
    deadline ?? requisition.deadline,
    id
  );

  addAuditTrail(db, id, '编辑', requisition.status, requisition.status, user.id, user.name, '编辑领用单');
  const updated = db.prepare(FULL_REQ_SQL).get(id);
  return c.json(updated);
});

app.post('/:id/submit', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'submit');
  if (perm) return c.json(perm, 403);

  const body = await c.req.json();
  const current_handler_id = body.current_handler_id ? Number(body.current_handler_id) : null;
  if (!current_handler_id) return c.json({ error: '请指定处理工程师' }, 400);

  const handler = db.prepare('SELECT * FROM users WHERE id = ? AND role = ?').get(current_handler_id, '检测工程师');
  if (!handler) return c.json({ error: '指定的处理人不是检测工程师' }, 400);

  const fromStatus = requisition.status;
  db.prepare(
    "UPDATE requisitions SET status = '处理中', current_handler_id = ?, updated_at = datetime('now','localtime') WHERE id = ?"
  ).run(current_handler_id, id);

  addAuditTrail(db, id, '提交', fromStatus, '处理中', user.id, user.name, `提交领用单，指定处理人：${handler.name}`);
  const updated = db.prepare(FULL_REQ_SQL).get(id);
  return c.json(updated);
});

app.post('/:id/process', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'process');
  if (perm) return c.json(perm, 403);

  const body = await c.req.json();
  if (!body.processing_result) return c.json({ error: '请提供处理结果' }, 400);

  let safety_reviewer_id = requisition.safety_reviewer_id;
  if (body.safety_reviewer_id) {
    const reviewer = db.prepare('SELECT * FROM users WHERE id = ? AND role = ?').get(Number(body.safety_reviewer_id), '实验室主任');
    if (!reviewer) return c.json({ error: '指定的安全复核人不是实验室主任' }, 400);
    safety_reviewer_id = reviewer.id;
  }

  db.prepare(
    "UPDATE requisitions SET status = '待复核', processing_result = ?, safety_reviewer_id = ?, updated_at = datetime('now','localtime') WHERE id = ?"
  ).run(body.processing_result, safety_reviewer_id, id);

  addAuditTrail(db, id, '处理', '处理中', '待复核', user.id, user.name, `处理完成：${body.processing_result}`);
  const updated = db.prepare(FULL_REQ_SQL).get(id);
  return c.json(updated);
});

app.post('/:id/review', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'review');
  if (perm) return c.json(perm, 403);

  const body = await c.req.json();

  if (body.action === 'approve') {
    const inv = db.prepare('SELECT * FROM inventory WHERE reagent_name = ? AND reagent_spec = ?').get(requisition.reagent_name, requisition.reagent_spec);
    if (!inv) return c.json({ error: '试剂不在库存中，无法完成复核' }, 400);
    if (inv.stock_quantity < requisition.quantity) {
      return c.json({ error: `库存不足（当前库存：${inv.stock_quantity}），无法完成复核` }, 400);
    }
    if (!user.id || !user.name) {
      return c.json({ error: '安全复核人信息不完整，无法完成复核' }, 400);
    }

    const updateRequisition = db.transaction(() => {
      db.prepare('UPDATE inventory SET stock_quantity = stock_quantity - ? WHERE id = ?').run(requisition.quantity, inv.id);
      db.prepare(
        `UPDATE requisitions SET status = '已完成', inventory_deducted = 1, inventory_deduct_at = datetime('now','localtime'), safety_review_status = '复核通过', safety_reviewer_id = ?, safety_review_at = datetime('now','localtime'), audit_remark = ?, updated_at = datetime('now','localtime') WHERE id = ?`
      ).run(user.id, body.remark || null, id);
      addAuditTrail(db, id, '复核通过', '待复核', '已完成', user.id, user.name, `复核通过，已扣减库存${requisition.quantity}${requisition.unit}。${body.remark || ''}`);
    });
    updateRequisition();
  } else if (body.action === 'reject') {
    if (!body.return_reason) return c.json({ error: '退回时必须提供退回原因' }, 400);
    db.prepare(
      `UPDATE requisitions SET status = '已退回', return_reason = ?, safety_review_status = '复核不通过', safety_reviewer_id = ?, safety_review_at = datetime('now','localtime'), updated_at = datetime('now','localtime') WHERE id = ?`
    ).run(body.return_reason, user.id, id);
    addAuditTrail(db, id, '复核不通过', '待复核', '已退回', user.id, user.name, `复核不通过：${body.return_reason}`);
  } else {
    return c.json({ error: '无效的复核操作' }, 400);
  }

  const updated = db.prepare(FULL_REQ_SQL).get(id);
  return c.json(updated);
});

app.post('/:id/return', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'return');
  if (perm) return c.json(perm, 403);

  const body = await c.req.json();
  if (!body.return_reason) return c.json({ error: '请提供退回原因' }, 400);

  const fromStatus = requisition.status;
  let toStatus;

  if (requisition.status === '待复核') {
    toStatus = '处理中';
  } else if (requisition.status === '处理中') {
    toStatus = '待提交';
  } else {
    return c.json({ error: '当前状态不允许退回' }, 400);
  }

  let return_handler_id = null;
  if (toStatus === '处理中') {
    return_handler_id = requisition.current_handler_id;
  }

  db.prepare(
    "UPDATE requisitions SET status = ?, return_reason = ?, current_handler_id = ?, updated_at = datetime('now','localtime') WHERE id = ?"
  ).run(toStatus, body.return_reason, return_handler_id, id);

  addAuditTrail(db, id, '退回', fromStatus, toStatus, user.id, user.name, `退回：${body.return_reason}${body.remark ? ' - ' + body.remark : ''}`);
  const updated = db.prepare(FULL_REQ_SQL).get(id);
  return c.json(updated);
});

app.post('/:id/resubmit', (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'resubmit');
  if (perm) return c.json(perm, 403);

  const fromStatus = requisition.status;

  db.prepare(
    "UPDATE requisitions SET status = '重新提交', current_handler_id = ?, return_reason = NULL, updated_at = datetime('now','localtime') WHERE id = ?"
  ).run(user.id, id);

  addAuditTrail(db, id, '重新提交', fromStatus, '重新提交', user.id, user.name, '重新提交领用单');
  const updated = db.prepare(FULL_REQ_SQL).get(id);
  return c.json(updated);
});

app.post('/:id/attach', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const requisition = db.prepare('SELECT * FROM requisitions WHERE id = ?').get(id);
  if (!requisition) return c.json({ error: '领用单不存在' }, 404);
  const perm = checkOperationPermission(user, requisition, 'attach');
  if (perm) return c.json(perm, 403);

  const body = await c.req.parseBody();
  const file = body['file'];
  if (!file) return c.json({ error: '请上传文件' }, 400);

  mkdirSync(UPLOAD_DIR, { recursive: true });
  const filename = `${Date.now()}-${file.name}`;
  const filePath = `${UPLOAD_DIR}/${filename}`;
  const arrayBuffer = await file.arrayBuffer();
  writeFileSync(filePath, Buffer.from(arrayBuffer));

  const info = db.prepare(
    'INSERT INTO attachments (requisition_id, filename, file_path, file_size) VALUES (?, ?, ?, ?)'
  ).run(id, file.name, filePath, file.size);

  const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(info.lastInsertRowid);
  return c.json(attachment, 201);
});

export default app;

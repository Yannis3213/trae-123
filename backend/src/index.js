import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { db, dbReady } from './db.js';
import dayjs from 'dayjs';

await dbReady;

const app = new Hono();

app.use('*', cors({
  origin: ['http://localhost:3010', 'http://127.0.0.1:3010'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-Role', 'X-User-Id'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  exposeHeaders: ['Content-Length'],
  maxAge: 86400,
  credentials: true,
}));

app.get('/api/health', (c) => c.json({ status: 'ok', time: new Date().toISOString() }));

// ==================== 认证 ====================
app.post('/api/auth/login', async (c) => {
  const { username, password } = await c.req.json();
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (!user) return c.json({ success: false, message: '用户名或密码错误' }, 401);
  const { password: _, ...safeUser } = user;
  return c.json({ success: true, data: safeUser, token: `mock_token_${user.id}_${Date.now()}` });
});

app.get('/api/users', (c) => {
  const users = db.prepare('SELECT id, username, name, role, department, created_at FROM users').all();
  return c.json({ success: true, data: users });
});

// ==================== 批次 ====================
app.get('/api/batches', (c) => {
  const batches = db.prepare('SELECT * FROM batches ORDER BY import_time DESC').all();
  return c.json({ success: true, data: batches });
});

app.post('/api/batches', async (c) => {
  const { source, import_user, remark } = await c.req.json();
  const batch_no = 'BATCH' + dayjs().format('YYYYMMDDHHmmss');
  const info = db.prepare('INSERT INTO batches (batch_no, source, import_user, remark) VALUES (?, ?, ?, ?)').run(batch_no, source, import_user, remark || '');
  return c.json({ success: true, data: { id: info.lastInsertRowid, batch_no } });
});

// ==================== 签约服务单列表 ====================
const STATUS_LABEL = {
  pending_submit: '待提交',
  returned: '已退回',
  resubmitted: '重新提交',
  doctor_processing: '医生处理中',
  doctor_approved: '医生已审核',
  director_reviewing: '主任复核中',
  director_approved: '主任已通过',
  rejected: '已驳回',
  completed: '已完成',
  overdue: '已逾期',
};

const QUEUE_MAP = {
  nurse: ['pending_submit', 'returned'],
  doctor: ['resubmitted', 'doctor_processing'],
  director: ['doctor_approved', 'director_reviewing'],
};

app.get('/api/orders', (c) => {
  const {
    role = 'nurse',
    status = '',
    keyword = '',
    batch_id = '',
    doctor_id = '',
    page = 1,
    page_size = 20,
    filter_type = '',
  } = c.req.query();

  const conditions = [];
  const params = [];

  if (filter_type) {
    if (filter_type === 'pending_submit') { conditions.push('status = ?'); params.push('pending_submit'); }
    else if (filter_type === 'returned') { conditions.push('status = ?'); params.push('returned'); }
    else if (filter_type === 'resubmitted') { conditions.push('status = ?'); params.push('resubmitted'); }
  } else if (QUEUE_MAP[role]) {
    conditions.push(`status IN (${QUEUE_MAP[role].map(() => '?').join(',')})`);
    params.push(...QUEUE_MAP[role]);
  }

  if (status && !filter_type) { conditions.push('status = ?'); params.push(status); }
  if (keyword) {
    conditions.push('(resident_name LIKE ? OR id_card LIKE ? OR order_no LIKE ? OR phone LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }
  if (batch_id) { conditions.push('batch_id = ?'); params.push(batch_id); }
  if (doctor_id) { conditions.push('doctor_id = ?'); params.push(doctor_id); }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM sign_orders ${where}`).get(...params).cnt;
  const offset = (Number(page) - 1) * Number(page_size);

  const rows = db.prepare(`
    SELECT o.*, b.batch_no, b.source as batch_source
    FROM sign_orders o LEFT JOIN batches b ON o.batch_id = b.id
    ${where}
    ORDER BY o.create_time DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(page_size), offset);

  const data = rows.map(r => ({
    ...r,
    status_label: STATUS_LABEL[r.status] || r.status,
    evidence_summary: getEvidenceSummary(r.id),
    exception_summary: getExceptionSummary(r.id),
  }));

  return c.json({
    success: true,
    data: { list: data, total, page: Number(page), page_size: Number(page_size) },
  });
});

function getEvidenceSummary(orderId) {
  const evs = db.prepare('SELECT evidence_type, status FROM evidences WHERE order_id = ?').all(orderId);
  const map = { sign: { type: 'sign', label: '家庭医生签约' }, service_plan: { type: 'service_plan', label: '服务计划' }, fulfillment: { type: 'fulfillment', label: '履约确认' } };
  evs.forEach(e => { if (map[e.evidence_type]) map[e.evidence_type].status = e.status; });
  const STATUS_MAP = { missing: '缺失', uploaded: '已上传', verified: '已核验', rejected: '被驳回', conflict: '冲突' };
  return Object.values(map).map(m => ({ ...m, status_label: m.status ? (STATUS_MAP[m.status] || m.status) : '缺失' }));
}

function getExceptionSummary(orderId) {
  const exs = db.prepare('SELECT exception_type, severity, status FROM exceptions WHERE order_id = ?').all(orderId);
  const count = { open: 0, processing: 0, resolved: 0, closed: 0 };
  exs.forEach(e => { if (count[e.status] !== undefined) count[e.status]++; });
  return { total: exs.length, ...count, list: exs };
}

// 统计
app.get('/api/orders/stats', (c) => {
  const { role = 'nurse' } = c.req.query();
  const statuses = QUEUE_MAP[role] || [];
  const stats = {
    pending_submit: 0, returned: 0, resubmitted: 0,
    total_in_queue: 0, abnormal: 0, overdue: 0,
    completed: 0,
  };

  const all = db.prepare('SELECT status, is_overdue, has_evidence_conflict FROM sign_orders').all();
  all.forEach(r => {
    if (stats[r.status] !== undefined) stats[r.status]++;
    if (statuses.includes(r.status)) stats.total_in_queue++;
    if (r.is_overdue) stats.overdue++;
    if (r.has_evidence_conflict) stats.abnormal++;
    if (r.status === 'completed' || r.status === 'director_approved') stats.completed++;
  });

  return c.json({ success: true, data: stats });
});

// ==================== 详情 ====================
app.get('/api/orders/:id', (c) => {
  const id = c.req.param('id');
  const order = db.prepare(`
    SELECT o.*, b.batch_no, b.source as batch_source, b.import_time as batch_import_time
    FROM sign_orders o LEFT JOIN batches b ON o.batch_id = b.id
    WHERE o.id = ?
  `).get(id);
  if (!order) return c.json({ success: false, message: '未找到签约服务单' }, 404);

  order.status_label = STATUS_LABEL[order.status] || order.status;
  order.evidences = db.prepare('SELECT * FROM evidences WHERE order_id = ? ORDER BY id').all(id).map(e => ({
    ...e,
    status_label: ({ missing: '缺失', uploaded: '已上传', verified: '已核验', rejected: '被驳回', conflict: '冲突' })[e.status],
  }));
  order.operations = db.prepare('SELECT * FROM operation_logs WHERE order_id = ? ORDER BY create_time DESC').all(id);
  order.ledger = db.prepare('SELECT * FROM offline_ledgers WHERE order_id = ? ORDER BY id DESC').all(id);
  order.exceptions = db.prepare('SELECT * FROM exceptions WHERE order_id = ? ORDER BY create_time DESC').all(id);

  const E_TYPE = { missing_evidence: '缺证据', overdue: '逾期', return_correction: '退回补正', status_conflict: '状态冲突', duplicate: '重复回填', data_inconsistency: '数据不一致' };
  const SEV = { low: '低', medium: '中', high: '高' };
  order.exceptions.forEach(e => { e.type_label = E_TYPE[e.exception_type]; e.severity_label = SEV[e.severity]; });

  return c.json({ success: true, data: order });
});

// ==================== 创建签约服务单 ====================
app.post('/api/orders', async (c) => {
  const body = await c.req.json();
  const order_no = 'QD' + dayjs().format('YYYYMMDDHHmmss');
  const required = ['resident_name', 'id_card', 'sign_type', 'sign_package'];
  for (const r of required) if (!body[r]) return c.json({ success: false, message: `缺少必填字段: ${r}` }, 400);

  const tx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO sign_orders (
        order_no, batch_id, resident_name, id_card, phone, address, age, gender,
        doctor_id, doctor_name, sign_type, sign_package, start_date, end_date,
        status, queue_status, current_handler_role, current_handler_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order_no,
      body.batch_id || null,
      body.resident_name, body.id_card, body.phone || '', body.address || '',
      body.age || null, body.gender || null,
      body.doctor_id || null, body.doctor_name || '',
      body.sign_type, body.sign_package, body.start_date || null, body.end_date || null,
      'pending_submit', 'nurse', 'nurse', body.operator_id || 1
    );
    const orderId = info.lastInsertRowid;

    ['sign', 'service_plan', 'fulfillment'].forEach(et => {
      const inp = body.evidences?.find(e => e.evidence_type === et);
      db.prepare(`INSERT INTO evidences (order_id, evidence_type, status, file_name, uploaded_by, uploaded_time, remark) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        orderId, et, inp?.status || 'missing', inp?.file_name || null,
        body.operator_id || 1, dayjs().format('YYYY-MM-DD HH:mm:ss'), inp?.remark || ''
      );
    });

    db.prepare(`INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      orderId, 'create', body.operator_role || 'nurse', body.operator_id || 1, body.operator_name || '系统', '录入签约服务单', null, 'pending_submit', dayjs().format('YYYY-MM-DD HH:mm:ss')
    );

    const batch = body.batch_id ? db.prepare('SELECT * FROM batches WHERE id = ?').get(body.batch_id) : null;
    db.prepare(`INSERT INTO offline_ledgers (order_id, batch_id, batch_no, source, original_content, is_duplicate, duplicate_order_no, is_intercepted, intercept_reason, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      orderId, body.batch_id || null, batch?.batch_no || '', body.batch_source || '线下手工录入',
      `${body.resident_name}|${body.id_card}|${body.sign_type}|${body.sign_package}`,
      0, null, 0, null, body.operator_username || 'system'
    );

    if (body.start_date && body.end_date && dayjs(body.start_date).isAfter(body.end_date)) {
      db.prepare(`INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role) VALUES (?, ?, ?, ?, ?, ?)`).run(
        orderId, 'status_conflict', 'high', `起始日期(${body.start_date})晚于结束日期(${body.end_date})`, 'open', 'nurse'
      );
    }
    return orderId;
  });
  const orderId = tx();
  return c.json({ success: true, data: { id: orderId, order_no } });
});

// ==================== 提交（导诊护士） ====================
app.post('/api/orders/:id/submit', async (c) => {
  const id = c.req.param('id');
  const { operator_id = 1, operator_name = '导诊护士' } = await c.req.json();
  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
  if (!order) return c.json({ success: false, message: '未找到' }, 404);
  if (!['pending_submit', 'returned', 'resubmitted'].includes(order.status)) return c.json({ success: false, message: '当前状态不可提交' }, 400);

  const missing = db.prepare('SELECT evidence_type FROM evidences WHERE order_id = ? AND status = ?').all(id, 'missing');
  const newStatus = order.status === 'returned' ? 'resubmitted' : 'doctor_processing';
  const newQueue = order.status === 'returned' ? 'doctor' : 'doctor';

  const tx = db.transaction(() => {
    db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, submit_time = ?, update_time = ? WHERE id = ?').run(
      newStatus, newQueue, 'doctor', order.submit_time || dayjs().format('YYYY-MM-DD HH:mm:ss'), dayjs().format('YYYY-MM-DD HH:mm:ss'), id
    );
    const opType = order.status === 'returned' ? 'resubmit' : 'submit';
    const content = order.status === 'returned' ? '补正后重新提交' : '导诊护士提交至全科医生';
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, opType, 'nurse', operator_id, operator_name, content, order.status, newStatus, dayjs().format('YYYY-MM-DD HH:mm:ss')
    );
    if (missing.length > 0) {
      const names = missing.map(m => ({ sign: '签约表', service_plan: '服务计划', fulfillment: '履约确认' })[m.evidence_type]).join('、');
      db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        id, 'missing_evidence', 'medium', `提交时缺少证据：${names}`, 'open', 'nurse', operator_id
      );
    }
  });
  tx();
  return c.json({ success: true, message: '提交成功', data: { new_status: newStatus } });
});

// ==================== 退回（全科医生或主任） ====================
app.post('/api/orders/:id/return', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
  if (!order) return c.json({ success: false, message: '未找到' }, 404);

  const validFrom = { doctor: ['doctor_processing', 'resubmitted', 'doctor_approved'], director: ['doctor_approved', 'director_reviewing'] };
  const from = validFrom[body.role] || [];
  if (!from.includes(order.status)) return c.json({ success: false, message: '当前状态不可退回' }, 400);

  const tx = db.transaction(() => {
    db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, update_time = ? WHERE id = ?').run(
      'returned', 'nurse', 'nurse', dayjs().format('YYYY-MM-DD HH:mm:ss'), id
    );
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, reject_reason, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, body.role === 'director' ? 'director_reject' : 'doctor_reject', body.role, body.operator_id, body.operator_name,
      body.role === 'director' ? '医务科主任退回' : '全科医生退回',
      body.reject_reason || '', order.status, 'returned', dayjs().format('YYYY-MM-DD HH:mm:ss')
    );
    db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      id, 'return_correction', body.role === 'director' ? 'high' : 'medium', body.reject_reason || '退回补正', 'processing', 'nurse', 1
    );
    if (body.evidence_rejects) {
      for (const er of body.evidence_rejects) {
        db.prepare('UPDATE evidences SET status = ?, verified_by = ?, verified_time = ?, verified_result = ?, remark = ?, update_time = ? WHERE id = ?').run(
          'rejected', body.operator_id, dayjs().format('YYYY-MM-DD HH:mm:ss'), 'reject', er.reason || '', dayjs().format('YYYY-MM-DD HH:mm:ss'), er.evidence_id
        );
      }
    }
  });
  tx();
  return c.json({ success: true, message: '退回成功', data: { new_status: 'returned' } });
});

// ==================== 补正（导诊护士，不改变状态） ====================
app.post('/api/orders/:id/correct', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
  if (!order) return c.json({ success: false, message: '未找到' }, 404);

  const tx = db.transaction(() => {
    if (body.correction_fields) {
      const sets = Object.keys(body.correction_fields).filter(k => k !== 'id').map(k => `${k} = ?`).join(', ');
      if (sets) {
        const vals = Object.values(body.correction_fields);
        vals.push(id);
        db.prepare(`UPDATE sign_orders SET ${sets}, update_time = ? WHERE id = ?`).run(...vals.slice(0, -1), dayjs().format('YYYY-MM-DD HH:mm:ss'), id);
      }
    }
    if (body.evidence_updates) {
      for (const eu of body.evidence_updates) {
        if (eu.id) {
          db.prepare('UPDATE evidences SET status = ?, file_name = ?, uploaded_by = ?, uploaded_time = ?, remark = ?, update_time = ? WHERE id = ?').run(
            eu.status || 'uploaded', eu.file_name || null, body.operator_id || 1, dayjs().format('YYYY-MM-DD HH:mm:ss'), eu.remark || '', dayjs().format('YYYY-MM-DD HH:mm:ss'), eu.id
          );
        }
      }
    }
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, correction_content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, 'correct', 'nurse', body.operator_id || 1, body.operator_name || '导诊护士', '导诊护士补正',
      body.correction_content || JSON.stringify(body.correction_fields || {}),
      order.status, order.status, dayjs().format('YYYY-MM-DD HH:mm:ss')
    );
    const exc = db.prepare('SELECT * FROM exceptions WHERE order_id = ? AND exception_type = ? AND status != ?').get(id, 'return_correction', 'resolved');
    if (exc) {
      db.prepare('UPDATE exceptions SET status = ?, resolution = ? WHERE id = ?').run('processing', body.correction_content || '已补正', exc.id);
    }
  });
  tx();
  return c.json({ success: true, message: '补正成功' });
});

// ==================== 全科医生处理 ====================
app.post('/api/orders/:id/doctor-process', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
  if (!order) return c.json({ success: false, message: '未找到' }, 404);
  if (!['doctor_processing', 'resubmitted'].includes(order.status)) return c.json({ success: false, message: '当前状态不可处理' }, 400);

  const tx = db.transaction(() => {
    db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, doctor_process_time = ?, update_time = ? WHERE id = ?').run(
      'doctor_approved', 'director', 'director', dayjs().format('YYYY-MM-DD HH:mm:ss'), dayjs().format('YYYY-MM-DD HH:mm:ss'), id
    );
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, 'doctor_approve', 'doctor', body.operator_id, body.operator_name, '全科医生审核通过，提交医务科主任复核',
      order.status, 'doctor_approved', dayjs().format('YYYY-MM-DD HH:mm:ss')
    );
    if (body.evidence_checks) {
      for (const ec of body.evidence_checks) {
        if (ec.id) {
          db.prepare('UPDATE evidences SET status = ?, verified_by = ?, verified_time = ?, verified_result = ?, remark = ?, update_time = ? WHERE id = ?').run(
            ec.status || 'verified', body.operator_id, dayjs().format('YYYY-MM-DD HH:mm:ss'), ec.status === 'conflict' ? 'pending' : 'pass',
            ec.remark || '', dayjs().format('YYYY-MM-DD HH:mm:ss'), ec.id
          );
          if (ec.status === 'conflict') {
            db.prepare('UPDATE sign_orders SET has_evidence_conflict = 1, conflict_detail = ? WHERE id = ?').run(ec.remark || '证据存在冲突', id);
            db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
              id, 'status_conflict', 'high', ec.remark || '证据冲突待确认', 'open', 'director', 5
            );
          }
        }
      }
    }
    if (body.fulfillment_evidence) {
      db.prepare('INSERT INTO evidences (order_id, evidence_type, status, file_name, uploaded_by, uploaded_time, verified_by, verified_time, verified_result, remark, update_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'fulfillment', 'verified', body.fulfillment_evidence.file_name || null,
        body.operator_id, dayjs().format('YYYY-MM-DD HH:mm:ss'),
        body.operator_id, dayjs().format('YYYY-MM-DD HH:mm:ss'), 'pass',
        body.fulfillment_evidence.remark || '医生上传履约确认', dayjs().format('YYYY-MM-DD HH:mm:ss')
      );
    }
    // 处理异常为已处理（退回补正）
    db.prepare("UPDATE exceptions SET status = 'processing' WHERE order_id = ? AND exception_type IN ('missing_evidence','return_correction') AND status = 'open'").run(id);
  });
  tx();
  return c.json({ success: true, message: '全科医生处理完成', data: { new_status: 'doctor_approved' } });
});

// ==================== 医务科主任复核 ====================
app.post('/api/orders/:id/director-review', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
  if (!order) return c.json({ success: false, message: '未找到' }, 404);
  if (!['doctor_approved', 'director_reviewing'].includes(order.status)) return c.json({ success: false, message: '当前状态不可复核' }, 400);

  const tx = db.transaction(() => {
    if (body.action === 'approve') {
      db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = NULL, director_review_time = ?, complete_time = ?, update_time = ? WHERE id = ?').run(
        'director_approved', 'done', dayjs().format('YYYY-MM-DD HH:mm:ss'), dayjs().format('YYYY-MM-DD HH:mm:ss'), dayjs().format('YYYY-MM-DD HH:mm:ss'), id
      );
      db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'director_approve', 'director', body.operator_id, body.operator_name, '医务科主任复核通过', order.status, 'director_approved', dayjs().format('YYYY-MM-DD HH:mm:ss')
      );
      db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'complete', 'system', null, '系统', '流程完成自动标记', 'director_approved', 'completed', dayjs().format('YYYY-MM-DD HH:mm:ss')
      );
      db.prepare("UPDATE sign_orders SET status = 'completed' WHERE id = ?").run(id);
      db.prepare("UPDATE exceptions SET status = 'resolved', resolve_time = ? WHERE order_id = ? AND status != 'resolved'").run(dayjs().format('YYYY-MM-DD HH:mm:ss'), id);
      if (body.review_remark) {
        db.prepare('UPDATE offline_ledgers SET diff_content = COALESCE(diff_content, "") || ? WHERE order_id = ?').run(`; 主任复核：${body.review_remark}`, id);
      }
      return c.json({ success: true, message: '复核通过', data: { new_status: 'completed' } });
    } else {
      db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, update_time = ? WHERE id = ?').run(
        'returned', 'nurse', 'nurse', dayjs().format('YYYY-MM-DD HH:mm:ss'), id
      );
      db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, reject_reason, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'director_reject', 'director', body.operator_id, body.operator_name, '医务科主任退回', body.reject_reason || '', order.status, 'returned', dayjs().format('YYYY-MM-DD HH:mm:ss')
      );
      db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role) VALUES (?, ?, ?, ?, ?, ?)').run(
        id, 'return_correction', 'high', body.reject_reason || '主任退回需补正', 'processing', 'nurse'
      );
      return c.json({ success: true, message: '已退回', data: { new_status: 'returned' } });
    }
  });
  return tx();
});

// ==================== 批量操作 ====================
app.post('/api/orders/batch', async (c) => {
  const { ids, action, payload = {} } = await c.req.json();
  if (!ids?.length) return c.json({ success: false, message: '请选择签约服务单' }, 400);

  let success = 0, fail = 0, errors = [];
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const tx = db.transaction(() => {
    for (const id of ids) {
      try {
        const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
        if (!order) { fail++; errors.push({ id, msg: '未找到' }); continue; }
        if (action === 'submit') {
          if (['pending_submit', 'returned'].includes(order.status)) {
            const ns = order.status === 'returned' ? 'resubmitted' : 'doctor_processing';
            db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, submit_time = COALESCE(submit_time, ?), update_time = ? WHERE id = ?').run(ns, 'doctor', 'doctor', now, now, id);
            db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, order.status === 'returned' ? 'resubmit' : 'submit', 'nurse', payload.operator_id || 1, payload.operator_name || '批量提交', '批量提交', order.status, ns, now);
            success++;
          } else { fail++; errors.push({ id, msg: `状态${order.status}不可提交` }); }
        } else if (action === 'export') {
          success++;
        } else if (action === 'mark_overdue') {
          if (!order.is_overdue) {
            db.prepare('UPDATE sign_orders SET is_overdue = 1, overdue_time = ?, status = ?, queue_status = ?, update_time = ? WHERE id = ?').run(now, 'overdue', 'abnormal', now, id);
            db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, abnormal_reason, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, 'abnormal', 'system', null, '系统', '逾期标记（批量）', '批量标记逾期', order.status, 'overdue', now);
            db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status) VALUES (?, ?, ?, ?, ?)').run(id, 'overdue', 'high', '批量标记逾期', 'open');
            success++;
          } else { fail++; errors.push({ id, msg: '已标记逾期' }); }
        } else if (action === 'resolve_conflict') {
          if (order.has_evidence_conflict) {
            db.prepare('UPDATE sign_orders SET has_evidence_conflict = 0, conflict_detail = NULL, update_time = ? WHERE id = ?').run(now, id);
            db.prepare("UPDATE exceptions SET status = 'resolved', resolve_time = ?, resolution = ? WHERE order_id = ? AND exception_type = 'status_conflict'").run(now, payload.resolution || '人工复核后解除冲突', id);
            success++;
          } else { fail++; errors.push({ id, msg: '无冲突需要解除' }); }
        } else {
          fail++; errors.push({ id, msg: `未知操作: ${action}` });
        }
      } catch (e) { fail++; errors.push({ id, msg: e.message }); }
    }
  });
  tx();
  return c.json({ success: true, message: `批量操作完成：成功${success}条，失败${fail}条`, data: { success, fail, errors } });
});

// ==================== 证据更新 ====================
app.post('/api/evidences/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const ev = db.prepare('SELECT * FROM evidences WHERE id = ?').get(id);
  if (!ev) return c.json({ success: false, message: '未找到证据' }, 404);
  db.prepare('UPDATE evidences SET status = ?, file_name = ?, file_path = ?, remark = ?, update_time = ? WHERE id = ?').run(
    body.status || ev.status, body.file_name || ev.file_name, body.file_path || ev.file_path,
    body.remark || ev.remark, dayjs().format('YYYY-MM-DD HH:mm:ss'), id
  );
  if (body.log_order_id) {
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, create_time) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      body.log_order_id, 'evidence_upload', body.operator_role || 'nurse', body.operator_id, body.operator_name || '导诊护士',
      `上传/更新证据：${({ sign: '签约', service_plan: '服务计划', fulfillment: '履约确认' })[ev.evidence_type]} - ${body.status || ev.status}`,
      dayjs().format('YYYY-MM-DD HH:mm:ss')
    );
  }
  return c.json({ success: true, message: '证据更新成功' });
});

// ==================== 异常解决 ====================
app.post('/api/exceptions/:id/resolve', async (c) => {
  const id = c.req.param('id');
  const { resolution, operator_id, operator_name } = await c.req.json();
  const exc = db.prepare('SELECT * FROM exceptions WHERE id = ?').get(id);
  if (!exc) return c.json({ success: false, message: '未找到异常' }, 404);
  db.prepare('UPDATE exceptions SET status = ?, resolution = ?, resolve_time = ?, handler_id = ? WHERE id = ?').run(
    'resolved', resolution || '已处理', dayjs().format('YYYY-MM-DD HH:mm:ss'), operator_id || exc.handler_id, id
  );
  db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, abnormal_reason, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    exc.order_id, 'abnormal', exc.handler_role, operator_id, operator_name || '异常处理人',
    `异常处理完成：${exc.exception_type}`, resolution || '已处理', dayjs().format('YYYY-MM-DD HH:mm:ss')
  );
  return c.json({ success: true, message: '异常已解决' });
});

const port = 8010;
console.log(`\n🚀 社区卫生服务中心-批量导入后校验签约服务单系统 后端启动`);
console.log(`   监听端口: ${port}`);
console.log(`   健康检查: http://localhost:${port}/api/health`);
serve({ fetch: app.fetch, port });

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { setCookie, getCookie, deleteCookie } from 'hono/cookie';
import { db, dbReady } from './db.js';
import dayjs from 'dayjs';
import crypto from 'crypto';

await dbReady;

// ==================== 会话管理 ====================
const sessions = new Map(); // sid -> {user, expireAt}
const SID_COOKIE = 'chc_sid';
const SESSION_TTL = 1000 * 60 * 60 * 8; // 8小时

function createSession(user) {
  const sid = crypto.randomUUID();
  const expireAt = Date.now() + SESSION_TTL;
  sessions.set(sid, { user, expireAt });
  return sid;
}

function getSession(sid) {
  if (!sid) return null;
  const s = sessions.get(sid);
  if (!s) return null;
  if (s.expireAt < Date.now()) {
    sessions.delete(sid);
    return null;
  }
  s.expireAt = Date.now() + SESSION_TTL;
  return s;
}

function cleanExpiredSessions() {
  const now = Date.now();
  for (const [sid, s] of sessions) {
    if (s.expireAt < now) sessions.delete(sid);
  }
}
setInterval(cleanExpiredSessions, 60 * 1000).unref();

// 类型扩展
const app = new Hono();

// ==================== CORS ====================
app.use('*', cors({
  origin: ['http://localhost:3010', 'http://127.0.0.1:3010'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-Role', 'X-User-Id'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  exposeHeaders: ['Content-Length'],
  maxAge: 86400,
  credentials: true,
}));

// ==================== 鉴权中间件 ====================
function auth(requiredRoles) {
  return async (c, next) => {
    const sid = getCookie(c, SID_COOKIE);
    const session = getSession(sid);
    if (!session) {
      return c.json({ success: false, message: '未登录或登录已过期', code: 40101 }, 401);
    }
    const { user } = session;
    if (requiredRoles && !requiredRoles.includes(user.role)) {
      return c.json({ success: false, message: `无权限，需角色：${requiredRoles.join('/')}`, code: 40301 }, 403);
    }
    c.set('user', user);
    c.set('sid', sid);
    await next();
  };
}

// 可选登录态（不强制，有就读）
function optionalAuth() {
  return async (c, next) => {
    const sid = getCookie(c, SID_COOKIE);
    const session = getSession(sid);
    if (session) {
      c.set('user', session.user);
      c.set('sid', sid);
    }
    await next();
  };
}

// 记录越权访问日志（增强版：补全越权类型、被拒绝资源、处理环节）
function logUnauthorizedAccess(user, order, operation, reason, extra = {}) {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  // 自动判断越权类型
  let unauthorizedType = extra.unauthorized_type;
  if (!unauthorizedType) {
    if (user.role === 'doctor' && order && order.doctor_id !== user.id) {
      unauthorizedType = 'doctor_mismatch';
    } else if (user.role === 'nurse') {
      unauthorizedType = 'queue_mismatch';
    } else {
      unauthorizedType = 'role_mismatch';
    }
  }

  // 自动推断目标角色和处理人
  let targetRole = extra.target_role;
  let targetHandler = extra.target_handler;
  if (order && !targetRole) {
    const stageRoleMap = {
      pending_submit: 'nurse', returned: 'nurse', resubmitted: 'doctor',
      doctor_processing: 'doctor', doctor_approved: 'director',
      director_reviewing: 'director', director_approved: null,
      completed: null, overdue: 'doctor', rejected: 'nurse'
    };
    targetRole = stageRoleMap[order.status] || null;
    targetHandler = targetRole === 'doctor' ? order.doctor_name : null;
  }
  if (extra.target_handler) targetHandler = extra.target_handler;

  db.prepare(`
    INSERT INTO operation_logs (
      order_id, operation_type, operator_role, operator_id, operator_name,
      content, abnormal_reason, create_time,
      unauthorized_type, denied_resource, process_stage, target_role, target_handler
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    order ? order.id : (extra.order_id || 0),
    'unauthorized_access',
    user.role,
    user.id,
    user.name,
    `越权访问被拒绝：${operation}`,
    reason || '无数据访问权限',
    now,
    unauthorizedType,
    extra.denied_resource || operation,
    extra.process_stage || operation,
    targetRole,
    targetHandler
  );
}

// 统一订单权限校验包装器：在所有需要订单数据权限的接口中使用
// 返回 { allowed, order, permissionCtx }，或直接写 403 响应
function enforceOrderPermission(c, orderId, operation, extra = {}) {
  const user = c.get('user');
  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(orderId);
  const check = checkOrderDataPermission(user, order);
  if (!check.allowed) {
    logUnauthorizedAccess(user, order, operation, `无数据访问权限：${check.reason}`, extra);
    return { allowed: false, httpError: { success: false, message: `无数据访问权限：${check.reason}`, code: 40302 }, status: 403 };
  }
  return { allowed: true, order, user };
}

// 检查订单数据权限：当前用户是否有权限访问该订单
function checkOrderDataPermission(user, order) {
  if (!order) return { allowed: false, reason: '订单不存在' };

  // director 可以访问所有订单
  if (user.role === 'director') {
    return { allowed: true };
  }

  // 护士：仅可访问待提交、已退回状态（严格收敛到护士自有队列）
  if (user.role === 'nurse') {
    const nurseStatuses = ['pending_submit', 'returned'];
    if (nurseStatuses.includes(order.status)) {
      return { allowed: true };
    }
    return { allowed: false, reason: '该订单不在您的处理队列中（已流转至医生/其他环节）' };
  }

  // 医生：仅可访问分配给自己的订单（重新提交/医生处理中等由责任医生专属）
  if (user.role === 'doctor') {
    if (order.doctor_id === user.id) {
      return { allowed: true };
    }
    return { allowed: false, reason: '该订单不属于您的负责范围' };
  }

  return { allowed: false, reason: '无数据访问权限' };
}

app.get('/api/health', (c) => c.json({ status: 'ok', time: new Date().toISOString(), session_count: sessions.size }));

// ==================== 认证接口 ====================
app.post('/api/auth/login', async (c) => {
  const { username, password } = await c.req.json();
  if (!username || !password) {
    return c.json({ success: false, message: '请输入账号和密码' }, 400);
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (!user) {
    return c.json({ success: false, message: '用户名或密码错误' }, 401);
  }
  const { password: _, ...safeUser } = user;
  const sid = createSession(safeUser);
  setCookie(c, SID_COOKIE, sid, {
    httpOnly: true,
    path: '/',
    maxAge: SESSION_TTL / 1000,
    sameSite: 'lax',
  });
  return c.json({ success: true, data: safeUser, token: sid });
});

app.post('/api/auth/logout', auth(), (c) => {
  const sid = c.get('sid');
  if (sid) sessions.delete(sid);
  deleteCookie(c, SID_COOKIE);
  return c.json({ success: true, message: '已退出登录' });
});

app.get('/api/auth/me', optionalAuth(), (c) => {
  const user = c.get('user');
  if (!user) return c.json({ success: false, message: '未登录' }, 401);
  return c.json({ success: true, data: user });
});

app.get('/api/users', auth(), (c) => {
  const users = db.prepare('SELECT id, username, name, role, department, created_at FROM users').all();
  return c.json({ success: true, data: users });
});

// ==================== 常量 ====================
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

// ==================== 批次 ====================
app.get('/api/batches', auth(), (c) => {
  const batches = db.prepare('SELECT * FROM batches ORDER BY import_time DESC').all();
  return c.json({ success: true, data: batches });
});

app.post('/api/batches', auth(['nurse']), async (c) => {
  const user = c.get('user');
  const { source, remark } = await c.req.json();
  if (!source) return c.json({ success: false, message: '缺少来源' }, 400);
  const batch_no = 'BATCH' + dayjs().format('YYYYMMDDHHmmss');
  const info = db.prepare('INSERT INTO batches (batch_no, source, import_user, import_time, remark) VALUES (?, ?, ?, ?, ?)').run(
    batch_no, source, user.username, dayjs().format('YYYY-MM-DD HH:mm:ss'), remark || ''
  );
  return c.json({ success: true, data: { id: info.lastInsertRowid, batch_no } });
});

// ==================== 签约服务单列表 ====================
app.get('/api/orders', auth(), (c) => {
  const user = c.get('user');
  const {
    status = '',
    keyword = '',
    batch_id = '',
    page = 1,
    page_size = 20,
    filter_type = '',
    scope = 'queue', // queue=我的队列, all=全部
  } = c.req.query();

  const conditions = [];
  const params = [];

  // 按角色数据权限统一过滤（无论 scope=queue 还是 all，都不能看到无权限的订单）
  if (user.role === 'nurse') {
    // 护士严格受限：仅待提交 + 已退回
    const nurseStatuses = ['pending_submit', 'returned'];
    conditions.push(`status IN (${nurseStatuses.map(() => '?').join(',')})`);
    params.push(...nurseStatuses);
  } else if (scope === 'queue' && QUEUE_MAP[user.role]) {
    // 其他角色 queue 模式按队列映射过滤
    conditions.push(`status IN (${QUEUE_MAP[user.role].map(() => '?').join(',')})`);
    params.push(...QUEUE_MAP[user.role]);
  }

  // 医生始终只看自己负责的签约单
  if (user.role === 'doctor') {
    conditions.push('doctor_id = ?');
    params.push(user.id);
  }

  // 快捷筛选：待提交/已退回/重新提交（在角色权限范围内二次过滤）
  if (filter_type) {
    conditions.push('status = ?');
    params.push(filter_type);
  } else if (status && scope === 'all') {
    conditions.push('status = ?');
    params.push(status);
  }

  if (keyword) {
    conditions.push('(resident_name LIKE ? OR id_card LIKE ? OR order_no LIKE ? OR phone LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }
  if (batch_id) { conditions.push('batch_id = ?'); params.push(batch_id); }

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
    can_submit: user.role === 'nurse' && ['pending_submit', 'returned'].includes(r.status),
    can_correct: user.role === 'nurse' && r.status === 'returned',
    can_doctor_process: user.role === 'doctor' && r.doctor_id === user.id && ['doctor_processing', 'resubmitted'].includes(r.status),
    can_doctor_return: user.role === 'doctor' && r.doctor_id === user.id && ['doctor_processing', 'resubmitted', 'doctor_approved'].includes(r.status),
    can_director_review: user.role === 'director' && ['doctor_approved', 'director_reviewing'].includes(r.status),
    can_director_return: user.role === 'director' && ['doctor_approved', 'director_reviewing'].includes(r.status),
  }));

  return c.json({
    success: true,
    data: {
      list: data, total,
      page: Number(page), page_size: Number(page_size),
      current_role: user.role,
    },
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
  return { total: exs.length, ...count, types: [...new Set(exs.map(e => e.exception_type))] };
}

// 列表统计（按当前角色视角）
app.get('/api/orders/stats', auth(), (c) => {
  const user = c.get('user');
  const statuses = QUEUE_MAP[user.role] || [];
  const stats = {
    pending_submit: 0, returned: 0, resubmitted: 0,
    total_in_queue: 0, abnormal: 0, overdue: 0,
    completed: 0, my_todo: 0,
  };

  let sql = 'SELECT status, is_overdue, has_evidence_conflict FROM sign_orders';
  const conds = [];
  const params = [];

  // 按角色数据权限过滤
  if (user.role === 'nurse') {
    conds.push("status IN ('pending_submit', 'returned')");
  }
  if (user.role === 'doctor') {
    conds.push('doctor_id = ?');
    params.push(user.id);
  }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');

  const rows = db.prepare(sql).all(...params);

  rows.forEach(r => {
    if (stats[r.status] !== undefined) stats[r.status]++;
    if (statuses.includes(r.status)) { stats.total_in_queue++; stats.my_todo++; }
    if (r.is_overdue) stats.overdue++;
    if (r.has_evidence_conflict) stats.abnormal++;
    if (r.status === 'completed' || r.status === 'director_approved') stats.completed++;
  });

  // 我的异常（分配给我处理的）
  const myExceptions = db.prepare(
    "SELECT COUNT(*) as cnt FROM exceptions WHERE handler_role = ? AND status IN ('open','processing')"
  ).get(user.role).cnt;
  stats.my_exceptions = myExceptions;

  return c.json({ success: true, data: stats, role: user.role });
});

// ==================== 详情 ====================
app.get('/api/orders/:id', auth(), (c) => {
  const id = c.req.param('id');

  const perm = enforceOrderPermission(c, id, '查看详情', {
    denied_resource: `/api/orders/${id}`,
    process_stage: '详情查看环节',
  });
  if (!perm.allowed) return c.json(perm.httpError, perm.status);
  const { user, order } = perm;

  // 补齐 batch 信息
  const enriched = db.prepare(`
    SELECT o.*, b.batch_no, b.source as batch_source, b.import_time as batch_import_time
    FROM sign_orders o LEFT JOIN batches b ON o.batch_id = b.id
    WHERE o.id = ?
  `).get(id);

  enriched.status_label = STATUS_LABEL[enriched.status] || enriched.status;
  enriched.evidences = db.prepare('SELECT * FROM evidences WHERE order_id = ? ORDER BY id').all(id).map(e => ({
    ...e,
    status_label: ({ missing: '缺失', uploaded: '已上传', verified: '已核验', rejected: '被驳回', conflict: '冲突' })[e.status],
  }));
  enriched.operations = db.prepare('SELECT * FROM operation_logs WHERE order_id = ? ORDER BY create_time DESC').all(id);
  enriched.ledger = db.prepare('SELECT * FROM offline_ledgers WHERE order_id = ? ORDER BY id DESC').all(id);
  enriched.exceptions = db.prepare('SELECT * FROM exceptions WHERE order_id = ? ORDER BY create_time DESC').all(id);

  const E_TYPE = { missing_evidence: '缺证据', overdue: '逾期', return_correction: '退回补正', status_conflict: '状态冲突', duplicate: '重复回填', data_inconsistency: '数据不一致' };
  const SEV = { low: '低', medium: '中', high: '高' };
  enriched.exceptions.forEach(e => { e.type_label = E_TYPE[e.exception_type]; e.severity_label = SEV[e.severity]; });

  // 当前用户可执行操作（严格按角色+状态收敛）
  enriched.permissions = {
    can_submit: user.role === 'nurse' && ['pending_submit', 'returned'].includes(enriched.status),
    can_correct: user.role === 'nurse' && enriched.status === 'returned',
    can_doctor_process: user.role === 'doctor' && enriched.doctor_id === user.id && ['doctor_processing', 'resubmitted'].includes(enriched.status),
    can_doctor_return: user.role === 'doctor' && enriched.doctor_id === user.id && ['doctor_processing', 'resubmitted', 'doctor_approved'].includes(enriched.status),
    can_director_review: user.role === 'director' && ['doctor_approved', 'director_reviewing'].includes(enriched.status),
    can_director_return: user.role === 'director' && ['doctor_approved', 'director_reviewing'].includes(enriched.status),
    can_update_evidence: (
      (user.role === 'nurse' && ['pending_submit', 'returned'].includes(enriched.status)) ||
      (user.role === 'doctor' && enriched.doctor_id === user.id && ['doctor_processing', 'resubmitted', 'doctor_approved'].includes(enriched.status)) ||
      (user.role === 'director')
    ),
    can_resolve_exception: (
      (user.role === 'doctor' && enriched.doctor_id === user.id) ||
      user.role === 'director' ||
      (user.role === enriched.current_handler_role)
    ),
  };

  return c.json({ success: true, data: enriched, current_role: user.role, current_user: user });
});

// ==================== 重复回填检测 ====================
function checkDuplicate(id_card, sign_type, excludeOrderId = null) {
  let sql = 'SELECT * FROM sign_orders WHERE id_card = ? AND sign_type = ?';
  const params = [id_card, sign_type];
  if (excludeOrderId) { sql += ' AND id != ?'; params.push(excludeOrderId); }
  sql += ' ORDER BY create_time DESC LIMIT 1';
  return db.prepare(sql).get(...params);
}

// ==================== 创建签约服务单（护士录入） ====================
app.post('/api/orders', auth(['nurse']), async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  const order_no = 'QD' + dayjs().format('YYYYMMDDHHmmss');
  const required = ['resident_name', 'id_card', 'sign_type', 'sign_package'];
  for (const r of required) if (!body[r]) return c.json({ success: false, message: `缺少必填字段: ${r}` }, 400);

  // 重复回填检测
  const duplicate = checkDuplicate(body.id_card, body.sign_type);
  const isDuplicate = !!duplicate;
  const intercept = isDuplicate && body.force_create !== true;
  if (intercept) {
    return c.json({
      success: false,
      code: 'DUPLICATE_INTERCEPTED',
      message: '重复回填拦截：该居民已存在同类签约记录',
      data: {
        duplicate_order: { order_no: duplicate.order_no, resident_name: duplicate.resident_name, create_time: duplicate.create_time },
      },
    }, 409);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  const tx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO sign_orders (
        order_no, batch_id, resident_name, id_card, phone, address, age, gender,
        doctor_id, doctor_name, sign_type, sign_package, start_date, end_date,
        status, queue_status, current_handler_role, current_handler_id, create_time
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order_no,
      body.batch_id || null,
      body.resident_name, body.id_card, body.phone || '', body.address || '',
      body.age || null, body.gender || null,
      body.doctor_id || null, body.doctor_name || '',
      body.sign_type, body.sign_package, body.start_date || null, body.end_date || null,
      'pending_submit', 'nurse', 'nurse', user.id, now
    );
    const orderId = info.lastInsertRowid;

    // 三段证据
    ['sign', 'service_plan', 'fulfillment'].forEach(et => {
      const inp = body.evidences?.find(e => e.evidence_type === et);
      db.prepare(`INSERT INTO evidences (order_id, evidence_type, status, file_name, uploaded_by, uploaded_time, remark, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
        orderId, et, inp?.status || 'missing', inp?.file_name || null,
        user.id, now, inp?.remark || '', now
      );
    });

    // 操作日志
    db.prepare(`INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      orderId, 'create', user.role, user.id, user.name, '导诊护士录入签约服务单', null, 'pending_submit', now
    );

    // 线下台账
    const batch = body.batch_id ? db.prepare('SELECT * FROM batches WHERE id = ?').get(body.batch_id) : null;
    const originalContent = `${body.resident_name}|${body.id_card}|${body.gender || ''}|${body.age || ''}|${body.sign_type}|${body.sign_package}|${body.start_date || ''}|${body.end_date || ''}`;
    let diffContent = '';
    if (isDuplicate) diffContent += `重复回填：原单号 ${duplicate.order_no}（${duplicate.create_time}）；`;
    if (body.batch_source) diffContent += `来源：${body.batch_source}；`;

    db.prepare(`INSERT INTO offline_ledgers (order_id, batch_id, batch_no, source, original_content, diff_content, is_duplicate, duplicate_order_no, is_intercepted, intercept_reason, created_by, ledger_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      orderId, body.batch_id || null, batch?.batch_no || '', body.batch_source || '线下手工录入',
      originalContent, diffContent || null,
      isDuplicate ? 1 : 0, duplicate?.order_no || null,
      0, null, user.username, now
    );

    // 起始日>结束日 异常
    if (body.start_date && body.end_date && dayjs(body.start_date).isAfter(body.end_date)) {
      db.prepare(`INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
        orderId, 'status_conflict', 'high', `起始日期(${body.start_date})晚于结束日期(${body.end_date})`, 'open', 'nurse', user.id, now
      );
    }

    // 证据缺失异常
    const missing = (body.evidences || []).filter(e => !e.status || e.status === 'missing');
    if (missing.length > 0) {
      const names = missing.map(m => ({ sign: '签约表', service_plan: '服务计划', fulfillment: '履约确认' })[m.evidence_type]).join('、');
      db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        orderId, 'missing_evidence', 'medium', `录入时缺少证据：${names}`, 'open', 'nurse', user.id, now
      );
    }

    return orderId;
  });

  try {
    const orderId = tx();
    return c.json({ success: true, data: { id: orderId, order_no, duplicate_intercepted: false } });
  } catch (e) {
    return c.json({ success: false, message: e.message }, 500);
  }
});

// ==================== 提交（导诊护士） ====================
app.post('/api/orders/:id/submit', auth(['nurse']), async (c) => {
  const id = c.req.param('id');
  const perm = enforceOrderPermission(c, id, '提交订单', {
    denied_resource: `/api/orders/${id}/submit`,
    process_stage: '提交环节',
  });
  if (!perm.allowed) return c.json(perm.httpError, perm.status);
  const { user, order } = perm;

  if (!['pending_submit', 'returned'].includes(order.status)) {
    return c.json({ success: false, message: `状态[${order.status}]不可提交` }, 400);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const missing = db.prepare('SELECT evidence_type FROM evidences WHERE order_id = ? AND status = ?').all(id, 'missing');
  const newStatus = order.status === 'returned' ? 'resubmitted' : 'doctor_processing';
  const opType = order.status === 'returned' ? 'resubmit' : 'submit';
  const content = order.status === 'returned' ? '补正后重新提交至全科医生' : '提交至全科医生审核';

  const tx = db.transaction(() => {
    db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, submit_time = COALESCE(submit_time, ?), update_time = ? WHERE id = ?').run(
      newStatus, 'doctor', 'doctor', now, now, id
    );
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, opType, user.role, user.id, user.name, content, order.status, newStatus, now
    );
    if (missing.length > 0) {
      const names = missing.map(m => ({ sign: '签约表', service_plan: '服务计划', fulfillment: '履约确认' })[m.evidence_type]).join('、');
      const ex = db.prepare("SELECT * FROM exceptions WHERE order_id = ? AND exception_type = 'missing_evidence' AND status = 'open'").get(id);
      if (!ex) {
        db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          id, 'missing_evidence', 'medium', `提交时缺少证据：${names}`, 'open', 'nurse', user.id, now
        );
      }
    }
  });
  tx();

  return c.json({ success: true, message: '提交成功', data: { new_status: newStatus } });
});

// ==================== 退回（全科医生/主任） ====================
app.post('/api/orders/:id/return', auth(['doctor', 'director']), async (c) => {
  const id = c.req.param('id');
  const { reject_reason = '', evidence_rejects = [] } = await c.req.json();
  if (!reject_reason.trim()) return c.json({ success: false, message: '请填写退回原因' }, 400);

  const perm = enforceOrderPermission(c, id, '退回订单', {
    denied_resource: `/api/orders/${id}/return`,
    process_stage: '退回环节',
  });
  if (!perm.allowed) return c.json(perm.httpError, perm.status);
  const { user, order } = perm;

  const validFrom = {
    doctor: ['doctor_processing', 'resubmitted', 'doctor_approved'],
    director: ['doctor_approved', 'director_reviewing'],
  };
  const allowed = validFrom[user.role] || [];
  if (!allowed.includes(order.status)) {
    return c.json({ success: false, message: `角色[${user.role}]状态[${order.status}]不可退回` }, 400);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const opType = user.role === 'director' ? 'director_reject' : 'doctor_reject';
  const opContent = user.role === 'director' ? '医务科主任退回补正' : '全科医生退回补正';

  const tx = db.transaction(() => {
    db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, current_handler_id = ?, update_time = ? WHERE id = ?').run(
      'returned', 'nurse', 'nurse', 1, now, id
    );
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, reject_reason, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, opType, user.role, user.id, user.name, opContent, reject_reason, order.status, 'returned', now
    );
    // 异常记录
    db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, 'return_correction', user.role === 'director' ? 'high' : 'medium', reject_reason, 'processing', 'nurse', 1, now
    );
    // 证据驳回
    for (const er of evidence_rejects) {
      if (er.evidence_id && er.reason) {
        db.prepare('UPDATE evidences SET status = ?, verified_by = ?, verified_time = ?, verified_result = ?, remark = ?, update_time = ? WHERE id = ?').run(
          'rejected', user.id, now, 'reject', er.reason, now, er.evidence_id
        );
      }
    }

    // 线下台账追加退回记录
    const diff = `${opContent}：${reject_reason}（操作员：${user.name}）`;
    db.prepare('UPDATE offline_ledgers SET diff_content = COALESCE(diff_content, "") || ? WHERE order_id = ?').run(
      `；${diff}`, id
    );
  });
  tx();

  return c.json({ success: true, message: '退回成功', data: { new_status: 'returned' } });
});

// ==================== 补正（导诊护士，不改变状态） ====================
app.post('/api/orders/:id/correct', auth(['nurse']), async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();

  const perm = enforceOrderPermission(c, id, '补正订单', {
    denied_resource: `/api/orders/${id}/correct`,
    process_stage: '补正环节',
  });
  if (!perm.allowed) return c.json(perm.httpError, perm.status);
  const { user, order } = perm;

  if (order.status !== 'returned') return c.json({ success: false, message: '仅【已退回】状态可补正' }, 400);

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const diffs = [];
  const fields = body.correction_fields || {};

  const tx = db.transaction(() => {
    // 字段补正 + 差异记录
    if (fields && Object.keys(fields).length) {
      const validKeys = ['resident_name', 'phone', 'address', 'age', 'gender', 'doctor_id', 'doctor_name', 'sign_package', 'start_date', 'end_date'];
      const sets = [];
      const vals = [];
      for (const k of validKeys) {
        if (fields[k] !== undefined && fields[k] !== order[k]) {
          sets.push(`${k} = ?`);
          vals.push(fields[k]);
          diffs.push(`${k}: ${order[k] || '(空)'} → ${fields[k]}`);
        }
      }
      if (sets.length) {
        sets.push('update_time = ?'); vals.push(now);
        vals.push(id);
        db.prepare(`UPDATE sign_orders SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
      }
    }

    // 证据补正
    if (body.evidence_updates?.length) {
      for (const eu of body.evidence_updates) {
        if (eu.id) {
          const old = db.prepare('SELECT * FROM evidences WHERE id = ? AND order_id = ?').get(eu.id, id);
          if (!old) continue;
          const newStatus = eu.status || old.status;
          const newFile = eu.file_name ?? old.file_name;
          const newRemark = eu.remark ?? old.remark;
          if (newStatus !== old.status || newFile !== old.file_name || newRemark !== old.remark) {
            db.prepare('UPDATE evidences SET status = ?, file_name = ?, uploaded_by = ?, uploaded_time = ?, remark = ?, update_time = ? WHERE id = ?').run(
              newStatus, newFile, user.id, now, newRemark, now, eu.id
            );
            diffs.push(`证据[${({ sign: '签约表', service_plan: '服务计划', fulfillment: '履约确认' })[old.evidence_type]}]：${old.status}→${newStatus}`);
          }
        }
      }
    }

    // 操作日志（含完整补正内容）
    const correctionContent = body.correction_content || diffs.join('；') || '补正信息';
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, correction_content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, 'correct', user.role, user.id, user.name, '导诊护士补正',
      correctionContent, order.status, order.status, now
    );

    // 更新线下台账
    db.prepare('UPDATE offline_ledgers SET diff_content = COALESCE(diff_content, "") || ? WHERE order_id = ?').run(
      `；护士补正(${dayjs().format('YYYY-MM-DD HH:mm')})：${correctionContent}`, id
    );

    // 更新退回补正异常为「处理中」
    const exc = db.prepare("SELECT * FROM exceptions WHERE order_id = ? AND exception_type = 'return_correction' AND status != 'resolved' ORDER BY id DESC LIMIT 1").get(id);
    if (exc) {
      db.prepare('UPDATE exceptions SET status = ?, resolution = ?, handler_id = ? WHERE id = ?').run('processing', correctionContent, user.id, exc.id);
    }
  });

  try {
    tx();
    return c.json({ success: true, message: '补正成功', data: { diffs } });
  } catch (e) {
    return c.json({ success: false, message: e.message }, 500);
  }
});

// ==================== 全科医生办理 ====================
app.post('/api/orders/:id/doctor-process', auth(['doctor']), async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();

  const perm = enforceOrderPermission(c, id, '医生办理', {
    denied_resource: `/api/orders/${id}/doctor-process`,
    process_stage: '医生办理环节',
  });
  if (!perm.allowed) return c.json(perm.httpError, perm.status);
  const { user, order } = perm;

  if (!['doctor_processing', 'resubmitted'].includes(order.status)) {
    return c.json({ success: false, message: `状态[${order.status}]不可办理` }, 400);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  const tx = db.transaction(() => {
    db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, doctor_process_time = ?, update_time = ? WHERE id = ?').run(
      'doctor_approved', 'director', 'director', now, now, id
    );
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, 'doctor_approve', user.role, user.id, user.name,
      '全科医生审核通过，提交医务科主任复核', order.status, 'doctor_approved', now
    );

    // 证据核验
    if (body.evidence_checks?.length) {
      for (const ec of body.evidence_checks) {
        if (ec.id) {
          db.prepare('UPDATE evidences SET status = ?, verified_by = ?, verified_time = ?, verified_result = ?, remark = ?, update_time = ? WHERE id = ?').run(
            ec.status || 'verified', user.id, now,
            ec.status === 'conflict' ? 'pending' : ec.status === 'rejected' ? 'reject' : 'pass',
            ec.remark || '', now, ec.id
          );
          if (ec.status === 'conflict') {
            db.prepare('UPDATE sign_orders SET has_evidence_conflict = 1, conflict_detail = ? WHERE id = ?').run(ec.remark || '证据存在冲突', id);
            db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
              id, 'status_conflict', 'high', ec.remark || '证据冲突待主任复核', 'open', 'director', 5, now
            );
          }
        }
      }
    }

    // 履约确认上传（可选）
    if (body.fulfillment_evidence?.file_name) {
      db.prepare('INSERT INTO evidences (order_id, evidence_type, status, file_name, uploaded_by, uploaded_time, verified_by, verified_time, verified_result, remark, update_time, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'fulfillment', 'verified', body.fulfillment_evidence.file_name,
        user.id, now, user.id, now, 'pass',
        body.fulfillment_evidence.remark || '医生上传履约确认', now, now
      );
    }

    // 处理缺证据/退回补正异常
    db.prepare("UPDATE exceptions SET status = 'processing' WHERE order_id = ? AND exception_type IN ('missing_evidence','return_correction') AND status = 'open'").run(id);

    // 线下台账追加
    if (body.check_remark) {
      db.prepare('UPDATE offline_ledgers SET diff_content = COALESCE(diff_content, "") || ? WHERE order_id = ?').run(
        `；医生审核：${body.check_remark}（${user.name}）`, id
      );
    }
  });

  try {
    tx();
    return c.json({ success: true, message: '全科医生办理完成，已提交主任复核', data: { new_status: 'doctor_approved' } });
  } catch (e) {
    return c.json({ success: false, message: e.message }, 500);
  }
});

// ==================== 医务科主任复核 ====================
app.post('/api/orders/:id/director-review', auth(['director']), async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const { action, reject_reason = '', review_remark = '' } = await c.req.json();
  if (!['approve', 'reject'].includes(action)) {
    return c.json({ success: false, message: 'action 参数必须是 approve 或 reject' }, 400);
  }
  if (action === 'reject' && !reject_reason.trim()) {
    return c.json({ success: false, message: '退回请填写原因' }, 400);
  }

  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
  if (!order) return c.json({ success: false, message: '未找到签约服务单' }, 404);
  if (!['doctor_approved', 'director_reviewing'].includes(order.status)) {
    return c.json({ success: false, message: `状态[${order.status}]不可复核` }, 400);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  const tx = db.transaction(() => {
    if (action === 'approve') {
      db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = NULL, director_review_time = ?, complete_time = ?, update_time = ? WHERE id = ?').run(
        'director_approved', 'done', now, now, now, id
      );
      db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'director_approve', user.role, user.id, user.name, '医务科主任复核通过', order.status, 'director_approved', now
      );
      db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'complete', 'system', null, '系统', '流程完成自动标记归档', 'director_approved', 'completed', now
      );
      db.prepare("UPDATE sign_orders SET status = 'completed' WHERE id = ?").run(id);
      db.prepare("UPDATE exceptions SET status = 'resolved', resolve_time = ?, handler_id = ? WHERE order_id = ? AND status != 'resolved'").run(now, user.id, id);

      if (review_remark) {
        db.prepare('UPDATE offline_ledgers SET diff_content = COALESCE(diff_content, "") || ? WHERE order_id = ?').run(
          `；主任复核通过：${review_remark}（${user.name}）`, id
        );
      }
      return 'completed';
    } else {
      db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, current_handler_id = ?, update_time = ? WHERE id = ?').run(
        'returned', 'nurse', 'nurse', 1, now, id
      );
      db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, reject_reason, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'director_reject', user.role, user.id, user.name, '医务科主任退回补正', reject_reason, order.status, 'returned', now
      );
      db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, 'return_correction', 'high', reject_reason, 'processing', 'nurse', 1, now
      );
      db.prepare('UPDATE offline_ledgers SET diff_content = COALESCE(diff_content, "") || ? WHERE order_id = ?').run(
        `；主任退回：${reject_reason}（${user.name}）`, id
      );
      return 'returned';
    }
  });

  try {
    const ns = tx();
    return c.json({ success: true, message: ns === 'completed' ? '复核通过，已完成归档' : '已退回护士补正', data: { new_status: ns } });
  } catch (e) {
    return c.json({ success: false, message: e.message }, 500);
  }
});

// ==================== 批量操作 ====================
app.post('/api/orders/batch', auth(), async (c) => {
  const user = c.get('user');
  const { ids, action, payload = {} } = await c.req.json();
  if (!ids?.length) return c.json({ success: false, message: '请选择签约服务单' }, 400);

  // 角色权限校验
  const roleActions = {
    nurse: ['submit', 'export', 'correct'],
    doctor: ['export', 'mark_overdue', 'resolve_conflict'],
    director: ['export', 'mark_overdue', 'resolve_conflict', 'batch_approve'],
  };
  const allowed = roleActions[user.role] || [];
  if (!allowed.includes(action)) {
    return c.json({ success: false, message: `角色[${user.role}]无权限执行此批量操作` }, 403);
  }

  let success = 0, fail = 0, errors = [];
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  const tx = db.transaction(() => {
    for (const id of ids) {
      try {
        const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(id);
        if (!order) { fail++; errors.push({ id, msg: '未找到签约服务单' }); continue; }

        const permCheck = checkOrderDataPermission(user, order);
        if (!permCheck.allowed) {
          logUnauthorizedAccess(user, order, `批量操作[${action}]`, `无数据访问权限：${permCheck.reason}`, {
            denied_resource: `/api/orders/batch ${action}`,
            process_stage: '批量操作环节',
          });
          fail++;
          errors.push({ id, msg: `无数据访问权限：${permCheck.reason}` });
          continue;
        }

        if (action === 'submit' && user.role === 'nurse') {
          if (['pending_submit', 'returned'].includes(order.status)) {
            const ns = order.status === 'returned' ? 'resubmitted' : 'doctor_processing';
            db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, current_handler_role = ?, submit_time = COALESCE(submit_time, ?), update_time = ? WHERE id = ?').run(ns, 'doctor', 'doctor', now, now, id);
            db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, order.status === 'returned' ? 'resubmit' : 'submit', user.role, user.id, user.name, '批量提交', order.status, ns, now);
            success++;
          } else { fail++; errors.push({ id, msg: `状态[${order.status}]不可提交` }); }
        }

        else if (action === 'export') {
          success++;
        }

        else if (action === 'mark_overdue' && (user.role === 'director' || user.role === 'doctor')) {
          if (!order.is_overdue) {
            db.prepare('UPDATE sign_orders SET is_overdue = 1, overdue_time = ?, status = ?, queue_status = ?, update_time = ? WHERE id = ?').run(now, 'overdue', 'abnormal', now, id);
            db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, abnormal_reason, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, 'abnormal', user.role, user.id, user.name, '批量标记逾期', '批量标记逾期', order.status, 'overdue', now);
            db.prepare('INSERT INTO exceptions (order_id, exception_type, severity, description, status, handler_role, handler_id, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, 'overdue', 'high', '批量标记逾期', 'open', user.role, user.id, now);
            success++;
          } else { fail++; errors.push({ id, msg: '已标记逾期' }); }
        }

        else if (action === 'resolve_conflict' && (user.role === 'director' || user.role === 'doctor')) {
          if (order.has_evidence_conflict) {
            db.prepare('UPDATE sign_orders SET has_evidence_conflict = 0, conflict_detail = NULL, update_time = ? WHERE id = ?').run(now, id);
            db.prepare("UPDATE exceptions SET status = 'resolved', resolve_time = ?, resolution = ?, handler_id = ? WHERE order_id = ? AND exception_type = 'status_conflict'").run(now, payload.resolution || '人工复核后解除冲突', user.id, id);
            db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, abnormal_reason, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, 'abnormal', user.role, user.id, user.name, '解除证据冲突', payload.resolution || '人工复核后解除冲突', now);
            success++;
          } else { fail++; errors.push({ id, msg: '无冲突需要解除' }); }
        }

        else if (action === 'batch_approve' && user.role === 'director') {
          if (['doctor_approved', 'director_reviewing'].includes(order.status)) {
            db.prepare('UPDATE sign_orders SET status = ?, queue_status = ?, director_review_time = ?, complete_time = ?, update_time = ? WHERE id = ?').run('director_approved', 'done', now, now, now, id);
            db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, 'director_approve', user.role, user.id, user.name, '批量复核通过', order.status, 'director_approved', now);
            db.prepare("UPDATE sign_orders SET status = 'completed' WHERE id = ?").run(id);
            db.prepare("UPDATE exceptions SET status = 'resolved', resolve_time = ?, handler_id = ? WHERE order_id = ? AND status != 'resolved'").run(now, user.id, id);
            success++;
          } else { fail++; errors.push({ id, msg: `状态[${order.status}]不可复核` }); }
        }

        else {
          fail++; errors.push({ id, msg: `未知或无权限的操作: ${action}` });
        }
      } catch (e) { fail++; errors.push({ id, msg: e.message }); }
    }
  });

  try {
    tx();
    return c.json({
      success: true,
      message: `批量操作完成：成功${success}条，失败${fail}条`,
      data: { success, fail, errors },
    });
  } catch (e) {
    return c.json({ success: false, message: e.message }, 500);
  }
});

// ==================== 证据更新 ====================
app.post('/api/evidences/:id', auth(), async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json();
  const ev = db.prepare('SELECT * FROM evidences WHERE id = ?').get(id);
  if (!ev) return c.json({ success: false, message: '未找到证据' }, 404);

  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(ev.order_id);
  const permCheck = checkOrderDataPermission(user, order);
  if (!permCheck.allowed) {
    logUnauthorizedAccess(user, order, '更新证据', `无数据访问权限：${permCheck.reason}`, {
      denied_resource: `/api/evidences/${id}`,
      process_stage: '证据更新环节',
    });
    return c.json({
      success: false,
      message: `无数据访问权限：${permCheck.reason}`,
      code: 40302
    }, 403);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const newStatus = body.status || ev.status;
  const oldStatus = ev.status;

  db.prepare('UPDATE evidences SET status = ?, file_name = ?, file_path = ?, remark = ?, update_time = ? WHERE id = ?').run(
    newStatus, body.file_name ?? ev.file_name, body.file_path ?? ev.file_path,
    body.remark ?? ev.remark, now, id
  );

  if (body.log_order_id) {
    const typeLabel = { sign: '签约表', service_plan: '服务计划', fulfillment: '履约确认' }[ev.evidence_type] || ev.evidence_type;
    db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, before_status, after_status, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      body.log_order_id, 'evidence_upload', user.role, user.id, user.name,
      `${user.role === 'nurse' ? '护士' : user.role === 'doctor' ? '医生' : '主任'}更新证据[${typeLabel}]：${oldStatus} → ${newStatus}`,
      oldStatus, newStatus, now
    );
  }

  return c.json({ success: true, message: '证据更新成功' });
});

// ==================== 异常解决 ====================
app.post('/api/exceptions/:id/resolve', auth(), async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const { resolution } = await c.req.json();
  const exc = db.prepare('SELECT * FROM exceptions WHERE id = ?').get(id);
  if (!exc) return c.json({ success: false, message: '未找到异常记录' }, 404);

  const order = db.prepare('SELECT * FROM sign_orders WHERE id = ?').get(exc.order_id);
  const permCheck = checkOrderDataPermission(user, order);
  if (!permCheck.allowed) {
    logUnauthorizedAccess(user, order, '处理异常', `无数据访问权限：${permCheck.reason}`, {
      denied_resource: `/api/exceptions/${id}/resolve`,
      process_stage: '异常处理环节',
    });
    return c.json({
      success: false,
      message: `无数据访问权限：${permCheck.reason}`,
      code: 40302
    }, 403);
  }

  // 权限：处理人角色匹配 或 主任
  if (exc.handler_role && exc.handler_role !== user.role && user.role !== 'director') {
    logUnauthorizedAccess(user, order, '处理异常', '不是该异常的处理人', {
      denied_resource: `/api/exceptions/${id}/resolve`,
      process_stage: '异常处理环节',
      unauthorized_type: 'handler_mismatch',
      target_role: exc.handler_role,
    });
    return c.json({
      success: false,
      message: '您不是该异常的处理人，无权操作',
      code: 40303
    }, 403);
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  db.prepare('UPDATE exceptions SET status = ?, resolution = ?, resolve_time = ?, handler_id = ? WHERE id = ?').run(
    'resolved', resolution || '已处理', now, user.id, id
  );
  db.prepare('INSERT INTO operation_logs (order_id, operation_type, operator_role, operator_id, operator_name, content, abnormal_reason, create_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    exc.order_id, 'abnormal', user.role, user.id, user.name,
    `异常处理完成：${exc.exception_type}`, resolution || '已处理', now
  );

  return c.json({ success: true, message: '异常已标记为已解决' });
});

// ==================== 启动 ====================
const port = 8010;
console.log(`\n🚀 社区卫生服务中心-批量导入后校验签约服务单系统 后端`);
console.log(`   监听端口: ${port}`);
console.log(`   健康检查: http://localhost:${port}/api/health`);
console.log(`   当前会话: ${sessions.size} 个`);
console.log(`   角色权限: nurse / doctor / director`);
serve({ fetch: app.fetch, port });

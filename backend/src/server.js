const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const dayjs = require('dayjs');
const { v4: uuidv4 } = require('uuid');

const { db, initSchema } = require('./db');
const { seed } = require('./init-db');
const {
  signToken,
  authMiddleware,
  roleMiddleware,
  validateOrderVersion,
  validateAll,
  validateOverdue,
  updateWarningLevels,
  checkOverdueFixed,
} = require('./middleware');
const {
  ROLE_NAMES,
  STATUS,
  STATUS_NAMES,
  DISPLAY_STATUS,
  WARNING_NAMES,
  WARNING_LEVELS,
  STAGE_NAMES,
  STAGE_REQUIRED_ATTACHMENTS,
  ACTION_NAMES,
  getVisibleStatusesByRole,
} = require('./constants');

const PORT = 51010;
const FRONTEND_URL = 'http://localhost:31010';

const app = express();

app.use(cors({
  origin: [FRONTEND_URL, 'http://localhost:31010'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
initSchema();
const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
if (userCount === 0) seed();
updateWarningLevels();

function getUserById(id) {
  return db.prepare('SELECT id, username, name, role, department FROM users WHERE id = ?').get(id);
}

function serializeOrder(o) {
  return {
    ...o,
    status_name: STATUS_NAMES[o.status] || o.status,
    display_status: DISPLAY_STATUS[o.status] || o.status,
    handler_role_name: o.current_handler_role ? ROLE_NAMES[o.current_handler_role] : null,
    warning_name: WARNING_NAMES[o.warning_level] || o.warning_level,
    is_overdue: !!o.is_overdue,
  };
}

function getFullOrder(id) {
  const order = db.prepare('SELECT * FROM borrow_orders WHERE id = ?').get(id);
  if (!order) return null;
  const attachments = db.prepare('SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at').all(id);
  const records = db.prepare(`
    SELECT pr.*, u.department as actor_department
    FROM processing_records pr
    LEFT JOIN users u ON pr.actor_id = u.id
    WHERE pr.order_id = ?
    ORDER BY pr.created_at, pr.version_after
  `).all(id);
  const notes = db.prepare(`
    SELECT an.*, u.name as created_name, u.role as created_role
    FROM audit_notes an
    LEFT JOIN users u ON an.created_by = u.id
    WHERE an.order_id = ?
    ORDER BY an.created_at
  `).all(id);
  const creator = getUserById(order.created_by);
  return {
    order: serializeOrder(order),
    attachments,
    records: records.map(r => ({
      ...r,
      action_name: ACTION_NAMES[r.action] || r.action,
      actor_role_name: ROLE_NAMES[r.actor_role] || r.actor_role,
    })),
    notes,
    creator,
    overdue_status: checkOverdueFixed(id),
  };
}

app.get('/api/health', (req, res) => {
  res.json({ code: 0, message: 'ok', data: { port: PORT, time: dayjs().format('YYYY-MM-DD HH:mm:ss') } });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码均为必填项' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (!user) {
    return res.status(401).json({ code: 401, message: '用户名或密码错误' });
  }
  const token = signToken(user);
  res.json({
    code: 0,
    message: '登录成功',
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        role_name: ROLE_NAMES[user.role],
        department: user.department,
      },
    },
  });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getUserById(req.user.id);
  if (!user) return res.status(401).json({ code: 401, message: '用户不存在' });
  res.json({
    code: 0,
    data: {
      ...user,
      role_name: ROLE_NAMES[user.role],
    },
  });
});

app.post('/api/auth/logout', authMiddleware, (req, res) => {
  res.json({ code: 0, message: '已退出登录' });
});

app.get('/api/meta/constants', authMiddleware, (req, res) => {
  res.json({
    code: 0,
    data: {
      role_names: ROLE_NAMES,
      status_names: STATUS_NAMES,
      display_status: DISPLAY_STATUS,
      warning_names: WARNING_NAMES,
      warning_levels: WARNING_LEVELS,
      stage_names: STAGE_NAMES,
      stage_required: STAGE_REQUIRED_ATTACHMENTS,
      action_names: ACTION_NAMES,
    },
  });
});

app.get('/api/orders', authMiddleware, (req, res) => {
  updateWarningLevels();
  const {
    keyword = '',
    status = '',
    warning_level = '',
    department = '',
    handler = '',
  } = req.query;

  const userRole = req.user.role;
  let baseWhere = [];
  const params = {};

  const visible = getVisibleStatusesByRole(userRole);
  if (visible.length > 0) {
    baseWhere.push(`bo.status IN (${visible.map((_, i) => '@s' + i).join(',')})`);
    visible.forEach((v, i) => params['s' + i] = v);
  }

  if (keyword) {
    baseWhere.push('(bo.order_no LIKE @kw OR bo.applicant LIKE @kw OR bo.instrument_name LIKE @kw OR bo.purpose LIKE @kw)');
    params.kw = `%${keyword}%`;
  }
  if (status) {
    baseWhere.push('bo.status = @st');
    params.st = status;
  }
  if (warning_level) {
    baseWhere.push('bo.warning_level = @wl');
    params.wl = warning_level;
  }
  if (department) {
    baseWhere.push('bo.department = @dep');
    params.dep = department;
  }
  if (handler) {
    baseWhere.push('bo.current_handler_role = @hr');
    params.hr = handler;
  }

  const where = baseWhere.length ? 'WHERE ' + baseWhere.join(' AND ') : '';
  const sql = `
    SELECT bo.*, u.name as created_name
    FROM borrow_orders bo
    LEFT JOIN users u ON bo.created_by = u.id
    ${where}
    ORDER BY
      CASE bo.warning_level WHEN 'overdue' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
      bo.expected_return_date ASC,
      bo.created_at DESC
  `;

  const rows = db.prepare(sql).all(params);
  const list = rows.map(r => serializeOrder(r));

  const statSql = `
    SELECT
      bo.status,
      bo.warning_level,
      bo.current_handler_role,
      COUNT(*) as cnt
    FROM borrow_orders bo
    ${where}
    GROUP BY bo.status, bo.warning_level, bo.current_handler_role
  `;
  const stats = db.prepare(statSql).all(params);

  const deptSql = `SELECT DISTINCT department FROM borrow_orders ORDER BY department`;
  const departments = db.prepare(deptSql).all().map(r => r.department);

  const roleStats = {
    total: list.length,
    overdue: list.filter(o => o.warning_level === 'overdue').length,
    warning: list.filter(o => o.warning_level === 'warning').length,
    normal: list.filter(o => o.warning_level === 'normal').length,
    display: {
      pending: list.filter(o => o.display_status === '待核验').length,
      failed: list.filter(o => o.display_status === '核验失败').length,
      completed: list.filter(o => o.display_status === '核验完成').length,
    },
  };

  res.json({
    code: 0,
    data: {
      list,
      stats,
      departments,
      role_stats: roleStats,
      current_role: userRole,
      visible_statuses: visible,
    },
  });
});

app.get('/api/orders/dashboard', authMiddleware, (req, res) => {
  updateWarningLevels();
  const userRole = req.user.role;
  const visible = getVisibleStatusesByRole(userRole);
  const placeholders = visible.map(() => '?').join(',');

  const base = db.prepare(
    `SELECT * FROM borrow_orders WHERE status IN (${placeholders})`
  ).all(...visible);

  const byWarning = {
    normal: base.filter(o => o.warning_level === 'normal').length,
    warning: base.filter(o => o.warning_level === 'warning').length,
    overdue: base.filter(o => o.warning_level === 'overdue').length,
  };

  const byDisplay = {
    '待核验': base.filter(o => DISPLAY_STATUS[o.status] === '待核验').length,
    '核验失败': base.filter(o => DISPLAY_STATUS[o.status] === '核验失败').length,
    '核验完成': base.filter(o => DISPLAY_STATUS[o.status] === '核验完成').length,
  };

  const handlerMap = {};
  for (const o of base) {
    if (o.current_handler_role) {
      const key = o.current_handler_role;
      handlerMap[key] = (handlerMap[key] || 0) + 1;
    }
  }

  const overdueList = base
    .filter(o => o.warning_level === 'overdue')
    .map(o => serializeOrder(o))
    .slice(0, 10);

  res.json({
    code: 0,
    data: {
      total: base.length,
      by_warning: byWarning,
      by_display: byDisplay,
      by_handler_role: handlerMap,
      overdue_top: overdueList,
    },
  });
});

app.get('/api/orders/:id', authMiddleware, (req, res) => {
  updateWarningLevels();
  const full = getFullOrder(req.params.id);
  if (!full) {
    return res.status(404).json({ code: 404, message: `借用单[${req.params.id}]不存在` });
  }
  const userRole = req.user.role;
  const visible = getVisibleStatusesByRole(userRole);
  if (userRole !== 'reviewer' && !visible.includes(full.order.status)) {
    return res.status(403).json({
      code: 403,
      message: `越权访问：当前角色无权查看状态为[${full.order.status_name}]的单据`,
    });
  }
  const safeData = {
    order: full.order,
    attachments: full.attachments || [],
    records: (full.records || []).map(r => ({
      id: r.id,
      order_id: r.order_id,
      from_status: r.from_status || null,
      to_status: r.to_status,
      action: r.action,
      action_name: r.action_name || ACTION_NAMES[r.action] || r.action,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      actor_role: r.actor_role,
      actor_role_name: r.actor_role_name || ROLE_NAMES[r.actor_role] || r.actor_role,
      comment: r.comment || null,
      evidence_stage: r.evidence_stage || null,
      exception_reason: r.exception_reason || null,
      created_at: r.created_at,
      version_after: Number(r.version_after || 0),
      actor_department: r.actor_department || undefined,
    })),
    notes: (full.notes || []).map(n => ({
      id: n.id,
      order_id: n.order_id,
      note: n.note,
      tag: n.tag || null,
      exception_reason: n.exception_reason || null,
      created_by: n.created_by,
      created_at: n.created_at,
      created_name: n.created_name || undefined,
      created_role: n.created_role || undefined,
    })),
    creator: full.creator || undefined,
    can_actions: computeAllowedActions(full.order, req.user),
    view_role: userRole,
    overdue_status: {
      has_attachment: !!(full.overdue_status && full.overdue_status.has_attachment),
      has_reminder_note: !!(full.overdue_status && full.overdue_status.has_reminder_note),
      fixed: !!(full.overdue_status && full.overdue_status.fixed),
    },
  };
  res.json({ code: 0, data: safeData });
});

function computeAllowedActions(order, user) {
  const role = user.role;
  const actions = [];
  const from = order.status;

  if (role === 'registrar') {
    if (from === 'pending_registrar_submit') actions.push({ action: 'submit', label: '提交审核' });
    if (from === 'pending_registrar_correct') {
      actions.push({ action: 'correct', label: '补正修改' });
      actions.push({ action: 'resubmit', label: '重新提交审核' });
    }
    if (from === 'pending_registrar_usage') actions.push({ action: 'submit_usage', label: '提交使用登记' });
  }
  if (role === 'auditor') {
    if (from === 'pending_auditor_verify') {
      actions.push({ action: 'verify_pass', label: '核验通过' });
      actions.push({ action: 'verify_fail', label: '核验失败' });
    }
    if (from === 'pending_auditor_return') actions.push({ action: 'submit_return', label: '归还验收通过' });
  }
  if (role === 'reviewer') {
    if (from === 'pending_reviewer_review') {
      actions.push({ action: 'review_pass', label: '复核通过' });
      actions.push({ action: 'review_fail', label: '复核退回' });
    }
    if (from === 'pending_reviewer_archive') {
      actions.push({ action: 'archive', label: '复核归档' });
      actions.push({ action: 'reject_archive', label: '退回补正' });
    }
  }
  return actions;
}

app.post('/api/orders', authMiddleware, roleMiddleware(['registrar']), (req, res) => {
  const {
    applicant, department, instrument_name, instrument_model = '', serial_no = '',
    quantity = 1, purpose, borrow_date, expected_return_date,
  } = req.body || {};

  const required = { applicant, department, instrument_name, purpose, borrow_date, expected_return_date };
  for (const [k, v] of Object.entries(required)) {
    if (!v) return res.status(400).json({ code: 400, message: `缺少必填字段: ${k}` });
  }
  if (dayjs(expected_return_date).isBefore(dayjs(borrow_date))) {
    return res.status(400).json({ code: 400, message: '预计归还日期不能早于借用日期' });
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const id = 'o_' + uuidv4().slice(0, 8);
  const orderNo = 'BY' + dayjs().format('YYYYMM') + String(Date.now()).slice(-5);

  const diff = dayjs(expected_return_date).diff(dayjs(), 'day');
  let warning = 'normal', overdue = 0;
  if (diff < 0) { warning = 'overdue'; overdue = 1; }
  else if (diff <= 3) warning = 'warning';

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO borrow_orders (
        id, order_no, applicant, department, instrument_name, instrument_model,
        serial_no, quantity, purpose, borrow_date, expected_return_date,
        status, current_handler_role, current_handler_id, created_by,
        created_at, updated_at, version, is_overdue, warning_level
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id, orderNo, applicant, department, instrument_name, instrument_model,
      serial_no, quantity, purpose, borrow_date, expected_return_date,
      'pending_registrar_submit', 'registrar', req.user.id, req.user.id,
      now, now, overdue, warning
    );

    db.prepare(`
      INSERT INTO processing_records (
        id, order_id, from_status, to_status, action, actor_id, actor_name, actor_role,
        comment, evidence_stage, created_at, version_after
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'r_' + uuidv4().slice(0, 8), id, null, 'pending_registrar_submit', 'submit',
      req.user.id, req.user.name, req.user.role,
      '登记员创建借用单', 'borrow', now, 1
    );
  });
  tx();

  res.json({ code: 0, message: '创建成功', data: getFullOrder(id) });
});

app.post('/api/orders/:id/action', authMiddleware, (req, res) => {
  const { id } = req.params;
  const { action, comment = '', version, exception_reason = '' } = req.body || {};

  const va = validateAll(id, action, { id: req.user.id, role: req.user.role, name: req.user.name }, version);
  if (!va.ok) {
    const payload = {
      code: va.code,
      message: va.message,
      error_type: va.error_type || null,
      evidence_stage: va.evidence_stage || null,
    };
    if (va.error_type === 'overdue_block') {
      payload.missing_items = va.missing_items || null;
      payload.overdue_status = va.overdue_status || null;
    }
    if (va.order) {
      payload.current_status = va.order.status;
      payload.current_version = va.order.version;
      payload.order_no = va.order.order_no;
    }
    return res.status(va.code || 422).json(payload);
  }

  const { order, next } = va;
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const newVersion = order.version + 1;

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE borrow_orders
      SET status = ?, current_handler_role = ?, current_handler_id = ?,
          updated_at = ?, version = ?, overdue_reason = COALESCE(?, overdue_reason)
      WHERE id = ? AND version = ?
    `).run(
      next.to,
      next.handler || null,
      next.handler ? (
        next.handler === 'registrar' ? (order.created_by) : null
      ) : null,
      now, newVersion,
      action === 'verify_fail' || action === 'review_fail' || action === 'reject_archive'
        ? (exception_reason || comment || null) : null,
      id, order.version
    );

    const stageMap = {
      submit: 'borrow', resubmit: 'borrow',
      verify_pass: 'borrow', verify_fail: 'borrow',
      correct: 'borrow',
      review_pass: 'borrow', review_fail: 'borrow',
      submit_usage: 'usage',
      submit_return: 'return',
      archive: 'return', reject_archive: 'return',
    };

    db.prepare(`
      INSERT INTO processing_records (
        id, order_id, from_status, to_status, action, actor_id, actor_name, actor_role,
        comment, evidence_stage, exception_reason, created_at, version_after
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'r_' + uuidv4().slice(0, 8), id, order.status, next.to, action,
      req.user.id, req.user.name, req.user.role,
      comment, stageMap[action] || null,
      exception_reason || null, now, newVersion
    );
  });
  tx();

  const full = getFullOrder(id);
  const finalData = {
    order: full.order,
    attachments: full.attachments || [],
    records: (full.records || []).map(r => ({
      id: r.id,
      order_id: r.order_id,
      from_status: r.from_status || null,
      to_status: r.to_status,
      action: r.action,
      action_name: r.action_name || ACTION_NAMES[r.action] || r.action,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      actor_role: r.actor_role,
      actor_role_name: r.actor_role_name || ROLE_NAMES[r.actor_role] || r.actor_role,
      comment: r.comment || null,
      evidence_stage: r.evidence_stage || null,
      exception_reason: r.exception_reason || null,
      created_at: r.created_at,
      version_after: Number(r.version_after || 0),
      actor_department: r.actor_department || undefined,
    })),
    notes: (full.notes || []).map(n => ({
      id: n.id,
      order_id: n.order_id,
      note: n.note,
      tag: n.tag || null,
      exception_reason: n.exception_reason || null,
      created_by: n.created_by,
      created_at: n.created_at,
      created_name: n.created_name || undefined,
      created_role: n.created_role || undefined,
    })),
    creator: full.creator || undefined,
    can_actions: computeAllowedActions(full.order, req.user),
    view_role: req.user.role,
    overdue_status: {
      has_attachment: !!(full.overdue_status && full.overdue_status.has_attachment),
      has_reminder_note: !!(full.overdue_status && full.overdue_status.has_reminder_note),
      fixed: !!(full.overdue_status && full.overdue_status.fixed),
    },
  };

  res.json({
    code: 0,
    message: `动作[${ACTION_NAMES[action] || action}]执行成功`,
    data: finalData,
  });
});

app.post('/api/orders/batch-action', authMiddleware, (req, res) => {
  const { ids = [], action, comment = '' } = req.body || {};
  if (!ids || ids.length === 0) {
    return res.status(400).json({ code: 400, message: '请选择要批量处理的单据' });
  }

  const results = [];

  for (const item of ids) {
    const id = typeof item === 'object' ? item.id : item;
    const version = typeof item === 'object' ? item.version : undefined;

    try {
      const va = validateAll(id, action, { id: req.user.id, role: req.user.role, name: req.user.name }, version);
      if (!va.ok) {
        const failItem = {
          id,
          success: false,
          order_no: va.order ? va.order.order_no : (id + '?'),
          reason: va.message,
          error_type: va.error_type || null,
          evidence_stage: va.evidence_stage || null,
        };
        if (va.error_type === 'overdue_block') {
          failItem.missing_items = va.missing_items || null;
          failItem.overdue_status = va.overdue_status || null;
        }
        if (va.order) {
          failItem.current_status = va.order.status;
          failItem.current_version = va.order.version;
          failItem.current_warning = va.order.warning_level;
        }
        results.push(failItem);
        continue;
      }

      const { order, next } = va;
      const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
      const newVersion = order.version + 1;

      const tx = db.transaction(() => {
        db.prepare(`
          UPDATE borrow_orders
          SET status = ?, current_handler_role = ?, current_handler_id = ?,
              updated_at = ?, version = ?
          WHERE id = ? AND version = ?
        `).run(
          next.to, next.handler || null,
          next.handler === 'registrar' ? order.created_by : null,
          now, newVersion, id, order.version
        );

        const stageMap = {
          submit: 'borrow', resubmit: 'borrow',
          verify_pass: 'borrow', verify_fail: 'borrow',
          correct: 'borrow',
          review_pass: 'borrow', review_fail: 'borrow',
          submit_usage: 'usage',
          submit_return: 'return',
          archive: 'return', reject_archive: 'return',
        };

        db.prepare(`
          INSERT INTO processing_records (
            id, order_id, from_status, to_status, action, actor_id, actor_name, actor_role,
            comment, evidence_stage, exception_reason, created_at, version_after
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          'r_' + uuidv4().slice(0, 8), id, order.status, next.to, action,
          req.user.id, req.user.name, req.user.role,
          comment || '批量处理', stageMap[action] || null,
          (action === 'verify_fail' || action === 'review_fail' || action === 'reject_archive')
            ? (comment || '批量退回') : null,
          now, newVersion
        );
      });
      tx();

      results.push({
        id, order_no: order.order_no,
        success: true,
        new_status: next.to,
        new_version: newVersion,
        reason: `${ACTION_NAMES[action] || action}成功，状态更新为[${STATUS_NAMES[next.to]}]（v${order.version}→v${newVersion}）`,
      });
    } catch (e) {
      results.push({
        id, success: false,
        order_no: id,
        reason: `系统异常: ${e.message}`,
        error_type: 'system_error',
        evidence_stage: null,
        current_status: null,
        current_version: null,
        current_warning: null,
      });
    }
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = results.length - successCount;

  res.json({
    code: 0,
    message: `批量处理完成：成功${successCount}条，失败${failCount}条`,
    data: {
      total: results.length,
      success: successCount,
      failed: failCount,
      results,
    },
  });
});

function updateOverdueFixed(orderId) {
  const fixed = checkOverdueFixed(orderId);
  db.prepare('UPDATE borrow_orders SET overdue_fixed = ?, updated_at = ? WHERE id = ?').run(
    fixed.fixed ? 1 : 0,
    dayjs().format('YYYY-MM-DD HH:mm:ss'),
    orderId
  );
  return fixed;
}

app.post('/api/orders/:id/attachments', authMiddleware, (req, res) => {
  const { id } = req.params;
  const { stage, file_name, file_content_base64, note = '' } = req.body || {};
  if (!stage || !file_name) {
    return res.status(400).json({ code: 400, message: 'stage和file_name必填' });
  }
  if (!['borrow', 'usage', 'return', 'overdue'].includes(stage)) {
    return res.status(400).json({ code: 400, message: 'stage必须是borrow/usage/return/overdue' });
  }

  const order = db.prepare('SELECT id, status, created_by FROM borrow_orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });

  if (stage === 'borrow' && req.user.role !== 'registrar' && order.created_by !== req.user.id) {
    return res.status(403).json({ code: 403, message: '仅登记员可上传借用阶段附件' });
  }
  if (stage === 'usage' && req.user.role !== 'registrar') {
    return res.status(403).json({ code: 403, message: '仅登记员可上传使用阶段附件' });
  }
  if (stage === 'return' && req.user.role !== 'auditor') {
    return res.status(403).json({ code: 403, message: '仅审核主管可上传归还验收附件' });
  }
  if (stage === 'overdue' && !['auditor', 'reviewer'].includes(req.user.role)) {
    return res.status(403).json({ code: 403, message: '仅审核主管或复核负责人可上传逾期说明附件' });
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const fileUrl = file_content_base64
    ? `data:application/octet-stream;base64,${file_content_base64}`
    : `/static/uploads/${Date.now()}_${file_name}`;

  const attachId = 'a_' + uuidv4().slice(0, 8);
  db.prepare(`
    INSERT INTO attachments (id, order_id, stage, file_name, file_type, file_url, uploaded_by, uploaded_at, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(attachId, id, stage, file_name, 'application/pdf', fileUrl, req.user.id, now, note);

  if (stage === 'overdue') {
    updateOverdueFixed(id);
  }

  const attach = db.prepare('SELECT * FROM attachments WHERE id = ?').get(attachId);
  res.json({ code: 0, message: '附件上传成功', data: attach });
});

app.delete('/api/attachments/:id', authMiddleware, (req, res) => {
  const attach = db.prepare('SELECT * FROM attachments WHERE id = ?').get(req.params.id);
  if (!attach) return res.status(404).json({ code: 404, message: '附件不存在' });
  if (attach.uploaded_by !== req.user.id) {
    return res.status(403).json({ code: 403, message: '仅上传者可删除附件' });
  }
  const order = db.prepare('SELECT status FROM borrow_orders WHERE id = ?').get(attach.order_id);
  if (order && ['archived', 'verify_completed'].includes(order.status)) {
    return res.status(409).json({ code: 409, message: '单据已完成，附件不可删除' });
  }
  db.prepare('DELETE FROM attachments WHERE id = ?').run(req.params.id);
  if (attach.stage === 'overdue') {
    updateOverdueFixed(attach.order_id);
  }
  res.json({ code: 0, message: '附件已删除' });
});

app.post('/api/orders/:id/notes', authMiddleware, (req, res) => {
  const { id } = req.params;
  const { content, note, tag, exception_reason } = req.body || {};
  const text = content || note;
  if (!text) return res.status(400).json({ code: 400, message: '备注内容必填' });
  const order = db.prepare('SELECT id FROM borrow_orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });

  const noteId = 'n_' + uuidv4().slice(0, 8);
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  db.prepare(`
    INSERT INTO audit_notes (id, order_id, note, tag, exception_reason, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(noteId, id, text, tag || null, exception_reason || null, req.user.id, now);

  if (tag === 'overdue_reminder') {
    updateOverdueFixed(id);
  }

  res.json({ code: 0, message: '备注已添加', data: { id: noteId } });
});

app.use((req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在: ' + req.method + ' ' + req.originalUrl });
});

app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({ code: 500, message: '服务器内部错误', detail: err.message });
});

app.listen(PORT, () => {
  console.log('\n🚀 高校实验室-月底集中处理仪器借用单系统');
  console.log(`📡 后端服务已启动: http://localhost:${PORT}`);
  console.log(`🌐 前端白名单: ${FRONTEND_URL}`);
  console.log(`💾 数据库文件: ${path.resolve(DATA_DIR, 'lab-borrow.db')}`);
  console.log(`\n👤 演示账号:`);
  console.log(`   登记员 registrar / 123456`);
  console.log(`   审核员 auditor / 123456`);
  console.log(`   复核员 reviewer / 123456`);
});

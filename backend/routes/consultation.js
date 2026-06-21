const Router = require('koa-router');
const dayjs = require('dayjs');
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = new Router({ prefix: '/api/consultation' });

const STATUS_MAP = {
  pending: '待接单',
  accepted: '已接单',
  verified: '核验通过',
  passed: '验收通过',
  rejected: '已驳回'
};

const BUSINESS_LINE_MAP = {
  registration: '会诊申请单登记',
  verification: '过程核验',
  archiving: '复核归档'
};

const PRIORITY_MAP = {
  normal: '普通',
  urgent: '紧急',
  emergency: '急会诊'
};

const ROLE_ALLOWED_VIEW_STATUSES = {
  dept_secretary: null,
  qc_doctor: ['pending', 'accepted'],
  medical_director: ['verified', 'accepted', 'passed']
};

const ROLE_QUEUE_META = {
  dept_secretary: { label: '我发起的', description: '科室秘书本人发起的会诊申请' },
  qc_doctor: { label: '质控处理队列', description: '待接单和已接单的过程核验队列' },
  medical_director: { label: '医务复核队列', description: '核验通过待处理 + 本人处理中 + 已归档的复核队列' }
};

router.use(authMiddleware);

const buildRoleWhere = (user) => {
  const segs = [];
  const params = [];
  if (user.role === 'dept_secretary') {
    segs.push('requester_name = ?');
    params.push(user.name);
  } else if (user.role === 'qc_doctor') {
    segs.push('(status = ? OR (status = ? AND current_handler = ?))');
    params.push('pending', 'accepted', 'qc_doctor');
  } else if (user.role === 'medical_director') {
    segs.push('(status IN (?, ?) OR (status = ? AND current_handler = ?))');
    params.push('verified', 'passed', 'accepted', 'medical_director');
  }
  return { segs, params };
};

router.get('/queue-meta', async (ctx) => {
  const user = ctx.state.user;
  ctx.body = {
    code: 200,
    data: {
      role: user.role,
      role_label: ROLE_QUEUE_META[user.role]?.label || '',
      role_description: ROLE_QUEUE_META[user.role]?.description || ''
    }
  };
});

router.get('/list', async (ctx) => {
  const user = ctx.state.user;
  const {
    page = 1,
    pageSize = 10,
    status,
    priority,
    handler,
    deadline_from,
    deadline_to,
    businessLine,
    keyword
  } = ctx.query;

  const { segs: roleSegs, params: roleParams } = buildRoleWhere(user);
  let sql = 'SELECT * FROM consultation_forms WHERE 1=1';
  const params = [];
  if (roleSegs.length) {
    sql += ' AND (' + roleSegs.join(' AND ') + ')';
    params.push(...roleParams);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (priority) {
    sql += ' AND priority = ?';
    params.push(priority);
  }
  if (handler) {
    sql += ' AND requester_name = ?';
    params.push(handler);
  }
  if (deadline_from) {
    sql += ' AND deadline >= ?';
    params.push(deadline_from);
  }
  if (deadline_to) {
    sql += ' AND deadline <= ?';
    params.push(deadline_to + ' 23:59:59');
  }
  if (businessLine) {
    sql += ' AND business_line = ?';
    params.push(businessLine);
  }
  if (keyword) {
    sql += ' AND (form_no LIKE ? OR patient_name LIKE ? OR from_department LIKE ? OR to_department LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }

  sql += ' ORDER BY CASE priority WHEN "emergency" THEN 1 WHEN "urgent" THEN 2 ELSE 3 END, deadline ASC, created_at DESC';

  const offset = (Number(page) - 1) * Number(pageSize);
  const countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as total');
  const { total } = db.prepare(countSql).get(...params);

  const listSql = sql + ' LIMIT ? OFFSET ?';
  const list = db.prepare(listSql).all(...params, Number(pageSize), offset);

  const canQuickActionFn = (form) => getAvailableActions(user, form).length > 0;

  const formattedList = list.map(item => ({
    ...item,
    status_text: STATUS_MAP[item.status] || item.status,
    business_line_text: BUSINESS_LINE_MAP[item.business_line] || item.business_line,
    priority_text: PRIORITY_MAP[item.priority] || item.priority,
    evidence_files: item.evidence_files ? JSON.parse(item.evidence_files) : [],
    available_actions: getAvailableActions(user, item),
    can_quick_action: canQuickActionFn(item)
  }));

  ctx.body = {
    code: 200,
    data: {
      list: formattedList,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
      queue_label: ROLE_QUEUE_META[user.role]?.label || '',
      role: user.role
    }
  };
});

router.get('/statistics', async (ctx) => {
  const user = ctx.state.user;
  const { segs: roleSegs, params: roleParams } = buildRoleWhere(user);
  let whereClause = 'WHERE 1=1';
  const params = [];
  if (roleSegs.length) {
    whereClause += ' AND (' + roleSegs.join(' AND ') + ')';
    params.push(...roleParams);
  }

  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) as accepted,
      SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) as verified,
      SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected,
      SUM(CASE WHEN priority = 'emergency' THEN 1 ELSE 0 END) as emergency,
      SUM(CASE WHEN priority = 'urgent' THEN 1 ELSE 0 END) as urgent,
      SUM(CASE WHEN exception_reason IS NOT NULL AND exception_reason != '' THEN 1 ELSE 0 END) as exception_count
    FROM consultation_forms
    ${whereClause}
  `).get(...params);

  const lineStats = db.prepare(`
    SELECT business_line, COUNT(*) as count
    FROM consultation_forms
    ${whereClause}
    GROUP BY business_line
  `).all(...params);

  ctx.body = {
    code: 200,
    data: {
      total: stats.total || 0,
      pending: stats.pending || 0,
      accepted: stats.accepted || 0,
      verified: stats.verified || 0,
      passed: stats.passed || 0,
      rejected: stats.rejected || 0,
      emergency: stats.emergency || 0,
      urgent: stats.urgent || 0,
      exception_count: stats.exception_count || 0,
      byBusinessLine: lineStats.map(s => ({
        key: s.business_line,
        label: BUSINESS_LINE_MAP[s.business_line] || s.business_line,
        count: s.count
      })),
      queue_label: ROLE_QUEUE_META[user.role]?.label || ''
    }
  };
});

router.get('/detail/:id', async (ctx) => {
  const user = ctx.state.user;
  const { id } = ctx.params;
  const form = db.prepare('SELECT * FROM consultation_forms WHERE id = ?').get(id);
  if (!form) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '会诊申请单不存在' };
    return;
  }

  if (user.role === 'dept_secretary' && form.requester_name !== user.name) {
    ctx.status = 403;
    ctx.body = { code: 403, message: '无权查看该申请单（仅本人发起可见）' };
    return;
  }
  const allowedStatuses = ROLE_ALLOWED_VIEW_STATUSES[user.role];
  if (allowedStatuses && !allowedStatuses.includes(form.status)) {
    ctx.status = 403;
    ctx.body = { code: 403, message: `当前角色无权查看状态为「${STATUS_MAP[form.status] || form.status}」的单据` };
    return;
  }
  if (user.role === 'medical_director' && form.status === 'accepted' && form.current_handler !== 'medical_director') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '医务部主任仅可查看本人处理中的已接单单据' };
    return;
  }
  if (user.role === 'qc_doctor' && form.status === 'accepted' && form.current_handler !== 'qc_doctor') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '质控医生仅可查看本人处理中的已接单单据' };
    return;
  }

  const supplementary = db.prepare(
    'SELECT * FROM supplementary_records WHERE form_id = ? ORDER BY created_at DESC'
  ).all(id);

  const logs = db.prepare(
    'SELECT * FROM operation_logs WHERE form_id = ? ORDER BY created_at DESC'
  ).all(id);

  ctx.body = {
    code: 200,
    data: {
      ...form,
      status_text: STATUS_MAP[form.status],
      business_line_text: BUSINESS_LINE_MAP[form.business_line],
      priority_text: PRIORITY_MAP[form.priority],
      evidence_files: form.evidence_files ? JSON.parse(form.evidence_files) : [],
      supplementary_records: supplementary,
      operation_logs: logs,
      available_actions: getAvailableActions(user, form)
    }
  };
});

router.post('/create', async (ctx) => {
  const user = ctx.state.user;
  if (user.role !== 'dept_secretary') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '只有科室秘书可以发起会诊申请' };
    return;
  }
  const body = ctx.request.body;

  const formNo = 'HZ' + dayjs().format('YYYYMMDDHHmmss');
  const insert = db.prepare(`
    INSERT INTO consultation_forms (
      form_no, patient_name, patient_gender, patient_age, patient_id_no, patient_bed_no,
      from_department, to_department, consultation_type, priority, deadline,
      chief_complaint, present_illness, past_history, examination, diagnosis, consultation_purpose,
      requester_id, requester_name, business_line, current_handler, current_handler_name,
      exception_reason, evidence_files
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registration', 'qc_doctor', '', ?, ?)
  `);

  const result = insert.run(
    formNo, body.patient_name, body.patient_gender || '', body.patient_age || 0,
    body.patient_id_no || '', body.patient_bed_no || '',
    body.from_department, body.to_department, body.consultation_type, body.priority || 'normal',
    body.deadline || '',
    body.chief_complaint || '', body.present_illness || '', body.past_history || '',
    body.examination || '', body.diagnosis || '', body.consultation_purpose,
    user.id, user.name,
    body.exception_reason || '', JSON.stringify(body.evidence_files || [])
  );

  db.prepare(`
    INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
    VALUES (?, ?, ?, ?, '发起会诊申请', ?, NULL, 'pending')
  `).run(result.lastInsertRowid, user.id, user.name, user.role, `创建会诊申请单 ${formNo}`);

  ctx.body = { code: 200, data: { id: result.lastInsertRowid, form_no: formNo } };
});

function getAvailableActions(user, form) {
  const actions = [];
  if (user.role === 'qc_doctor') {
    if (form.status === 'pending') {
      actions.push({ key: 'accept', label: '接单', next_status: 'accepted', next_status_text: '已接单' });
    }
    if (form.status === 'accepted' && form.current_handler === 'qc_doctor') {
      actions.push({ key: 'verify_pass', label: '核验通过', next_status: 'verified', next_status_text: '核验通过' });
    }
  }
  if (user.role === 'medical_director') {
    if (form.status === 'verified') {
      actions.push({ key: 'accept', label: '接单', next_status: 'accepted', next_status_text: '已接单' });
      actions.push({ key: 'archive_pass', label: '验收通过·复核归档', next_status: 'passed', next_status_text: '验收通过' });
    }
    if (form.status === 'accepted' && form.current_handler === 'medical_director') {
      actions.push({ key: 'archive_pass', label: '验收通过·复核归档', next_status: 'passed', next_status_text: '验收通过' });
    }
  }
  return actions;
}

function applyStatusTransition(form, action, user) {
  const allowed = getAvailableActions(user, form).map(a => a.key);
  if (!allowed.includes(action)) {
    return { ok: false, message: `当前角色在状态「${STATUS_MAP[form.status] || form.status}」下不允许操作「${action}」` };
  }
  let newStatus = form.status;
  let newBusinessLine = form.business_line;
  let newHandler = form.current_handler;
  let newHandlerName = form.current_handler_name || '';
  let actionText = '';

  if (action === 'accept') {
    newStatus = 'accepted';
    newBusinessLine = user.role === 'medical_director' ? 'archiving' : 'verification';
    newHandler = user.role;
    newHandlerName = user.name;
    actionText = user.role === 'medical_director' ? '医务部主任接单' : '质控医生接单';
  } else if (action === 'verify_pass') {
    newStatus = 'verified';
    newBusinessLine = 'archiving';
    newHandler = 'medical_director';
    newHandlerName = '';
    actionText = '核验通过，提交医务部主任复核';
  } else if (action === 'archive_pass') {
    newStatus = 'passed';
    newBusinessLine = 'archiving';
    newHandler = '';
    newHandlerName = user.name;
    actionText = '验收通过，复核归档完成';
  }
  return { ok: true, newStatus, newBusinessLine, newHandler, newHandlerName, actionText };
}

router.post('/status/:id', async (ctx) => {
  const user = ctx.state.user;
  const { id } = ctx.params;
  const { action, remark } = ctx.request.body;

  const form = db.prepare('SELECT * FROM consultation_forms WHERE id = ?').get(id);
  if (!form) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '会诊申请单不存在' };
    return;
  }

  const transition = applyStatusTransition(form, action, user);
  if (!transition.ok) {
    ctx.status = 403;
    ctx.body = { code: 403, message: transition.message };
    return;
  }

  const { newStatus, newBusinessLine, newHandler, newHandlerName, actionText } = transition;

  db.prepare(`
    UPDATE consultation_forms
    SET status = ?, business_line = ?, current_handler = ?, current_handler_name = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newStatus, newBusinessLine, newHandler, newHandlerName, id);

  db.prepare(`
    INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, user.id, user.name, user.role, actionText, remark || '', form.status, newStatus);

  ctx.body = {
    code: 200,
    data: {
      status: newStatus,
      status_text: STATUS_MAP[newStatus],
      business_line: newBusinessLine,
      business_line_text: BUSINESS_LINE_MAP[newBusinessLine],
      current_handler: newHandler,
      current_handler_name: newHandlerName
    }
  };
});

router.post('/batch-status', async (ctx) => {
  const user = ctx.state.user;
  const { ids, action, remark } = ctx.request.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    ctx.status = 400;
    ctx.body = { code: 400, message: 'ids 必须是非空数组' };
    return;
  }
  if (ids.length > 100) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '单次批量操作不能超过 100 条' };
    return;
  }

  const placeholders = ids.map(() => '?').join(',');
  const forms = db.prepare(`SELECT * FROM consultation_forms WHERE id IN (${placeholders})`).all(...ids);
  const idSet = new Set(ids);
  const notFoundIds = ids.filter(id => !forms.find(f => f.id === id));

  const updateStmt = db.prepare(`
    UPDATE consultation_forms
    SET status = ?, business_line = ?, current_handler = ?, current_handler_name = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);
  const logStmt = db.prepare(`
    INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const success = [];
  const failed = [];

  const tx = db.transaction(() => {
    for (const form of forms) {
      if (user.role === 'dept_secretary' && form.requester_name !== user.name) {
        failed.push({ id: form.id, form_no: form.form_no, reason: '无权操作非本人发起的单据' });
        continue;
      }
      const transition = applyStatusTransition(form, action, user);
      if (!transition.ok) {
        failed.push({ id: form.id, form_no: form.form_no, reason: transition.message });
        continue;
      }
      const { newStatus, newBusinessLine, newHandler, newHandlerName, actionText } = transition;
      updateStmt.run(newStatus, newBusinessLine, newHandler, newHandlerName, form.id);
      logStmt.run(form.id, user.id, user.name, user.role, `[批量]${actionText}`, remark || '', form.status, newStatus);
      success.push({
        id: form.id, form_no: form.form_no,
        from_status: form.status, from_status_text: STATUS_MAP[form.status],
        to_status: newStatus, to_status_text: STATUS_MAP[newStatus]
      });
    }
    for (const id of notFoundIds) {
      failed.push({ id, reason: '单据不存在' });
    }
  });

  try {
    tx();
  } catch (err) {
    ctx.status = 500;
    ctx.body = { code: 500, message: '批量操作失败：' + err.message };
    return;
  }

  ctx.body = {
    code: 200,
    data: {
      action,
      total: ids.length,
      success_count: success.length,
      failed_count: failed.length,
      success,
      failed
    }
  };
});

router.post('/edit/:id', async (ctx) => {
  const user = ctx.state.user;
  const { id } = ctx.params;
  const body = ctx.request.body;

  const form = db.prepare('SELECT * FROM consultation_forms WHERE id = ?').get(id);
  if (!form) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '会诊申请单不存在' };
    return;
  }
  if (form.status === 'passed') {
    ctx.status = 400;
    ctx.body = { code: 400, message: '已归档的单据不允许编辑' };
    return;
  }
  if (user.role === 'dept_secretary') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '科室秘书无权补录/修改，仅质控医生或医务部主任可操作' };
    return;
  }
  if (user.role === 'qc_doctor' && form.current_handler !== 'qc_doctor') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '质控医生仅可补录本人处理中的单据' };
    return;
  }
  if (user.role === 'medical_director' && form.current_handler !== 'medical_director') {
    ctx.status = 403;
    ctx.body = { code: 403, message: '医务部主任仅可补录本人处理中的单据' };
    return;
  }

  const editableFields = [
    'schedule_date', 'schedule_doctor', 'schedule_place',
    'result_conclusion', 'result_opinion', 'result_doctor', 'result_date',
    'exception_reason'
  ];

  const updateFields = [];
  const updateValues = [];
  const supplementaryInserts = [];

  for (const field of editableFields) {
    if (body[field] !== undefined) {
      const originalValue = form[field] || '';
      const newValue = String(body[field]);
      if (originalValue !== newValue) {
        updateFields.push(`${field} = ?`);
        updateValues.push(newValue);
        supplementaryInserts.push({
          field,
          originalValue,
          supplementaryValue: newValue
        });
      }
    }
  }

  if (updateFields.length > 0) {
    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    const sql = `UPDATE consultation_forms SET ${updateFields.join(', ')} WHERE id = ?`;
    db.prepare(sql).run(...updateValues, id);

    const insertSupp = db.prepare(`
      INSERT INTO supplementary_records (form_id, field_name, original_value, supplementary_value, operator_id, operator_name, operator_role, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    supplementaryInserts.forEach(s => {
      insertSupp.run(
        id, s.field, s.originalValue, s.supplementaryValue,
        user.id, user.name, user.role, '补录/编辑修改（保留原值不覆盖）'
      );
    });

    db.prepare(`
      INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
      VALUES (?, ?, ?, ?, '补录/编辑信息', ?, ?, ?)
    `).run(
      id, user.id, user.name, user.role,
      `修改字段: ${supplementaryInserts.map(s => s.field).join(', ')}（原值保留，新增补录记录）`,
      form.status, form.status
    );
  }

  ctx.body = {
    code: 200,
    data: {
      message: '更新成功，原值已保留到补录记录表',
      changed_count: supplementaryInserts.length
    }
  };
});

router.get('/departments', async (ctx) => {
  const list = db.prepare('SELECT * FROM departments ORDER BY name').all();
  ctx.body = { code: 200, data: list };
});

router.get('/handlers', async (ctx) => {
  const list = db.prepare(`
    SELECT DISTINCT requester_name as name
    FROM consultation_forms
    WHERE requester_name IS NOT NULL AND requester_name != ''
    ORDER BY requester_name
  `).all();
  ctx.body = { code: 200, data: list };
});

router.get('/logs/:id', async (ctx) => {
  const { id } = ctx.params;
  const logs = db.prepare(
    'SELECT * FROM operation_logs WHERE form_id = ? ORDER BY created_at DESC'
  ).all(id);
  ctx.body = { code: 200, data: logs };
});

module.exports = router;

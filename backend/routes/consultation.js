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

router.use(authMiddleware);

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

  let sql = 'SELECT * FROM consultation_forms WHERE 1=1';
  const params = [];

  if (user.role === 'dept_secretary') {
    sql += ' AND requester_name = ?';
    params.push(user.name);
  } else if (user.role === 'qc_doctor') {
    sql += ' AND (status IN (?) OR current_handler = ?)';
    params.push(['pending', 'accepted']);
    params.push('qc_doctor');
  } else if (user.role === 'medical_director') {
    sql += ' AND (status IN (?) OR current_handler = ?)';
    params.push(['verified', 'passed']);
    params.push('medical_director');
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

  const formattedList = list.map(item => ({
    ...item,
    status_text: STATUS_MAP[item.status] || item.status,
    business_line_text: BUSINESS_LINE_MAP[item.business_line] || item.business_line,
    priority_text: PRIORITY_MAP[item.priority] || item.priority,
    evidence_files: item.evidence_files ? JSON.parse(item.evidence_files) : []
  }));

  ctx.body = {
    code: 200,
    data: {
      list: formattedList,
      total,
      page: Number(page),
      pageSize: Number(pageSize)
    }
  };
});

router.get('/statistics', async (ctx) => {
  const user = ctx.state.user;
  let whereClause = 'WHERE 1=1';
  const params = [];

  if (user.role === 'dept_secretary') {
    whereClause += ' AND requester_name = ?';
    params.push(user.name);
  } else if (user.role === 'qc_doctor') {
    whereClause += ' AND current_handler = ?';
    params.push('qc_doctor');
  } else if (user.role === 'medical_director') {
    whereClause += ' AND current_handler = ?';
    params.push('medical_director');
  }

  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) as accepted,
      SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) as verified,
      SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed,
      SUM(CASE WHEN priority = 'emergency' THEN 1 ELSE 0 END) as emergency,
      SUM(CASE WHEN priority = 'urgent' THEN 1 ELSE 0 END) as urgent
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
      emergency: stats.emergency || 0,
      urgent: stats.urgent || 0,
      byBusinessLine: lineStats.map(s => ({
        key: s.business_line,
        label: BUSINESS_LINE_MAP[s.business_line] || s.business_line,
        count: s.count
      }))
    }
  };
});

router.get('/detail/:id', async (ctx) => {
  const { id } = ctx.params;
  const form = db.prepare('SELECT * FROM consultation_forms WHERE id = ?').get(id);
  if (!form) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '会诊申请单不存在' };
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
      operation_logs: logs
    }
  };
});

router.post('/create', async (ctx) => {
  const user = ctx.state.user;
  const body = ctx.request.body;

  const formNo = 'HZ' + dayjs().format('YYYYMMDDHHmmss');
  const insert = db.prepare(`
    INSERT INTO consultation_forms (
      form_no, patient_name, patient_gender, patient_age, patient_id_no, patient_bed_no,
      from_department, to_department, consultation_type, priority, deadline,
      chief_complaint, present_illness, past_history, examination, diagnosis, consultation_purpose,
      requester_id, requester_name, business_line, current_handler, exception_reason, evidence_files
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registration', 'qc_doctor', ?, ?)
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

  let newStatus = form.status;
  let newBusinessLine = form.business_line;
  let newHandler = form.current_handler;
  let actionText = '';

  if (action === 'accept') {
    if (user.role !== 'qc_doctor' && user.role !== 'medical_director') {
      ctx.status = 403;
      ctx.body = { code: 403, message: '只有质控医生或医务部主任可以接单' };
      return;
    }
    newStatus = 'accepted';
    newBusinessLine = 'verification';
    newHandler = user.role;
    actionText = '接单处理';
  } else if (action === 'verify_pass') {
    if (user.role !== 'qc_doctor') {
      ctx.status = 403;
      ctx.body = { code: 403, message: '只有质控医生可以核验通过' };
      return;
    }
    newStatus = 'verified';
    newBusinessLine = 'archiving';
    newHandler = 'medical_director';
    actionText = '核验通过，提交复核';
  } else if (action === 'archive_pass') {
    if (user.role !== 'medical_director') {
      ctx.status = 403;
      ctx.body = { code: 403, message: '只有医务部主任可以复核归档' };
      return;
    }
    newStatus = 'passed';
    newBusinessLine = 'archiving';
    newHandler = '';
    actionText = '复核通过，归档完成';
  } else if (action === 'reject') {
    newStatus = 'rejected';
    actionText = '驳回';
  } else {
    ctx.status = 400;
    ctx.body = { code: 400, message: '未知操作' };
    return;
  }

  db.prepare(`
    UPDATE consultation_forms
    SET status = ?, business_line = ?, current_handler = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newStatus, newBusinessLine, newHandler, id);

  db.prepare(`
    INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, user.id, user.name, user.role, actionText, remark || '', form.status, newStatus);

  ctx.body = { code: 200, data: { status: newStatus, status_text: STATUS_MAP[newStatus] } };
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
      if (originalValue !== String(body[field])) {
        updateFields.push(`${field} = ?`);
        updateValues.push(body[field]);
        supplementaryInserts.push({
          field,
          originalValue,
          supplementaryValue: body[field]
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
        user.id, user.name, user.role, '移动补录/编辑修改'
      );
    });

    db.prepare(`
      INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
      VALUES (?, ?, ?, ?, '补录/编辑信息', ?, ?, ?)
    `).run(
      id, user.id, user.name, user.role,
      `修改字段: ${supplementaryInserts.map(s => s.field).join(', ')}`,
      form.status, form.status
    );
  }

  ctx.body = { code: 200, data: { message: '更新成功' } };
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

const express = require('express');
const db = require('../database/db');
const { authenticateToken, requireRoles, requireQueueRoles, requirePureAuditor, requireQueueRole, canViewAppointment, canOperateAppointment, canAssign, canAdvanceStageCheck, canBatchAdvanceCheck, canConfirmCustomerCheck, canConfirmDealCheck } = require('../middleware/auth');
const { updateWarningMiddleware, calculateWarningLevel } = require('../middleware/warning');

const router = express.Router();

const ROLE_NAMES = {
  registrar: '看车预约登记员',
  auditor: '看车预约审核主管',
  reviewer: '二手车交易平台复核负责人'
};

const QUEUE_ROLE_NAMES = {
  car_consultant: '车源顾问',
  appraiser: '评估师',
  store_manager: '门店经理'
};

function getUserRoleName(user) {
  if (user.queue_role) {
    return QUEUE_ROLE_NAMES[user.queue_role] || ROLE_NAMES[user.role] || user.role;
  }
  return ROLE_NAMES[user.role] || user.role;
}

function addProcessingRecord(appointmentId, action, fromStatus, toStatus, fromStage, toStage, operator, remark, appointment) {
  let fullRemark = remark || '';
  if (appointment && appointment.queue_owner_role) {
    const queueName = QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role;
    fullRemark += ` | 责任队列：${queueName}`;
  }
  db.run(`
    INSERT INTO processing_records (
      appointment_id, action, from_status, to_status, from_stage, to_stage,
      operator_id, operator_role, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [appointmentId, action, fromStatus, toStatus, fromStage, toStage, operator.id, getUserRoleName(operator), fullRemark]);
}

function generateAppointmentNo() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `AP${year}${month}`;
  const result = db.get('SELECT MAX(appointment_no) as max_no FROM appointments WHERE appointment_no LIKE ?', [prefix + '%']);
  let seq = 1;
  if (result && result.max_no) {
    seq = parseInt(result.max_no.slice(-3)) + 1;
  }
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

router.use(authenticateToken);
router.use(updateWarningMiddleware);

router.get('/', (req, res) => {
  const { status, stage, queue_owner_role, warning_level, keyword } = req.query;
  const user = req.user;

  let whereClauses = [];
  let params = [];

  if (user.role === 'registrar') {
    whereClauses.push("(registrar_id = ? OR status = '待派发')");
    params.push(user.id);
  } else if (user.role === 'auditor') {
    if (user.queue_role) {
      whereClauses.push('(queue_owner_role = ? OR auditor_id = ? OR current_handler_id = ?)');
      params.push(user.queue_role, user.id, user.id);
    } else {
      whereClauses.push("status != '已关闭'");
    }
  } else if (user.role === 'reviewer') {
    whereClauses.push("(stage = '成交跟进' OR status = '已关闭')");
  }

  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }
  if (stage) {
    whereClauses.push('stage = ?');
    params.push(stage);
  }
  if (queue_owner_role) {
    whereClauses.push('queue_owner_role = ?');
    params.push(queue_owner_role);
  }
  if (warning_level) {
    whereClauses.push('warning_level = ?');
    params.push(warning_level);
  }
  if (keyword) {
    whereClauses.push('(appointment_no LIKE ? OR customer_name LIKE ? OR car_model LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const appointments = db.all(`
    SELECT a.*,
           r.name as registrar_name,
           au.name as auditor_name,
           rv.name as reviewer_name,
           ch.name as handler_name,
           (SELECT COUNT(*) FROM attachments WHERE appointment_id = a.id) as attachment_count,
           (SELECT COUNT(*) FROM exception_reasons WHERE appointment_id = a.id AND resolve_status != '已解决') as exception_count
    FROM appointments a
    LEFT JOIN users r ON a.registrar_id = r.id
    LEFT JOIN users au ON a.auditor_id = au.id
    LEFT JOIN users rv ON a.reviewer_id = rv.id
    LEFT JOIN users ch ON a.current_handler_id = ch.id
    ${whereSql}
    ORDER BY
      CASE warning_level
        WHEN '逾期' THEN 1
        WHEN '临期' THEN 2
        ELSE 3
      END,
      a.due_date ASC,
      a.created_at DESC
  `, params);

  res.json({ appointments });
});

router.get('/my-queue', (req, res) => {
  const user = req.user;
  if (!user.queue_role) {
    return res.json({ appointments: [] });
  }

  const appointments = db.all(`
    SELECT a.*,
           r.name as registrar_name,
           au.name as auditor_name,
           ch.name as handler_name
    FROM appointments a
    LEFT JOIN users r ON a.registrar_id = r.id
    LEFT JOIN users au ON a.auditor_id = au.id
    LEFT JOIN users ch ON a.current_handler_id = ch.id
    WHERE a.queue_owner_role = ? AND a.status = '处理中'
    ORDER BY
      CASE warning_level
        WHEN '逾期' THEN 1
        WHEN '临期' THEN 2
        ELSE 3
      END,
      a.due_date ASC
  `, [user.queue_role]);

  res.json({ appointments });
});

router.get('/statistics', (req, res) => {
  const user = req.user;
  let baseWhere = '1=1';
  let params = [];

  if (user.role === 'registrar') {
    baseWhere = 'registrar_id = ?';
    params = [user.id];
  } else if (user.queue_role) {
    baseWhere = 'queue_owner_role = ?';
    params = [user.queue_role];
  }

  const total = db.get(`SELECT COUNT(*) as count FROM appointments WHERE ${baseWhere}`, params).count;
  const pending = db.get(`SELECT COUNT(*) as count FROM appointments WHERE ${baseWhere} AND status = '待派发'`, params).count;
  const processing = db.get(`SELECT COUNT(*) as count FROM appointments WHERE ${baseWhere} AND status = '处理中'`, params).count;
  const closed = db.get(`SELECT COUNT(*) as count FROM appointments WHERE ${baseWhere} AND status = '已关闭'`, params).count;
  const overdue = db.get(`SELECT COUNT(*) as count FROM appointments WHERE ${baseWhere} AND warning_level = '逾期'`, params).count;
  const approaching = db.get(`SELECT COUNT(*) as count FROM appointments WHERE ${baseWhere} AND warning_level = '临期'`, params).count;

  res.json({
    statistics: {
      total, pending, processing, closed, overdue, approaching
    }
  });
});

router.get('/:id', (req, res) => {
  const { id } = req.params;

  const appointment = db.get(`
    SELECT a.*,
           r.name as registrar_name,
           au.name as auditor_name,
           rv.name as reviewer_name,
           ch.name as handler_name,
           r.username as registrar_username,
           au.username as auditor_username,
           rv.username as reviewer_username,
           ch.username as handler_username
    FROM appointments a
    LEFT JOIN users r ON a.registrar_id = r.id
    LEFT JOIN users au ON a.auditor_id = au.id
    LEFT JOIN users rv ON a.reviewer_id = rv.id
    LEFT JOIN users ch ON a.current_handler_id = ch.id
    WHERE a.id = ?
  `, [id]);

  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canViewAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权查看此预约单' });
  }

  const attachments = db.all(`
    SELECT att.*, u.name as uploader_name
    FROM attachments att
    LEFT JOIN users u ON att.uploaded_by = u.id
    WHERE att.appointment_id = ?
    ORDER BY att.created_at DESC
  `, [id]);

  const records = db.all(`
    SELECT pr.*, u.name as operator_name
    FROM processing_records pr
    LEFT JOIN users u ON pr.operator_id = u.id
    WHERE pr.appointment_id = ?
    ORDER BY pr.created_at DESC
  `, [id]);

  const audits = db.all(`
    SELECT an.*, u.name as creator_name
    FROM audit_notes an
    LEFT JOIN users u ON an.created_by = u.id
    WHERE an.appointment_id = ?
    ORDER BY an.created_at DESC
  `, [id]);

  const exceptions = db.all(`
    SELECT er.*, u.name as reporter_name, h.name as handler_name
    FROM exception_reasons er
    LEFT JOIN users u ON er.reported_by = u.id
    LEFT JOIN users h ON er.handler_id = h.id
    WHERE er.appointment_id = ?
    ORDER BY er.created_at DESC
  `, [id]);

  const timeouts = db.all(`
    SELECT nt.*, u.name as responsible_name
    FROM node_timeouts nt
    LEFT JOIN users u ON nt.responsible_person_id = u.id
    WHERE nt.appointment_id = ?
    ORDER BY nt.created_at DESC
  `, [id]);

  res.json({
    appointment,
    attachments,
    records,
    audits,
    exceptions,
    timeouts
  });
});

router.post('/', requireRoles('registrar'), (req, res) => {
  const { customer_name, customer_phone, car_model, car_vin, car_price, viewing_date, viewing_location, due_date } = req.body;

  if (!customer_name || !customer_phone || !car_model || !viewing_date || !viewing_location || !due_date) {
    return res.status(400).json({ error: '必填字段不能为空' });
  }

  const appointment_no = generateAppointmentNo();
  const warning = calculateWarningLevel(due_date);

  const result = db.run(`
    INSERT INTO appointments (
      appointment_no, customer_name, customer_phone, car_model, car_vin, car_price,
      viewing_date, viewing_location, status, stage, registrar_id,
      queue_owner_role, warning_level, due_date, is_overdue
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    appointment_no, customer_name, customer_phone, car_model, car_vin || null, car_price || null,
    viewing_date, viewing_location, '待派发', '看车预约', req.user.id,
    'car_consultant', warning.level, due_date, warning.isOverdue
  ]);

  const appointmentId = result.lastInsertRowid;

  addProcessingRecord(
    appointmentId, '创建预约单', null, '待派发', null, '看车预约',
    req.user, `客户${customer_name}预约看${car_model}`
  );

  db.run(`
    INSERT INTO node_timeouts (appointment_id, stage, expected_time, responsible_person_id, is_timeout)
    VALUES (?, ?, ?, ?, ?)
  `, [appointmentId, '看车预约', due_date, req.user.id, warning.isOverdue]);

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
  res.status(201).json({ appointment });
});

router.put('/:id/correct', requireRoles('registrar'), (req, res) => {
  const { id } = req.params;
  const { customer_name, customer_phone, car_model, car_vin, car_price, viewing_date, viewing_location, due_date, remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (appointment.status === '已关闭') {
    addProcessingRecord(id, '补正被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, '拒绝原因：已关闭的预约单不能补正', appointment);
    return res.status(400).json({ error: '已关闭的预约单不能补正' });
  }

  if (appointment.registrar_id !== req.user.id) {
    addProcessingRecord(id, '补正被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, '拒绝原因：只能补正自己登记的预约单', appointment);
    return res.status(403).json({ error: '只能补正自己登记的预约单' });
  }

  const oldStatus = appointment.status;
  const oldStage = appointment.stage;
  const warning = due_date ? calculateWarningLevel(due_date) : { level: appointment.warning_level, isOverdue: appointment.is_overdue };

  db.run(`
    UPDATE appointments SET
      customer_name = COALESCE(?, customer_name),
      customer_phone = COALESCE(?, customer_phone),
      car_model = COALESCE(?, car_model),
      car_vin = COALESCE(?, car_vin),
      car_price = COALESCE(?, car_price),
      viewing_date = COALESCE(?, viewing_date),
      viewing_location = COALESCE(?, viewing_location),
      due_date = COALESCE(?, due_date),
      warning_level = ?,
      is_overdue = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    customer_name, customer_phone, car_model, car_vin, car_price,
    viewing_date, viewing_location, due_date,
    warning.level, warning.isOverdue, id
  ]);

  addProcessingRecord(
    id, '补正预约单', oldStatus, oldStatus, oldStage, oldStage,
    req.user, remark || '补正预约单信息', appointment
  );

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.put('/:id/assign', requirePureAuditor, (req, res) => {
  const { id } = req.params;
  const { handler_id, queue_role, remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (appointment.status !== '待派发') {
    addProcessingRecord(id, '派发被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：只有待派发状态才能派发，当前状态为${appointment.status}`, appointment);
    return res.status(400).json({ error: '只有待派发状态的预约单才能派发' });
  }

  const handler = handler_id ? db.get('SELECT * FROM users WHERE id = ?', [handler_id]) : null;
  const targetQueueRole = queue_role || (handler && handler.queue_role) || 'car_consultant';

  let nextStage = '看车预约';
  if (targetQueueRole === 'appraiser') nextStage = '客户确认';
  if (targetQueueRole === 'store_manager') nextStage = '成交跟进';

  db.run(`
    UPDATE appointments SET
      status = '处理中',
      stage = ?,
      auditor_id = ?,
      current_handler_id = ?,
      queue_owner_role = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [nextStage, req.user.id, handler_id || null, targetQueueRole, id]);

  addProcessingRecord(
    id, '派发', '待派发', '处理中', '看车预约', nextStage,
    req.user, remark || `派发给${targetQueueRole === 'car_consultant' ? '车源顾问' : targetQueueRole === 'appraiser' ? '评估师' : '门店经理'}处理`, appointment
  );

  if (handler_id) {
    db.run(`
      INSERT INTO node_timeouts (appointment_id, stage, expected_time, responsible_person_id, is_timeout)
      VALUES (?, ?, ?, ?, 0)
    `, [id, nextStage, appointment.due_date, handler_id]);
  }

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.put('/:id/advance-stage', requirePureAuditor, (req, res) => {
  const { id } = req.params;
  const { next_stage, handler_id, remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (appointment.status !== '处理中') {
    addProcessingRecord(id, '推进被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：只有处理中的预约单才能推进，当前状态为${appointment.status}`, appointment);
    return res.status(400).json({ error: '只有处理中的预约单才能推进阶段' });
  }

  const stages = ['看车预约', '客户确认', '成交跟进'];
  const currentIdx = stages.indexOf(appointment.stage);
  const nextIdx = stages.indexOf(next_stage);

  if (nextIdx <= currentIdx || nextIdx >= stages.length) {
    addProcessingRecord(id, '推进被拒', appointment.status, appointment.status, appointment.stage, next_stage || '未知', req.user, `拒绝原因：阶段推进顺序不正确，无法从${appointment.stage}推进到${next_stage}`, appointment);
    return res.status(400).json({ error: '阶段推进顺序不正确' });
  }

  const queueRoleMap = {
    '客户确认': 'appraiser',
    '成交跟进': 'store_manager'
  };

  const targetQueueRole = queueRoleMap[next_stage] || appointment.queue_owner_role;

  db.run(`
    UPDATE appointments SET
      stage = ?,
      current_handler_id = COALESCE(?, current_handler_id),
      queue_owner_role = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [next_stage, handler_id || null, targetQueueRole, id]);

  addProcessingRecord(
    id, '推进阶段', '处理中', '处理中', appointment.stage, next_stage,
    req.user, remark || `从${appointment.stage}推进到${next_stage}`, appointment
  );

  if (next_stage === '客户确认') {
    db.run("UPDATE appointments SET customer_confirm_status = '确认中' WHERE id = ?", [id]);
  } else if (next_stage === '成交跟进') {
    db.run("UPDATE appointments SET customer_confirm_status = '已确认', deal_followup_status = '进行中' WHERE id = ?", [id]);
  }

  if (handler_id) {
    db.run(`
      INSERT INTO node_timeouts (appointment_id, stage, expected_time, responsible_person_id, is_timeout)
      VALUES (?, ?, ?, ?, 0)
    `, [id, next_stage, appointment.due_date, handler_id]);
  }

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.put('/:id/confirm-customer', (req, res, next) => {
  if (req.user.queue_role === 'appraiser' || (req.user.role === 'auditor' && !req.user.queue_role)) {
    return next();
  }
  return res.status(403).json({ error: '仅评估师或无队列审核主管可操作客户确认' });
}, (req, res) => {
  const { id } = req.params;
  const { confirm_status, remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (appointment.stage !== '客户确认') {
    addProcessingRecord(id, '客户确认被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：当前阶段为${appointment.stage}，非客户确认阶段`, appointment);
    return res.status(400).json({ error: '只有客户确认阶段才能确认客户' });
  }

  if (appointment.queue_owner_role !== req.user.queue_role && req.user.queue_role) {
    addProcessingRecord(id, '客户确认被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：该单据不在当前队列中`, appointment);
    return res.status(403).json({ error: '该预约单不在您的处理队列中' });
  }

  db.run(`
    UPDATE appointments SET
      customer_confirm_status = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [confirm_status || '已确认', id]);

  addProcessingRecord(
    id, '客户确认', '处理中', '处理中', '客户确认', '客户确认',
    req.user, remark || `客户${confirm_status === '已确认' ? '已确认' : '未确认'}看车`, appointment
  );

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.put('/:id/confirm-deal', requireQueueRole('store_manager'), (req, res) => {
  const { id } = req.params;
  const { deal_result, followup_status, remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (appointment.stage !== '成交跟进') {
    addProcessingRecord(id, '成交确认被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：当前阶段为${appointment.stage}，非成交跟进阶段`, appointment);
    return res.status(400).json({ error: '只有成交跟进阶段才能确认成交' });
  }

  if (appointment.queue_owner_role !== 'store_manager') {
    addProcessingRecord(id, '成交确认被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：该单据不在门店经理队列中`, appointment);
    return res.status(403).json({ error: '该预约单不在门店经理处理队列中' });
  }

  db.run(`
    UPDATE appointments SET
      deal_followup_status = COALESCE(?, deal_followup_status),
      deal_result = COALESCE(?, deal_result),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [followup_status, deal_result, id]);

  addProcessingRecord(
    id, '成交跟进确认', '处理中', '处理中', '成交跟进', '成交跟进',
    req.user, remark || `成交跟进：${deal_result || followup_status}`, appointment
  );

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.put('/:id/archive', requireRoles('reviewer'), (req, res) => {
  const { id } = req.params;
  const { remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (appointment.status !== '处理中') {
    addProcessingRecord(id, '归档被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：只有处理中的预约单才能归档，当前状态为${appointment.status}`, appointment);
    return res.status(400).json({ error: '只有处理中的预约单才能归档' });
  }

  if (appointment.stage !== '成交跟进') {
    addProcessingRecord(id, '归档被拒', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `拒绝原因：只有成交跟进阶段才能归档，当前阶段为${appointment.stage}`, appointment);
    return res.status(400).json({ error: '只有成交跟进阶段的预约单才能归档' });
  }

  db.run(`
    UPDATE appointments SET
      status = '已关闭',
      reviewer_id = ?,
      current_handler_id = NULL,
      queue_owner_role = NULL,
      deal_followup_status = '已完成',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [req.user.id, id]);

  addProcessingRecord(
    id, '复核归档', '处理中', '已关闭', '成交跟进', '成交跟进',
    req.user, remark || '资料审核通过，已归档', appointment
  );

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.put('/:id/reject', requireRoles('reviewer'), (req, res) => {
  const { id } = req.params;
  const { reject_reason, remark } = req.body;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  db.run(`
    UPDATE appointments SET
      status = '处理中',
      stage = '看车预约',
      queue_owner_role = 'car_consultant',
      current_handler_id = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [id]);

  addProcessingRecord(
    id, '复核退回', appointment.status, '处理中', appointment.stage, '看车预约',
    req.user, remark || `复核不通过，原因：${reject_reason || '资料不全'}`, appointment
  );

  db.run(`
    INSERT INTO exception_reasons (appointment_id, reason_type, reason_content, reported_by, handler_id, resolve_status)
    VALUES (?, '复核退回', ?, ?, ?, '待处理')
  `, [id, reject_reason || '资料不全', req.user.id, appointment.registrar_id]);

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated });
});

router.post('/batch-advance', requirePureAuditor, (req, res) => {
  const { ids, target_stage, remark } = req.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: '请选择要批量推进的预约单' });
  }

  const results = {
    success: [],
    failed: []
  };

  const stages = ['看车预约', '客户确认', '成交跟进'];
  const targetIdx = stages.indexOf(target_stage);

  if (targetIdx < 0) {
    return res.status(400).json({ error: '目标阶段不正确' });
  }

  db.getDb().transaction(() => {
    ids.forEach(id => {
      try {
        const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
        if (!appointment) {
          results.failed.push({ id, reason: '预约单不存在' });
          addProcessingRecord(id, '批量推进失败', null, null, null, null, req.user, `失败原因：预约单不存在 | 目标阶段：${target_stage}`);
          return;
        }

        if (appointment.status !== '处理中') {
          const reason = '状态不是处理中';
          results.failed.push({ id, appointment_no: appointment.appointment_no, reason });
          addProcessingRecord(id, '批量推进失败', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `失败原因：${reason} | 目标阶段：${target_stage}`, appointment);
          return;
        }

        const currentIdx = stages.indexOf(appointment.stage);

        if (targetIdx <= currentIdx) {
          const reason = `无法从${appointment.stage}回退到${target_stage}`;
          results.failed.push({ id, appointment_no: appointment.appointment_no, reason });
          addProcessingRecord(id, '批量推进失败', appointment.status, appointment.status, appointment.stage, appointment.stage, req.user, `失败原因：${reason}`, appointment);
          return;
        }

        const queueRoleMap = {
          '客户确认': 'appraiser',
          '成交跟进': 'store_manager'
        };

        db.run(`
          UPDATE appointments SET
            stage = ?,
            queue_owner_role = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [target_stage, queueRoleMap[target_stage] || appointment.queue_owner_role, id]);

        addProcessingRecord(
          id, '批量推进', appointment.status, appointment.status, appointment.stage, target_stage,
          req.user, remark || `批量推进从${appointment.stage}到${target_stage}`, appointment
        );

        if (target_stage === '客户确认') {
          db.run("UPDATE appointments SET customer_confirm_status = '确认中' WHERE id = ?", [id]);
        } else if (target_stage === '成交跟进') {
          db.run("UPDATE appointments SET customer_confirm_status = '已确认', deal_followup_status = '进行中' WHERE id = ?", [id]);
        }

        results.success.push({ id, appointment_no: appointment.appointment_no });
      } catch (err) {
        results.failed.push({ id, reason: err.message });
        try {
          addProcessingRecord(id, '批量推进异常', null, null, null, null, req.user, `异常：${err.message}`);
        } catch (e) {
          console.error('记录批量推进异常日志失败:', e);
        }
      }
    });
  })();

  res.json({ results });
});

router.put('/:id/update-warning', (req, res) => {
  const { id } = req.params;
  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  const warning = calculateWarningLevel(appointment.due_date);
  db.run('UPDATE appointments SET warning_level = ?, is_overdue = ? WHERE id = ?', [warning.level, warning.isOverdue, id]);

  if (warning.isOverdue) {
    db.run(`
      UPDATE node_timeouts
      SET is_timeout = 1, timeout_hours = ?
      WHERE appointment_id = ? AND stage = ?
    `, [warning.hours, id, appointment.stage]);
  }

  const updated = db.get('SELECT * FROM appointments WHERE id = ?', [id]);
  res.json({ appointment: updated, warning });
});

module.exports = router;

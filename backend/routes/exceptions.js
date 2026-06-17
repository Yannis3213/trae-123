const express = require('express');
const db = require('../database/db');
const { authenticateToken, canViewAppointment, canOperateAppointment } = require('../middleware/auth');

const QUEUE_ROLE_NAMES = {
  car_consultant: '车源顾问',
  appraiser: '评估师',
  store_manager: '门店经理'
};

const ROLE_NAMES = {
  registrar: '看车预约登记员',
  auditor: '看车预约审核主管',
  reviewer: '二手车交易平台复核负责人'
};

const router = express.Router();

router.use(authenticateToken);

router.get('/', (req, res) => {
  const { status, appointment_id } = req.query;

  let whereClauses = [];
  let params = [];

  if (status) {
    whereClauses.push('er.resolve_status = ?');
    params.push(status);
  }
  if (appointment_id) {
    whereClauses.push('er.appointment_id = ?');
    params.push(appointment_id);
  }

  if (req.user.role !== 'reviewer') {
    if (req.user.queue_role) {
      whereClauses.push('(a.queue_owner_role = ? OR a.current_handler_id = ? OR er.handler_id = ? OR er.reported_by = ?)');
      params.push(req.user.queue_role, req.user.id, req.user.id, req.user.id);
    } else if (req.user.role === 'registrar') {
      whereClauses.push('(a.registrar_id = ? OR er.reported_by = ?)');
      params.push(req.user.id, req.user.id);
    } else if (req.user.role === 'auditor') {
      whereClauses.push('(a.auditor_id = ? OR a.current_handler_id = ? OR er.reported_by = ?)');
      params.push(req.user.id, req.user.id, req.user.id);
    }
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const exceptions = db.all(`
    SELECT er.*,
           a.appointment_no,
           a.customer_name,
           a.car_model,
           a.status,
           u.name as reporter_name,
           h.name as handler_name
    FROM exception_reasons er
    LEFT JOIN appointments a ON er.appointment_id = a.id
    LEFT JOIN users u ON er.reported_by = u.id
    LEFT JOIN users h ON er.handler_id = h.id
    ${whereSql}
    ORDER BY
      CASE er.resolve_status
        WHEN '待处理' THEN 1
        WHEN '处理中' THEN 2
        ELSE 3
      END,
      er.created_at DESC
  `, params);

  res.json({ exceptions });
});

router.get('/appointment/:appointmentId', (req, res) => {
  const { appointmentId } = req.params;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canViewAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权查看此预约单的异常记录' });
  }

  const exceptions = db.all(`
    SELECT er.*, u.name as reporter_name, h.name as handler_name
    FROM exception_reasons er
    LEFT JOIN users u ON er.reported_by = u.id
    LEFT JOIN users h ON er.handler_id = h.id
    WHERE er.appointment_id = ?
    ORDER BY er.created_at DESC
  `, [appointmentId]);

  res.json({ exceptions });
});

router.post('/', (req, res) => {
  const { appointment_id, reason_type, reason_content, handler_id } = req.body;

  if (!appointment_id || !reason_type || !reason_content) {
    return res.status(400).json({ error: '预约单ID、异常类型和异常内容不能为空' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointment_id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canOperateAppointment(req.user, appointment)) {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    const rejectReason = appointment.status === '已关闭' ? '已关闭预约单不能记录异常' : '无权在此预约单记录异常（非本人负责）';
    const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '异常记录被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `拒绝原因：${rejectReason}${queueInfo}`]);
    return res.status(403).json({ error: `您无权在此预约单记录异常（${rejectReason}）` });
  }

  if (appointment.status === '已关闭') {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '异常记录被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `拒绝原因：已关闭预约单不能记录异常${queueInfo}`]);
    return res.status(400).json({ error: '已关闭的预约单不能记录异常' });
  }

  const validTypes = ['客户原因', '内部原因', '资料缺失', '系统问题', '复核退回', '其他'];
  if (!validTypes.includes(reason_type)) {
    return res.status(400).json({ error: '异常类型不正确' });
  }

  const result = db.run(`
    INSERT INTO exception_reasons (
      appointment_id, reason_type, reason_content, reported_by, handler_id, resolve_status
    ) VALUES (?, ?, ?, ?, ?, '待处理')
  `, [appointment_id, reason_type, reason_content, req.user.id, handler_id || null]);

  const exception = db.get(`
    SELECT er.*, u.name as reporter_name, h.name as handler_name
    FROM exception_reasons er
    LEFT JOIN users u ON er.reported_by = u.id
    LEFT JOIN users h ON er.handler_id = h.id
    WHERE er.id = ?
  `, [result.lastInsertRowid]);

  const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
  const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
  db.run(`
    INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
    VALUES (?, '记录异常', ?, ?, ?, ?, ?, ?, ?)
  `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `异常类型：${reason_type}，内容：${reason_content}${queueInfo}`]);

  res.status(201).json({ exception });
});

router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { reason_content, handler_id, resolve_status, resolve_remark } = req.body;

  const exception = db.get('SELECT * FROM exception_reasons WHERE id = ?', [id]);
  if (!exception) {
    return res.status(404).json({ error: '异常记录不存在' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [exception.appointment_id]);

  if (appointment && appointment.status === '已关闭') {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '异常更新被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, '拒绝原因：已关闭预约单的异常不能更新']);
    return res.status(400).json({ error: '已关闭预约单的异常不能更新' });
  }

  const isReporter = exception.reported_by === req.user.id;
  const isHandler = exception.handler_id === req.user.id;
  const isPureAuditor = req.user.role === 'auditor' && !req.user.queue_role;
  const isReviewer = req.user.role === 'reviewer';

  if (!isReporter && !isHandler && !isPureAuditor && !isReviewer) {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '异常更新被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, '拒绝原因：只能更新自己报告或自己处理的异常']);
    return res.status(403).json({ error: '您无权更新此异常记录（仅报告人、处理人、审核主管、复核负责人可更新）' });
  }

  if (resolve_status === '已解决') {
    db.run(`
      UPDATE exception_reasons SET
        reason_content = COALESCE(?, reason_content),
        handler_id = COALESCE(?, handler_id),
        resolve_status = ?,
        resolved_at = CURRENT_TIMESTAMP,
        resolve_remark = COALESCE(?, resolve_remark)
      WHERE id = ?
    `, [reason_content, handler_id, resolve_status, resolve_remark, id]);
  } else {
    db.run(`
      UPDATE exception_reasons SET
        reason_content = COALESCE(?, reason_content),
        handler_id = COALESCE(?, handler_id),
        resolve_status = COALESCE(?, resolve_status),
        resolve_remark = COALESCE(?, resolve_remark)
      WHERE id = ?
    `, [reason_content, handler_id, resolve_status, resolve_remark, id]);
  }

  const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
  const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
  db.run(`
    INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
    VALUES (?, '更新异常', ?, ?, ?, ?, ?, ?, ?)
  `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `异常状态更新为${resolve_status || exception.resolve_status}${queueInfo}`]);

  const updated = db.get(`
    SELECT er.*, u.name as reporter_name, h.name as handler_name
    FROM exception_reasons er
    LEFT JOIN users u ON er.reported_by = u.id
    LEFT JOIN users h ON er.handler_id = h.id
    WHERE er.id = ?
  `, [id]);

  res.json({ exception: updated });
});

module.exports = router;

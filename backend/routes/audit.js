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

router.get('/appointment/:appointmentId', (req, res) => {
  const { appointmentId } = req.params;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canViewAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权查看此预约单的审计备注' });
  }

  const audits = db.all(`
    SELECT an.*, u.name as creator_name
    FROM audit_notes an
    LEFT JOIN users u ON an.created_by = u.id
    WHERE an.appointment_id = ?
    ORDER BY an.created_at DESC
  `, [appointmentId]);

  res.json({ audits });
});

router.post('/', (req, res) => {
  const { appointment_id, note_content, note_type } = req.body;

  if (!appointment_id || !note_content || !note_type) {
    return res.status(400).json({ error: '预约单ID、备注内容和备注类型不能为空' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointment_id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canViewAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权在此预约单添加审计备注' });
  }

  if (appointment.status === '已关闭') {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '备注添加被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment_id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, '拒绝原因：已关闭预约单不能添加备注']);
    return res.status(400).json({ error: '已关闭的预约单不能添加备注' });
  }

  const validTypes = ['info', 'warning', 'positive', 'negative'];
  if (!validTypes.includes(note_type)) {
    return res.status(400).json({ error: '备注类型不正确' });
  }

  const result = db.run(`
    INSERT INTO audit_notes (appointment_id, note_content, note_type, created_by)
    VALUES (?, ?, ?, ?)
  `, [appointment_id, note_content, note_type, req.user.id]);

  const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
  db.run(`
    INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
    VALUES (?, '添加审计备注', ?, ?, ?, ?, ?, ?, ?)
  `, [appointment_id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `添加${note_type}类型备注`]);

  const audit = db.get(`
    SELECT an.*, u.name as creator_name
    FROM audit_notes an
    LEFT JOIN users u ON an.created_by = u.id
    WHERE an.id = ?
  `, [result.lastInsertRowid]);

  res.status(201).json({ audit });
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;

  const audit = db.get('SELECT * FROM audit_notes WHERE id = ?', [id]);
  if (!audit) {
    return res.status(404).json({ error: '备注不存在' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [audit.appointment_id]);
  if (appointment && appointment.status === '已关闭') {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '备注删除被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, '拒绝原因：已关闭预约单的备注不能删除']);
    return res.status(400).json({ error: '已关闭预约单的备注不能删除' });
  }

  const isOwnNote = audit.created_by === req.user.id;
  const isPureAuditor = req.user.role === 'auditor' && !req.user.queue_role;
  const isReviewer = req.user.role === 'reviewer';

  if (!isOwnNote && !isPureAuditor && !isReviewer) {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '备注删除被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, '拒绝原因：只能删除自己创建的备注']);
    return res.status(403).json({ error: '只能删除自己创建的备注（审核主管和复核负责人可删除所有备注）' });
  }

  const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
  db.run(`
    INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
    VALUES (?, '删除审计备注', ?, ?, ?, ?, ?, ?, ?)
  `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, '删除审计备注']);

  db.run('DELETE FROM audit_notes WHERE id = ?', [id]);

  res.json({ message: '备注已删除' });
});

module.exports = router;

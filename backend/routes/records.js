const express = require('express');
const db = require('../database/db');
const { authenticateToken, canViewAppointment, canOperateAppointment } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

router.get('/appointment/:appointmentId', (req, res) => {
  const { appointmentId } = req.params;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canViewAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权查看此预约单的处理记录' });
  }

  const records = db.all(`
    SELECT pr.*, u.name as operator_name
    FROM processing_records pr
    LEFT JOIN users u ON pr.operator_id = u.id
    WHERE pr.appointment_id = ?
    ORDER BY pr.created_at DESC
  `, [appointmentId]);

  res.json({ records });
});

router.post('/', (req, res) => {
  const { appointment_id, action, remark } = req.body;

  if (!appointment_id || !action) {
    return res.status(400).json({ error: '预约单ID和操作类型不能为空' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointment_id]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canOperateAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权在此预约单添加处理记录' });
  }

  const roleNames = {
    registrar: '看车预约登记员',
    auditor: '看车预约审核主管',
    reviewer: '二手车交易平台复核负责人',
    car_consultant: '车源顾问',
    appraiser: '评估师',
    store_manager: '门店经理'
  };

  const operatorRole = req.user.queue_role ? roleNames[req.user.queue_role] : roleNames[req.user.role];

  const result = db.run(`
    INSERT INTO processing_records (
      appointment_id, action, from_status, to_status, from_stage, to_stage,
      operator_id, operator_role, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    appointment_id, action, appointment.status, appointment.status,
    appointment.stage, appointment.stage, req.user.id, operatorRole, remark || ''
  ]);

  const record = db.get(`
    SELECT pr.*, u.name as operator_name
    FROM processing_records pr
    LEFT JOIN users u ON pr.operator_id = u.id
    WHERE pr.id = ?
  `, [result.lastInsertRowid]);

  res.status(201).json({ record });
});

module.exports = router;

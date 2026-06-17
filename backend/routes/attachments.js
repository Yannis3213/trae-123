const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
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

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `apt_${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|xls|xlsx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error('只支持图片、PDF和Office文档格式'));
    }
  }
});

router.use(authenticateToken);

router.get('/appointment/:appointmentId', (req, res) => {
  const { appointmentId } = req.params;

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
  if (!appointment) {
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canViewAppointment(req.user, appointment)) {
    return res.status(403).json({ error: '您无权查看此预约单的附件' });
  }

  const attachments = db.all(`
    SELECT att.*, u.name as uploader_name
    FROM attachments att
    LEFT JOIN users u ON att.uploaded_by = u.id
    WHERE att.appointment_id = ?
    ORDER BY att.created_at DESC
  `, [appointmentId]);

  res.json({ attachments });
});

router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请选择要上传的文件' });
  }

  const { appointment_id, upload_type, stage, description } = req.body;

  if (!appointment_id || !upload_type || !stage) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: '预约单ID、上传类型和阶段不能为空' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointment_id]);
  if (!appointment) {
    fs.unlinkSync(req.file.path);
    return res.status(404).json({ error: '预约单不存在' });
  }

  if (!canOperateAppointment(req.user, appointment)) {
    fs.unlinkSync(req.file.path);
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    const rejectReason = appointment.status === '已关闭' ? '已关闭预约单不能上传附件' : '无权在此预约单上传附件（非本人负责）';
    const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '附件上传被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `拒绝原因：${rejectReason}${queueInfo}`]);
    return res.status(403).json({ error: `您无权在此预约单上传附件（${rejectReason}）` });
  }

  const validStages = ['看车预约', '客户确认', '成交跟进'];
  if (!validStages.includes(stage)) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: '阶段不正确' });
  }

  const filePath = `/uploads/${req.file.filename}`;

  const result = db.run(`
    INSERT INTO attachments (
      appointment_id, file_name, file_path, file_type, file_size,
      upload_type, stage, uploaded_by, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    appointment_id, req.file.originalname, filePath, req.file.mimetype, req.file.size,
    upload_type, stage, req.user.id, description || ''
  ]);

  const attachment = db.get(`
    SELECT att.*, u.name as uploader_name
    FROM attachments att
    LEFT JOIN users u ON att.uploaded_by = u.id
    WHERE att.id = ?
  `, [result.lastInsertRowid]);

  res.status(201).json({ attachment });
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;

  const attachment = db.get('SELECT * FROM attachments WHERE id = ?', [id]);
  if (!attachment) {
    return res.status(404).json({ error: '附件不存在' });
  }

  const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [attachment.appointment_id]);

  if (appointment && appointment.status === '已关闭') {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '附件删除被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `拒绝原因：已关闭预约单的附件不能删除`]);
    return res.status(400).json({ error: '已关闭预约单的附件不能删除' });
  }

  const isOwnUpload = attachment.uploaded_by === req.user.id;
  const isPureAuditor = req.user.role === 'auditor' && !req.user.queue_role;
  const isReviewer = req.user.role === 'reviewer';

  if (!isOwnUpload && !isPureAuditor && !isReviewer) {
    const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
    const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
    db.run(`
      INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
      VALUES (?, '附件删除被拒', ?, ?, ?, ?, ?, ?, ?)
    `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `拒绝原因：只能删除自己上传的附件${queueInfo}`]);
    return res.status(403).json({ error: '只能删除自己上传的附件，或由审核主管/复核负责人删除' });
  }

  const fullPath = path.join(__dirname, '..', attachment.file_path);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }

  const operatorRole = req.user.queue_role ? QUEUE_ROLE_NAMES[req.user.queue_role] : ROLE_NAMES[req.user.role];
  const queueInfo = appointment.queue_owner_role ? ` | 责任队列：${QUEUE_ROLE_NAMES[appointment.queue_owner_role] || appointment.queue_owner_role}` : '';
  db.run(`
    INSERT INTO processing_records (appointment_id, action, from_status, to_status, from_stage, to_stage, operator_id, operator_role, remark)
    VALUES (?, '删除附件', ?, ?, ?, ?, ?, ?, ?)
  `, [appointment.id, appointment.status, appointment.status, appointment.stage, appointment.stage, req.user.id, operatorRole, `删除附件：${attachment.file_name}${queueInfo}`]);

  db.run('DELETE FROM attachments WHERE id = ?', [id]);

  res.json({ message: '附件已删除' });
});

module.exports = router;

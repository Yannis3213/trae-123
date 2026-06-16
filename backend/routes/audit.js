const express = require('express');
const db = require('../database/db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

router.get('/appointment/:appointmentId', (req, res) => {
  const { appointmentId } = req.params;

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

  const validTypes = ['info', 'warning', 'positive', 'negative'];
  if (!validTypes.includes(note_type)) {
    return res.status(400).json({ error: '备注类型不正确' });
  }

  const result = db.run(`
    INSERT INTO audit_notes (appointment_id, note_content, note_type, created_by)
    VALUES (?, ?, ?, ?)
  `, [appointment_id, note_content, note_type, req.user.id]);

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

  if (audit.created_by !== req.user.id && req.user.role !== 'reviewer') {
    return res.status(403).json({ error: '只能删除自己创建的备注' });
  }

  db.run('DELETE FROM audit_notes WHERE id = ?', [id]);

  res.json({ message: '备注已删除' });
});

module.exports = router;

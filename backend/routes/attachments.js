const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');

router.get('/:id/attachments', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  const application = db.prepare('SELECT id FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  const attachments = db.prepare(`
    SELECT * FROM attachments
    WHERE application_id = ?
    ORDER BY created_at DESC
  `).all(id);
  
  res.json({ attachments });
});

router.post('/:id/attachments', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { module_type, evidence_type, file_name, file_url } = req.body;
  
  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (!module_type || !evidence_type || !file_name) {
    return res.status(400).json({ error: '缺少必要参数', code: 'MISSING_PARAMS' });
  }
  
  const result = db.prepare(`
    INSERT INTO attachments (application_id, module_type, evidence_type, file_name, file_url, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, module_type, evidence_type, file_name, file_url || `/uploads/${Date.now()}_${file_name}`, user.username);
  
  const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(result.lastInsertRowid);
  
  db.prepare(`
    INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
    VALUES (?, 'UPLOAD_ATTACHMENT', ?, ?, ?)
  `).run(id, user.username, user.role, `上传附件: ${file_name}`);
  
  res.status(201).json({ attachment });
});

router.delete('/:id/attachments/:attachmentId', authMiddleware, (req, res) => {
  const { id, attachmentId } = req.params;
  const user = req.user;
  
  const attachment = db.prepare('SELECT * FROM attachments WHERE id = ? AND application_id = ?').get(attachmentId, id);
  
  if (!attachment) {
    return res.status(404).json({ error: '附件不存在', code: 'NOT_FOUND' });
  }
  
  if (attachment.uploaded_by !== user.username && user.role !== 'platform_reviewer') {
    return res.status(403).json({ error: '无权删除此附件', code: 'PERMISSION_DENIED' });
  }
  
  db.prepare('DELETE FROM attachments WHERE id = ?').run(attachmentId);
  
  db.prepare(`
    INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
    VALUES (?, 'DELETE_ATTACHMENT', ?, ?, ?)
  `).run(id, user.username, user.role, `删除附件: ${attachment.file_name}`);
  
  res.json({ message: '删除成功' });
});

module.exports = router;

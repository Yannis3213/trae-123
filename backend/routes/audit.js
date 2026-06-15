const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');
const { getRoleText, getModuleText } = require('../utils/status');

router.get('/:id/records', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  const application = db.prepare('SELECT id FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  const records = db.prepare(`
    SELECT * FROM processing_records
    WHERE application_id = ?
    ORDER BY created_at DESC
  `).all(id);
  
  res.json({
    records: records.map(r => ({
      ...r,
      handlerRoleText: getRoleText(r.handler_role),
      moduleText: getModuleText(r.module_type || '')
    }))
  });
});

router.get('/:id/audit', authMiddleware, (req, res) => {
  const { id } = req.params;
  
  const application = db.prepare('SELECT id FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  const auditNotes = db.prepare(`
    SELECT * FROM audit_notes
    WHERE application_id = ?
    ORDER BY created_at DESC
  `).all(id);
  
  res.json({
    auditNotes: auditNotes.map(a => ({
      ...a,
      operatorRoleText: getRoleText(a.operator_role)
    }))
  });
});

router.post('/:id/audit-notes', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { detail, action = 'ADD_NOTE' } = req.body;
  
  const application = db.prepare('SELECT id FROM credit_applications WHERE id = ?').get(id);
  
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }
  
  if (!detail) {
    return res.status(400).json({ error: '备注内容不能为空', code: 'MISSING_DETAIL' });
  }
  
  const result = db.prepare(`
    INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, action, user.username, user.role, detail);
  
  const auditNote = db.prepare('SELECT * FROM audit_notes WHERE id = ?').get(result.lastInsertRowid);
  
  res.status(201).json({
    auditNote: {
      ...auditNote,
      operatorRoleText: getRoleText(auditNote.operator_role)
    }
  });
});

module.exports = router;

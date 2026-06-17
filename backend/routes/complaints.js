const express = require('express');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');
const complaintService = require('../services/complaintService');

const router = express.Router();

router.use(authMiddleware);

router.get('/', (req, res) => {
  try {
    const { status, search, batchNo } = req.query;
    const filters = { status, search, batchNo };
    const complaints = complaintService.getComplaintsByRole(
      req.user.role,
      req.user.name,
      filters
    );
    res.json(complaints);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const complaint = complaintService.getComplaintById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ error: '客诉整改单不存在' });
    }
    res.json(complaint);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const allowedRoles = ['registrar', 'supervisor', 'manager', 'material', 'quality', 'production'];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: '权限不足' });
    }
    const complaint = complaintService.updateComplaint(
      req.params.id,
      req.body,
      req.user
    );
    res.json(complaint);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/submit', roleMiddleware(['registrar']), (req, res) => {
  try {
    const complaint = complaintService.submitForReview(req.params.id, req.user);
    res.json(complaint);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/approve', roleMiddleware(['supervisor']), (req, res) => {
  try {
    const { remark } = req.body;
    const complaint = complaintService.approveComplaint(
      req.params.id,
      req.user,
      remark
    );
    res.json(complaint);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/reject', roleMiddleware(['supervisor', 'manager']), (req, res) => {
  try {
    const { remark } = req.body;
    const complaint = complaintService.rejectComplaint(
      req.params.id,
      req.user,
      remark
    );
    res.json(complaint);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/archive', roleMiddleware(['manager']), (req, res) => {
  try {
    const { remark } = req.body;
    const complaint = complaintService.archiveComplaint(
      req.params.id,
      req.user,
      remark
    );
    res.json(complaint);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/:id/audit-logs', (req, res) => {
  try {
    const logs = complaintService.getAuditLogs(req.params.id);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/import', roleMiddleware(['registrar']), (req, res) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records)) {
      return res.status(400).json({ error: '导入数据格式错误' });
    }
    const result = complaintService.batchImport(records, req.user);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;

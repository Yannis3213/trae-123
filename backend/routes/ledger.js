const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const complaintService = require('../services/complaintService');

const router = express.Router();

router.use(authMiddleware);

router.get('/', (req, res) => {
  try {
    const ledger = complaintService.getLedger();
    res.json(ledger);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

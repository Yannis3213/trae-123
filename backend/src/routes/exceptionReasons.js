const express = require('express');
const db = require('../config/database');

const router = express.Router();

router.get('/', (req, res) => {
  const { applicable_stage } = req.query;

  let sql = 'SELECT * FROM exception_reasons WHERE 1=1';
  const params = [];

  if (applicable_stage) {
    sql += ' AND (applicable_stage = ? OR applicable_stage = ?)';
    params.push(applicable_stage, 'all');
  }

  sql += ' ORDER BY id ASC';

  const reasons = db.prepare(sql).all(...params);

  res.json({
    code: 200,
    message: '获取成功',
    data: reasons
  });
});

router.get('/:code', (req, res) => {
  const { code } = req.params;

  const reason = db.prepare('SELECT * FROM exception_reasons WHERE code = ?').get(code);

  if (!reason) {
    return res.status(404).json({ code: 404, message: '异常原因不存在' });
  }

  res.json({
    code: 200,
    message: '获取成功',
    data: reason
  });
});

module.exports = router;

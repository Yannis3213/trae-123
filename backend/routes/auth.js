const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../config/db');
const { authMiddleware, writeAudit } = require('../middleware/auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码不能为空' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(username);
  if (!user || user.password !== password) {
    writeAudit(null, '登录', 'FAIL', '用户名或密码错误', username, 'UNKNOWN',
      `登录尝试失败, IP: ${req.ip}`, req.ip);
    return res.status(401).json({ code: 401, message: '用户名或密码错误' });
  }

  const token = jwt.sign(
    { username: user.username, role: user.role, realName: user.real_name },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES_IN }
  );

  writeAudit(null, '登录', 'SUCCESS', null, user.username, user.role,
    `登录成功, 角色: ${user.role}`, req.ip);

  res.json({
    code: 200,
    message: '登录成功',
    data: {
      token,
      user: {
        username: user.username,
        realName: user.real_name,
        role: user.role,
        department: user.department
      }
    }
  });
});

router.post('/logout', authMiddleware, (req, res) => {
  writeAudit(null, '登出', 'SUCCESS', null, req.user.username, req.user.role, '主动登出', req.ip);
  res.json({ code: 200, message: '登出成功' });
});

router.get('/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT username, real_name, role, department, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json({
    code: 200,
    data: {
      username: user.username,
      realName: user.real_name,
      role: user.role,
      department: user.department,
      createdAt: user.created_at
    }
  });
});

router.get('/users', authMiddleware, (req, res) => {
  const users = db.prepare(`
    SELECT username, real_name, role, department, is_active, created_at
    FROM users ORDER BY role, username
  `).all();
  res.json({ code: 200, data: users });
});

module.exports = router;

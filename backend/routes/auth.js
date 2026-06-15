const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { getRoleText } = require('../utils/status');
const { authMiddleware } = require('../middleware/auth');

router.post('/login', (req, res) => {
  const { username } = req.body;
  
  if (!username) {
    return res.status(400).json({ error: '请输入用户名', code: 'MISSING_USERNAME' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  
  if (!user) {
    return res.status(404).json({ error: '用户不存在', code: 'USER_NOT_FOUND' });
  }

  res.json({
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      roleText: getRoleText(user.role)
    },
    token: 'mock-token-' + user.username
  });
});

router.get('/me', authMiddleware, (req, res) => {
  res.json({
    user: {
      ...req.user,
      roleText: getRoleText(req.user.role)
    }
  });
});

router.post('/switch-role', authMiddleware, (req, res) => {
  const { role } = req.body;
  
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(req.user.username);
  
  if (!user) {
    return res.status(404).json({ error: '用户不存在', code: 'USER_NOT_FOUND' });
  }

  const validRoles = ['credit_clerk', 'credit_supervisor', 'platform_reviewer', 'merchant_operations', 'platform_investment'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: '无效的角色', code: 'INVALID_ROLE' });
  }

  req.user.role = role;

  res.json({
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: role,
      roleText: getRoleText(role)
    }
  });
});

router.get('/users', authMiddleware, (req, res) => {
  const users = db.prepare('SELECT id, username, name, role FROM users ORDER BY id').all();
  res.json({
    users: users.map(u => ({
      ...u,
      roleText: getRoleText(u.role)
    }))
  });
});

module.exports = router;

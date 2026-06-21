const express = require('express');
const { queryOne } = require('../db');
const { generateToken, authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const user = queryOne('SELECT * FROM users WHERE username = ?', [username]);

  if (!user || user.password !== password) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = generateToken(user);

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      department: user.department,
    },
  });
});

router.get('/me', authMiddleware, (req, res) => {
  const user = queryOne('SELECT id, username, name, role, department FROM users WHERE id = ?', [req.user.id]);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }
  res.json({ user });
});

router.post('/logout', authMiddleware, (req, res) => {
  res.json({ message: '已退出登录' });
});

module.exports = router;

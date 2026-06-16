const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码不能为空' });
  }

  const user = db.get('SELECT * FROM users WHERE username = ?', [username]);

  if (!user) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const isValidPassword = bcrypt.compareSync(password, user.password);

  if (!isValidPassword) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = jwt.sign(
    { userId: user.id, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      queue_role: user.queue_role,
      department: user.department
    }
  });
});

router.post('/logout', authenticateToken, (req, res) => {
  res.json({ message: '已退出登录' });
});

router.get('/current', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

router.get('/users', authenticateToken, (req, res) => {
  const users = db.all(`
    SELECT id, username, name, role, queue_role, department, created_at
    FROM users
    ORDER BY role, name
  `);
  res.json({ users });
});

module.exports = router;

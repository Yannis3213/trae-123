const express = require('express');
const { get, all } = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/users', authMiddleware, async (req, res) => {
  try {
    const users = await all('SELECT id, username, name, role, created_at FROM users');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: '获取用户列表失败' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username } = req.body;
    
    if (!username) {
      return res.status(400).json({ error: '请输入用户名' });
    }

    const user = await get('SELECT * FROM users WHERE username = ?', [username]);
    
    if (!user) {
      return res.status(401).json({ error: '用户不存在' });
    }

    res.json({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
    });
  } catch (err) {
    res.status(500).json({ error: '登录失败' });
  }
});

router.get('/current-user', authMiddleware, (req, res) => {
  res.json({
    id: req.user.id,
    username: req.user.username,
    name: req.user.name,
    role: req.user.role,
  });
});

module.exports = router;

const db = require('../utils/db');

let currentUser = null;

function authMiddleware(req, res, next) {
  const username = req.headers['x-username'];
  const role = req.headers['x-role'];

  if (!username) {
    return res.status(401).json({ error: '未登录', code: 'NOT_LOGGED_IN' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  
  if (!user) {
    return res.status(401).json({ error: '用户不存在', code: 'USER_NOT_FOUND' });
  }

  currentUser = {
    id: user.id,
    username: user.username,
    name: user.name,
    role: role || user.role
  };

  req.user = currentUser;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未登录', code: 'NOT_LOGGED_IN' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: '无权执行此操作', code: 'PERMISSION_DENIED' });
    }
    next();
  };
}

function getCurrentUser() {
  return currentUser;
}

module.exports = {
  authMiddleware,
  requireRole,
  getCurrentUser
};

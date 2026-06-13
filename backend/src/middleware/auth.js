const jwt = require('jsonwebtoken');
const config = require('../config/config');
const db = require('../config/database');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

  if (!token) {
    return res.status(401).json({ code: 401, message: '未提供认证令牌' });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    const user = db.prepare('SELECT id, username, role, name FROM users WHERE id = ?').get(decoded.userId);
    
    if (!user) {
      return res.status(401).json({ code: 401, message: '用户不存在' });
    }
    
    req.user = user;
    next();
  } catch (error) {
    return res.status(403).json({ code: 403, message: '认证令牌无效或已过期' });
  }
}

module.exports = authenticateToken;

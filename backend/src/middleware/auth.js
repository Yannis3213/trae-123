const jwt = require('jsonwebtoken');
const { queryOne } = require('../db');

const JWT_SECRET = 'nursing-home-care-plan-secret-key-2024';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录，请先登录' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

function roleMiddleware(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未登录' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: '无权限执行此操作' });
    }
    next();
  };
}

function addAuditTrail(carePlanId, action, statusFrom, statusTo, user, reason, remark) {
  const { run } = require('../db');
  run(
    `INSERT INTO audit_trails (
      care_plan_id, action, status_from, status_to,
      user_id, user_name, user_role, reason, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [carePlanId, action, statusFrom, statusTo, user.id, user.name, user.role, reason || '', remark || '']
  );
}

module.exports = { generateToken, authMiddleware, roleMiddleware, addAuditTrail, JWT_SECRET };

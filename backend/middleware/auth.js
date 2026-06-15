const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../config/db');

const insertAudit = db.prepare(`
  INSERT INTO audit_logs (order_id, order_no, batch_no, action, result, reason, fail_reason, operator, operator_role, details, ip_address)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, message: '未提供认证令牌' });
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, config.JWT_SECRET);
    const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(decoded.username);
    if (!user) {
      return res.status(401).json({ code: 401, message: '用户不存在或已禁用' });
    }
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ code: 401, message: '令牌无效或已过期' });
  }
}

function roleMiddleware(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: 401, message: '未认证' });
    }
    if (!roles.includes(req.user.role)) {
      const ip = req.ip || req.connection.remoteAddress;
      insertAudit.run(null, null, null, '权限拦截', 'FAIL', `角色越权: 需要${roles.join('/')}, 当前${req.user.role}`,
        `角色越权: 需要${roles.join('/')}, 当前${req.user.role}`, req.user.username, req.user.role, `接口: ${req.method} ${req.path}`, ip);
      return res.status(403).json({ code: 403, message: '当前角色无权限执行此操作' });
    }
    next();
  };
}

function writeAudit(orderId, action, result, reason, operator, operatorRole, details, ip, orderNo, batchNo, failReason) {
  try {
    insertAudit.run(orderId || null, orderNo || null, batchNo || null, action, result, reason,
      failReason || reason || null, operator, operatorRole, details || null, ip || null);
  } catch (e) {
    console.error('写审计日志失败:', e);
  }
}

module.exports = { authMiddleware, roleMiddleware, writeAudit };

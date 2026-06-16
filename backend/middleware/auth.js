const jwt = require('jsonwebtoken');
const db = require('../database/db');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

  if (!token) {
    return res.status(401).json({ error: '未提供认证令牌' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = db.get('SELECT id, username, name, role, queue_role, department FROM users WHERE id = ?', [decoded.userId]);

    if (!user) {
      return res.status(401).json({ error: '用户不存在' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(403).json({ error: '认证令牌无效或已过期' });
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未登录' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: '权限不足，需要角色: ' + roles.join(', ') });
    }
    next();
  };
}

function requireQueueRoles(...queueRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未登录' });
    }
    if (!req.user.queue_role || !queueRoles.includes(req.user.queue_role)) {
      return res.status(403).json({ error: '队列权限不足' });
    }
    next();
  };
}

function requirePureAuditor(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: '未登录' });
  }
  if (req.user.role !== 'auditor' || req.user.queue_role) {
    return res.status(403).json({ error: '仅限无队列的审核主管操作' });
  }
  next();
}

function requireQueueRole(queueRole) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未登录' });
    }
    if (req.user.queue_role !== queueRole) {
      return res.status(403).json({ error: `仅限${QUEUE_ROLE_NAMES[queueRole] || queueRole}操作` });
    }
    next();
  };
}

const QUEUE_ROLE_NAMES = {
  car_consultant: '车源顾问',
  appraiser: '评估师',
  store_manager: '门店经理'
};

function canViewAppointment(user, appointment) {
  if (user.role === 'reviewer') return true;
  if (user.role === 'auditor' && !user.queue_role) return true;
  if (user.role === 'registrar') {
    return appointment.registrar_id === user.id;
  }
  if (user.queue_role) {
    return appointment.queue_owner_role === user.queue_role
      || appointment.current_handler_id === user.id;
  }
  return false;
}

function canOperateAppointment(user, appointment) {
  if (appointment.status === '已关闭') return false;
  return canViewAppointment(user, appointment);
}

function canAssign(user) {
  return user.role === 'auditor' && !user.queue_role;
}

function canAdvanceStageCheck(user) {
  return user.role === 'auditor' && !user.queue_role;
}

function canBatchAdvanceCheck(user) {
  return user.role === 'auditor' && !user.queue_role;
}

function canConfirmCustomerCheck(user, appointment) {
  if (user.queue_role === 'appraiser' && appointment.stage === '客户确认') return true;
  if (user.role === 'auditor' && !user.queue_role && appointment.stage === '客户确认') return true;
  return false;
}

function canConfirmDealCheck(user, appointment) {
  return user.queue_role === 'store_manager' && appointment.stage === '成交跟进';
}

module.exports = {
  authenticateToken,
  requireRoles,
  requireQueueRoles,
  requirePureAuditor,
  requireQueueRole,
  canViewAppointment,
  canOperateAppointment,
  canAssign,
  canAdvanceStageCheck,
  canBatchAdvanceCheck,
  canConfirmCustomerCheck,
  canConfirmDealCheck
};

const jwt = require('jsonwebtoken');

const JWT_SECRET = 'complaint-system-secret-key-2026';
const TOKEN_EXPIRES_IN = '24h';

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: user.full_name
    },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRES_IN }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return null;
  }
}

function authHook(request, reply, done) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    reply.status(401).send({ error: '未登录或登录已过期' });
    return;
  }
  const token = authHeader.substring(7);
  const decoded = verifyToken(token);
  if (!decoded) {
    reply.status(401).send({ error: 'Token无效或已过期' });
    return;
  }
  request.user = decoded;
  done();
}

function requireRole(...roles) {
  return function(request, reply, done) {
    if (!request.user || !roles.includes(request.user.role)) {
      reply.status(403).send({ error: '无权限执行此操作' });
      return;
    }
    done();
  };
}

module.exports = { signToken, verifyToken, authHook, requireRole, JWT_SECRET };

const jwt = require('jsonwebtoken');

const JWT_SECRET = 'freight-exception-system-secret-key-2026';
const JWT_EXPIRES_IN = '24h';

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

module.exports = { signToken, verifyToken };

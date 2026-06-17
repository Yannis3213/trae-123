import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';

const JWT_SECRET = 'scenic-complaint-secret-key';

export interface JwtPayload {
  id: number;
  username: string;
  role: string;
  displayName: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: JwtPayload;
  }
}

export function authMiddleware(request: FastifyRequest, reply: FastifyReply, done: () => void) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    reply.code(401).send({ error: '未提供认证令牌' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
    request.user = decoded;
    done();
  } catch {
    reply.code(401).send({ error: '认证令牌无效或已过期' });
  }
}

export function requireRoles(...roles: string[]) {
  return (request: FastifyRequest, reply: FastifyReply, done: () => void) => {
    if (!request.user) {
      reply.code(401).send({ error: '未认证' });
      return;
    }
    if (!roles.includes(request.user.role)) {
      reply.code(403).send({ error: '权限不足' });
      return;
    }
    done();
  };
}

export { JWT_SECRET };

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { queryOne } from '../db/index.js';
import { User } from '../types.js';

const sessions = new Map<string, User>();

export function generateToken(userId: number): string {
  return `token_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function authRoutes(fastify: FastifyInstance) {
  fastify.post('/api/auth/login', async (request, reply) => {
    const { username, password } = request.body as { username: string; password: string };

    const row = await queryOne('SELECT * FROM users WHERE username = ?', [username]);

    if (!row) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }

    const valid = bcrypt.compareSync(password, row.password);
    if (!valid) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }

    const user: User = {
      id: row.id,
      username: row.username,
      role: row.role,
      name: row.name,
      created_at: row.created_at,
    };

    const token = generateToken(user.id);
    sessions.set(token, user);

    return {
      token,
      user,
    };
  });

  fastify.get('/api/auth/me', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user) {
      return reply.status(401).send({ error: '未登录' });
    }
    return user;
  });

  fastify.post('/api/auth/logout', async (request, reply) => {
    const token = request.headers.authorization?.replace('Bearer ', '');
    if (token && sessions.has(token)) {
      sessions.delete(token);
    }
    return { success: true };
  });
}

export async function getCurrentUser(request: FastifyRequest): Promise<User | null> {
  const token = request.headers.authorization?.replace('Bearer ', '');
  if (!token) return null;
  return sessions.get(token) || null;
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  const user = await getCurrentUser(request);
  if (!user) {
    reply.status(401).send({ error: '未登录' });
  }
}

export async function requireRole(roles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await getCurrentUser(request);
    if (!user) {
      reply.status(401).send({ error: '未登录' });
      return;
    }
    if (!roles.includes(user.role)) {
      reply.status(403).send({ error: '权限不足' });
    }
  };
}

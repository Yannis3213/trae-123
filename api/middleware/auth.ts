import type { FastifyRequest, FastifyReply } from 'fastify';
import type { User } from '../../shared/types.js';

const usersMap: Record<string, User> = {
  clerk01: { id: 'clerk01', username: 'clerk01', displayName: '采购员张三', role: '损耗登记员' },
  supervisor01: { id: 'supervisor01', username: 'supervisor01', displayName: '门店主管李四', role: '损耗审核主管' },
  reviewer01: { id: 'reviewer01', username: 'reviewer01', displayName: '区域督导王五', role: '生鲜超市复核负责人' },
};

export function getUserById(id: string): User | undefined {
  return usersMap[id];
}

declare module 'fastify' {
  interface FastifyRequest {
    currentUser: User;
  }
}

export async function authMiddleware(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (request.url === '/api/auth/login' && request.method === 'POST') {
    return;
  }

  const userId = request.headers['x-user-id'] as string;
  if (!userId) {
    reply.code(401).send({ error: '未提供用户身份信息' });
    return;
  }

  const user = usersMap[userId];
  if (!user) {
    reply.code(401).send({ error: '无效的用户身份' });
    return;
  }

  request.currentUser = user;
}

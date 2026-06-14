import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { getUserById } from '../middleware/auth.js';

export const authRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  fastify.post('/api/auth/login', async (request, reply) => {
    const { username } = request.body as any;
    if (!username) {
      reply.code(400).send({ error: '请提供用户名' });
      return;
    }

    const user = getUserById(username);
    if (!user) {
      reply.code(401).send({ error: '用户不存在' });
      return;
    }

    return user;
  });

  fastify.get('/api/auth/me', async (request, reply) => {
    const userId = request.headers['x-user-id'] as string;
    if (!userId) {
      reply.code(401).send({ error: '未提供用户身份信息' });
      return;
    }

    const user = getUserById(userId);
    if (!user) {
      reply.code(401).send({ error: '无效的用户身份' });
      return;
    }

    return user;
  });

  done();
};

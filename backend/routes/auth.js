import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import db from '../database.js';

const JWT_SECRET = 'xiaodai-mortgage-secret-key-2026';

export default async function authRoutes(fastify) {
  fastify.post('/login', async (request, reply) => {
    const { username, password } = request.body;

    const user = await db.queryOne('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }

    const isValid = bcrypt.compareSync(password, user.password);
    if (!isValid) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '24h' });

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      token
    };
  });

  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    return request.user;
  });
}

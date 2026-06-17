import { FastifyInstance } from 'fastify';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

export default async function notificationRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.get('/', async (request) => {
    const { is_read } = request.query as any;

    let whereClause = 'n.user_id = ?';
    const params: any[] = [request.user.id];

    if (is_read !== undefined) {
      whereClause += ' AND n.is_read = ?';
      params.push(is_read === 'true' || is_read === '1' ? 1 : 0);
    }

    const rows = db.prepare(
      `SELECT n.id, n.title, n.content, n.type, n.is_read, n.related_complaint_id as complaint_id, 
              c.complaint_no, n.created_at 
       FROM notifications n
       LEFT JOIN complaints c ON n.related_complaint_id = c.id
       WHERE ${whereClause}
       ORDER BY n.created_at DESC`
    ).all(...params);

    return rows;
  });

  app.put('/:id/read', async (request, reply) => {
    const { id } = request.params as { id: string };

    const notification = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, request.user.id) as any;
    if (!notification) {
      return reply.code(404).send({ error: '通知不存在' });
    }

    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    return { message: '已标记为已读' };
  });

  app.put('/read-all', async (request) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(request.user.id);
    return { message: '全部已标为已读' };
  });
}

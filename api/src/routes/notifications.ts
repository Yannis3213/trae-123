import { FastifyInstance } from 'fastify';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

export default async function notificationRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.get('/', async (request) => {
    const { page = '1', pageSize = '20', is_read } = request.query as any;
    const pageNum = Math.max(1, parseInt(page));
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize)));
    const offset = (pageNum - 1) * pageSizeNum;

    let whereClause = 'n.user_id = ?';
    const params: any[] = [request.user.id];

    if (is_read !== undefined) {
      whereClause += ' AND n.is_read = ?';
      params.push(is_read === 'true' || is_read === '1' ? 1 : 0);
    }

    const total = (db.prepare(`SELECT COUNT(*) as total FROM notifications n WHERE ${whereClause}`).get(...params) as any).total;

    const rows = db.prepare(
      `SELECT n.*, c.complaint_no FROM notifications n LEFT JOIN complaints c ON n.related_complaint_id = c.id WHERE ${whereClause} ORDER BY n.created_at DESC LIMIT ? OFFSET ?`
    ).all(...params, pageSizeNum, offset);

    return { data: rows, total, page: pageNum, pageSize: pageSizeNum };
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

  app.put('/read-all/all', async (request) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(request.user.id);
    return { message: '全部已标为已读' };
  });
}

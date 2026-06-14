import db from '../db.js';
import dayjs from 'dayjs';
import { v4 as uuidv4 } from 'uuid';
import { validateRole, logException, ROLES } from '../validators.js';

export default async function auditRoutes(fastify) {
  fastify.get('/orders/:id/audit-notes', async (request, reply) => {
    const notes = db.prepare(`
      SELECT * FROM audit_notes
      WHERE order_id = ?
      ORDER BY created_at DESC
    `).all(request.params.id);

    return {
      code: 0,
      data: notes
    };
  });

  fastify.post('/orders/:id/audit-notes', async (request, reply) => {
    const orderId = request.params.id;
    const { content, userId } = request.body;

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) {
      reply.code(404);
      return { code: 1, message: '用户不存在' };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const id = uuidv4();

    db.prepare(`
      INSERT INTO audit_notes (id, order_id, content, operator_id, operator_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, orderId, content, userId, user.name, now);

    return {
      code: 0,
      message: '备注已添加',
      data: { id }
    };
  });

  fastify.get('/exception-logs', async (request, reply) => {
    const { orderId, batchId } = request.query;

    let sql = 'SELECT * FROM exception_logs WHERE 1=1';
    const params = [];

    if (orderId) {
      sql += ' AND order_id = ?';
      params.push(orderId);
    }
    if (batchId) {
      sql += ' AND batch_id = ?';
      params.push(batchId);
    }

    sql += ' ORDER BY created_at DESC LIMIT 100';

    const logs = db.prepare(sql).all(...params);
    return {
      code: 0,
      data: logs
    };
  });
}

import db from '../db.js';
import dayjs from 'dayjs';
import { v4 as uuidv4 } from 'uuid';
import { validateRole, logException, ROLES } from '../validators.js';

export default async function attachmentRoutes(fastify) {
  fastify.get('/orders/:id/attachments', async (request, reply) => {
    const attachments = db.prepare('SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC').all(request.params.id);
    return {
      code: 0,
      data: attachments
    };
  });

  fastify.post('/orders/:id/attachments', async (request, reply) => {
    const orderId = request.params.id;
    const { type, name, url, uploadedBy } = request.body;

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    const roleCheck = validateRole(uploadedBy, ROLES.TICKET_CLERK);
    if (!roleCheck.valid) {
      logException('unauthorized_upload', roleCheck.reason, { orderId, operatorId: uploadedBy });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const validTypes = ['inspection', 'hazard', 'rectification'];
    if (!validTypes.includes(type)) {
      reply.code(400);
      return { code: 1, message: '无效的证据类型' };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const id = uuidv4();

    db.prepare(`
      INSERT INTO attachments (id, order_id, type, name, url, uploaded_by, uploaded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, orderId, type, name, url, uploadedBy, now);

    const countField = `${type}_evidence_count`;
    db.prepare(`
      UPDATE inspection_orders
      SET ${countField} = ${countField} + 1, updated_at = ?
      WHERE id = ?
    `).run(now, orderId);

    return {
      code: 0,
      message: '上传成功',
      data: { id }
    };
  });

  fastify.delete('/attachments/:id', async (request, reply) => {
    const { userId } = request.query;
    const attId = request.params.id;

    const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(attId);
    if (!attachment) {
      reply.code(404);
      return { code: 1, message: '附件不存在' };
    }

    const roleCheck = validateRole(userId, ROLES.TICKET_CLERK);
    if (!roleCheck.valid) {
      logException('unauthorized_delete_attachment', roleCheck.reason, { operatorId: userId });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const countField = `${attachment.type}_evidence_count`;

    db.prepare('DELETE FROM attachments WHERE id = ?').run(attId);
    db.prepare(`
      UPDATE inspection_orders
      SET ${countField} = MAX(0, ${countField} - 1), updated_at = ?
      WHERE id = ?
    `).run(now, attachment.order_id);

    return { code: 0, message: '删除成功' };
  });
}

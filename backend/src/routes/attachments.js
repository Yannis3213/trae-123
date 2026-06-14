import db from '../db.js';
import dayjs from 'dayjs';
import { v4 as uuidv4 } from 'uuid';
import { validateRole, validateAttachmentVersion, logException, ROLES, STATUS } from '../validators.js';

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
    const { type, name, url, uploadedBy, orderVersion } = request.body;

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    if (order.status === STATUS.ARCHIVED) {
      reply.code(403);
      return { code: 1, message: '已归档巡检单不能上传附件' };
    }

    const roleCheck = validateRole(uploadedBy, ROLES.TICKET_CLERK);
    if (!roleCheck.valid) {
      logException('unauthorized_upload', roleCheck.reason, { orderId, operatorId: uploadedBy });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    if (order.current_handler !== uploadedBy) {
      logException('handler_mismatch_upload', '非当前处理人', { orderId, operatorId: uploadedBy });
      reply.code(403);
      return { code: 1, message: '越权操作：非当前处理人' };
    }

    const validTypes = ['inspection', 'hazard', 'rectification'];
    if (!validTypes.includes(type)) {
      reply.code(400);
      return { code: 1, message: '无效的证据类型' };
    }

    if (orderVersion !== undefined && order.version !== orderVersion) {
      logException('version_conflict_upload', `附件上传版本冲突：当前 v${order.version}，提交 v${orderVersion}`, { orderId, operatorId: uploadedBy });
      reply.code(409);
      return { code: 1, message: `版本冲突：当前版本为 v${order.version}，请刷新后重试` };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const id = uuidv4();
    const newVersion = order.version + 1;

    db.prepare(`
      INSERT INTO attachments (id, order_id, type, name, url, version, uploaded_by, uploaded_by_name, uploaded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, orderId, type, name, url, newVersion, uploadedBy, roleCheck.user.name, now);

    const countField = `${type}_evidence_count`;
    db.prepare(`
      UPDATE inspection_orders
      SET ${countField} = ${countField} + 1, version = version + 1, updated_at = ?
      WHERE id = ?
    `).run(now, orderId);

    return {
      code: 0,
      message: '上传成功',
      data: { id, version: newVersion }
    };
  });

  fastify.delete('/attachments/:id', async (request, reply) => {
    const { userId, orderVersion } = request.query;
    const attId = request.params.id;

    const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(attId);
    if (!attachment) {
      reply.code(404);
      return { code: 1, message: '附件不存在' };
    }

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(attachment.order_id);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    if (order.status === STATUS.ARCHIVED) {
      reply.code(403);
      return { code: 1, message: '已归档巡检单不能删除附件' };
    }

    const roleCheck = validateRole(userId, ROLES.TICKET_CLERK);
    if (!roleCheck.valid) {
      logException('unauthorized_delete_attachment', roleCheck.reason, { operatorId: userId });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    if (order.current_handler !== userId) {
      logException('handler_mismatch_delete', '非当前处理人', { orderId: attachment.order_id, operatorId: userId });
      reply.code(403);
      return { code: 1, message: '越权操作：非当前处理人' };
    }

    if (orderVersion !== undefined) {
      const ov = parseInt(orderVersion);
      if (order.version !== ov) {
        logException('version_conflict_delete', `附件删除版本冲突：当前 v${order.version}，提交 v${ov}`, { orderId: attachment.order_id, operatorId: userId });
        reply.code(409);
        return { code: 1, message: `版本冲突：当前版本为 v${order.version}，请刷新后重试` };
      }
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const countField = `${attachment.type}_evidence_count`;

    db.prepare('DELETE FROM attachments WHERE id = ?').run(attId);
    db.prepare(`
      UPDATE inspection_orders
      SET ${countField} = MAX(0, ${countField} - 1), version = version + 1, updated_at = ?
      WHERE id = ?
    `).run(now, attachment.order_id);

    return { code: 0, message: '删除成功' };
  });
}

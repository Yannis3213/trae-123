const path = require('path');
const fs = require('fs');
const { db } = require('../db');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function createAuditEntry(voucherId, action, oldStatus, newStatus, operatorId, operatorName, operatorRole, remark) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO voucher_audit_trail (voucher_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(voucherId, action, oldStatus, newStatus, operatorId, operatorName, operatorRole, remark, now);
}

async function attachmentRoutes(fastify) {
  fastify.post('/api/service-vouchers/:id/attachments', async (request, reply) => {
    const { id } = request.params;
    const voucher = db.prepare('SELECT id, status FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!voucher) {
      return reply.status(404).send({ error: '服务单不存在' });
    }

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: '未上传文件' });
    }

    const uploadedBy = data.fields?.uploaded_by?.value
      || request.headers['x-user-id']
      || null;
    const uploadedById = uploadedBy ? Number(uploadedBy) : null;

    const operator = uploadedById ? db.prepare('SELECT id, display_name, role FROM users WHERE id = ?').get(uploadedById) : null;

    const buffer = await data.toBuffer();
    const ext = path.extname(data.filename || 'file');
    const savedName = `${id}_${Date.now()}${ext}`;
    const filePath = path.join(UPLOAD_DIR, savedName);
    fs.writeFileSync(filePath, buffer);

    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO voucher_attachments (voucher_id, file_name, file_path, file_type, file_size, uploaded_by, uploaded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.filename, `./uploads/${savedName}`, data.mimetype, buffer.length, uploadedById, now);

    if (operator) {
      createAuditEntry(
        id, '上传附件', voucher.status, voucher.status,
        operator.id, operator.display_name, operator.role,
        `上传附件：${data.filename}`
      );
    }

    return { id: result.lastInsertRowid, message: '附件上传成功' };
  });

  fastify.get('/api/service-vouchers/:id/attachments', async (request, reply) => {
    const { id } = request.params;
    const attachments = db.prepare(`
      SELECT a.*, u.display_name as uploader_name
      FROM voucher_attachments a
      LEFT JOIN users u ON a.uploaded_by = u.id
      WHERE a.voucher_id = ?
      ORDER BY a.uploaded_at DESC
    `).all(id);
    return attachments;
  });

  fastify.get('/api/attachments/:id/download', async (request, reply) => {
    const { id } = request.params;
    const attachment = db.prepare('SELECT * FROM voucher_attachments WHERE id = ?').get(id);
    if (!attachment) {
      return reply.status(404).send({ error: '附件不存在' });
    }
    const fullPath = path.join(__dirname, '..', '..', attachment.file_path);
    if (!fs.existsSync(fullPath)) {
      return reply.status(404).send({ error: '文件不存在' });
    }
    const stream = fs.createReadStream(fullPath);
    reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(attachment.file_name)}"`);
    reply.header('Content-Type', attachment.file_type || 'application/octet-stream');
    return reply.send(stream);
  });
}

module.exports = attachmentRoutes;

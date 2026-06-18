const path = require('path');
const fs = require('fs');
const { db } = require('../db');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

async function attachmentRoutes(fastify) {
  fastify.post('/api/service-vouchers/:id/attachments', async (request, reply) => {
    const { id } = request.params;
    const voucher = db.prepare('SELECT id FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!voucher) {
      return reply.status(404).send({ error: '服务单不存在' });
    }

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: '未上传文件' });
    }

    const buffer = await data.toBuffer();
    const ext = path.extname(data.filename || 'file');
    const savedName = `${id}_${Date.now()}${ext}`;
    const filePath = path.join(UPLOAD_DIR, savedName);
    fs.writeFileSync(filePath, buffer);

    const now = new Date().toISOString();
    const uploadedBy = data.fields?.uploaded_by?.value || null;

    const result = db.prepare(`
      INSERT INTO voucher_attachments (voucher_id, file_name, file_path, file_type, file_size, uploaded_by, uploaded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.filename, `./uploads/${savedName}`, data.mimetype, buffer.length, uploadedBy ? Number(uploadedBy) : null, now);

    return { id: result.lastInsertRowid, message: '附件上传成功' };
  });

  fastify.get('/api/service-vouchers/:id/attachments', async (request, reply) => {
    const { id } = request.params;
    const attachments = db.prepare('SELECT * FROM voucher_attachments WHERE voucher_id = ? ORDER BY uploaded_at DESC').all(id);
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

import { FastifyInstance } from 'fastify';
import { createWriteStream, existsSync, createReadStream } from 'fs';
import { join, extname } from 'path';
import { pipeline } from 'stream/promises';
import { randomUUID } from 'crypto';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

const UPLOADS_DIR = join(import.meta.dirname, '..', 'uploads');

export default async function attachmentRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.post('/', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: '请上传文件' });
    }

    const { complaint_id } = data.fields as any;
    if (!complaint_id) {
      return reply.code(400).send({ error: '缺少投诉工单ID' });
    }

    const complaint = db.prepare('SELECT id FROM complaints WHERE id = ?').get(complaint_id);
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }

    const ext = extname(data.filename);
    const storedName = `${randomUUID()}${ext}`;
    const filePath = join(UPLOADS_DIR, storedName);

    await pipeline(data.file, createWriteStream(filePath));

    const buffer = await data.toBuffer();
    const result = db.prepare(
      `INSERT INTO attachments (complaint_id, filename, original_name, file_path, file_size, mime_type, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      Number(complaint_id.value || complaint_id),
      storedName,
      data.filename,
      filePath,
      buffer.length,
      data.mimetype,
      request.user.id
    );

    return reply.code(201).send({
      id: result.lastInsertRowid,
      filename: storedName,
      originalName: data.filename,
      fileSize: buffer.length,
    });
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as any;

    if (!attachment) {
      return reply.code(404).send({ error: '附件不存在' });
    }

    if (!existsSync(attachment.file_path)) {
      return reply.code(404).send({ error: '文件已丢失' });
    }

    const stream = createReadStream(attachment.file_path);
    reply.header('Content-Type', attachment.mime_type);
    reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(attachment.original_name)}"`);
    return reply.send(stream);
  });
}

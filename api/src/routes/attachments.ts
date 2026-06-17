import { FastifyInstance } from 'fastify';
import { createWriteStream, existsSync, createReadStream, mkdirSync, statSync, readFileSync } from 'fs';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

const UPLOADS_DIR = join(import.meta.dirname, '..', 'uploads');
mkdirSync(UPLOADS_DIR, { recursive: true });

export default async function attachmentRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.post('/complaints/:complaintId/attachments', async (request, reply) => {
    const { complaintId } = request.params as { complaintId: string };

    const complaint = db.prepare('SELECT id FROM complaints WHERE id = ?').get(complaintId);
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }

    const multipartFiles = await request.saveRequestFiles();
    if (!multipartFiles || multipartFiles.length === 0) {
      return reply.code(400).send({ error: '请上传文件' });
    }

    const results: any[] = [];

    for (const file of multipartFiles) {
      const ext = extname(file.filename);
      const storedName = `${randomUUID()}${ext}`;
      const filePath = join(UPLOADS_DIR, storedName);

      const sourceBuffer = readFileSync(file.filepath);
      createWriteStream(filePath).write(sourceBuffer);

      const size = sourceBuffer.length;
      const result = db.prepare(
        `INSERT INTO attachments (complaint_id, filename, original_name, file_path, file_size, mime_type, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        Number(complaintId),
        storedName,
        file.filename,
        filePath,
        size,
        file.mimetype,
        request.user.id
      );

      results.push({
        id: result.lastInsertRowid,
        filename: file.filename,
        size,
      });
    }

    return reply.code(201).send(results);
  });

  app.get('/complaints/:complaintId/attachments', async (request, reply) => {
    const { complaintId } = request.params as { complaintId: string };

    const complaint = db.prepare('SELECT id FROM complaints WHERE id = ?').get(complaintId);
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }

    const attachments = db.prepare(
      `SELECT a.id, a.original_name, a.file_size, u.display_name as uploader_name
       FROM attachments a 
       LEFT JOIN users u ON a.uploaded_by = u.id 
       WHERE a.complaint_id = ? 
       ORDER BY a.created_at`
    ).all(complaintId) as any[];

    return attachments.map((a: any) => ({
      id: a.id,
      filename: a.original_name,
      size: a.file_size,
      uploader_name: a.uploader_name,
      url: `/api/attachments/${a.id}/download`,
    }));
  });

  app.get('/attachments/:id/download', async (request, reply) => {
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

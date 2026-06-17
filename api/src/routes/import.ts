import { FastifyInstance } from 'fastify';
import { parse as csvParse } from 'csv-parse/sync';
import * as xlsx from 'xlsx';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

function generateComplaintNo() {
  const now = new Date();
  const dateStr = now.getFullYear().toString().slice(2) +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9000) + 1000);
  return `TS${dateStr}${seq}`;
}

function parseFile(buffer: Buffer, filename: string): Record<string, string>[] {
  if (filename.endsWith('.csv')) {
    return csvParse(buffer.toString('utf-8'), { columns: true, skip_empty_lines: true, trim: true });
  }
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return xlsx.utils.sheet_to_json<Record<string, string>>(sheet);
}

function validateRow(row: Record<string, string>): string | null {
  if (!row['游客姓名'] && !row['tourist_name']) return '缺少游客姓名';
  if (!row['景区名称'] && !row['scenic_spot']) return '缺少景区名称';
  if (!row['投诉类型'] && !row['complaint_type']) return '缺少投诉类型';
  if (!row['投诉内容'] && !row['complaint_content']) return '缺少投诉内容';
  return null;
}

function normalizeRow(row: Record<string, string>) {
  return {
    tourist_name: row['游客姓名'] || row['tourist_name'] || '',
    tourist_phone: row['联系电话'] || row['tourist_phone'] || null,
    scenic_spot: row['景区名称'] || row['scenic_spot'] || '',
    complaint_type: row['投诉类型'] || row['complaint_type'] || '',
    complaint_content: row['投诉内容'] || row['complaint_content'] || '',
    priority: row['优先级'] || row['priority'] || 'normal',
  };
}

export default async function importRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.post('/upload', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: '请上传文件' });
    }

    const buffer = await data.toBuffer();
    const filename = data.filename;

    let rows: Record<string, string>[];
    try {
      rows = parseFile(buffer, filename);
    } catch (err) {
      return reply.code(400).send({ error: '文件解析失败，请检查文件格式' });
    }

    if (rows.length === 0) {
      return reply.code(400).send({ error: '文件内容为空' });
    }

    const importRecord = db.prepare(
      `INSERT INTO import_records (filename, total_rows, status, operated_by) VALUES (?, ?, 'processing', ?)`
    ).run(filename, rows.length, request.user.id);

    const importId = importRecord.lastInsertRowid as number;

    const newRows: any[] = [];
    const overwriteRows: any[] = [];
    const conflictRows: any[] = [];
    const errors: any[] = [];
    let successCount = 0;

    const insertStmt = db.prepare(
      `INSERT INTO complaints (complaint_no, tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, status, priority, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending_verify', ?, ?)`
    );

    const insertRecordStmt = db.prepare(
      `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, 'create', ?, '批量导入创建')`
    );

    const transaction = db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const validationError = validateRow(row);

        if (validationError) {
          errors.push({
            rowNumber: i + 2,
            rowData: JSON.stringify(row),
            errorMessage: validationError,
          });
          db.prepare(
            `INSERT INTO import_errors (import_id, row_number, row_data, error_message) VALUES (?, ?, ?, ?)`
          ).run(importId, i + 2, JSON.stringify(row), validationError);
          continue;
        }

        const normalized = normalizeRow(row);

        const existing = db.prepare(
          `SELECT id, version FROM complaints WHERE tourist_name = ? AND scenic_spot = ? AND complaint_content = ? ORDER BY created_at DESC LIMIT 1`
        ).get(normalized.tourist_name, normalized.scenic_spot, normalized.complaint_content) as any;

        if (existing) {
          overwriteRows.push({ ...normalized, existingId: existing.id, rowNumber: i + 2 });
        } else {
          try {
            const complaint_no = generateComplaintNo();
            const result = insertStmt.run(
              complaint_no, normalized.tourist_name, normalized.tourist_phone,
              normalized.scenic_spot, normalized.complaint_type, normalized.complaint_content,
              normalized.priority, request.user.id
            );
            insertRecordStmt.run(result.lastInsertRowid, request.user.id);
            newRows.push({ ...normalized, id: result.lastInsertRowid, complaint_no, rowNumber: i + 2 });
            successCount++;
          } catch (err: any) {
            errors.push({
              rowNumber: i + 2,
              rowData: JSON.stringify(row),
              errorMessage: err.message,
            });
            db.prepare(
              `INSERT INTO import_errors (import_id, row_number, row_data, error_message) VALUES (?, ?, ?, ?)`
            ).run(importId, i + 2, JSON.stringify(row), err.message);
          }
        }
      }
    });

    try {
      transaction();
      const failCount = errors.length;
      db.prepare(
        `UPDATE import_records SET success_count = ?, fail_count = ?, status = 'completed' WHERE id = ?`
      ).run(successCount, failCount, importId);
    } catch (err: any) {
      db.prepare(`UPDATE import_records SET status = 'failed' WHERE id = ?`).run(importId);
      return reply.code(500).send({ error: '导入过程中发生错误', detail: err.message });
    }

    return {
      importId,
      totalRows: rows.length,
      successCount,
      failCount: errors.length,
      newRows,
      overwriteRows,
      conflictRows,
      errors,
    };
  });

  app.post('/confirm', async (request, reply) => {
    const { importId, overwriteIds } = request.body as { importId: number; overwriteIds: number[] };

    if (!importId) {
      return reply.code(400).send({ error: '缺少导入记录ID' });
    }

    const importRecord = db.prepare('SELECT * FROM import_records WHERE id = ?').get(importId) as any;
    if (!importRecord) {
      return reply.code(404).send({ error: '导入记录不存在' });
    }

    if (overwriteIds && overwriteIds.length > 0) {
      for (const id of overwriteIds) {
        db.prepare(
          `UPDATE complaints SET status = 'pending_verify', version = version + 1, updated_at = datetime('now', 'localtime') WHERE id = ?`
        ).run(id);
      }
    }

    return { message: '导入已确认' };
  });

  app.post('/retry/:id', async (request, reply) => {
    const { id } = request.params as { id: string };

    const importRecord = db.prepare('SELECT * FROM import_records WHERE id = ?').get(id) as any;
    if (!importRecord) {
      return reply.code(404).send({ error: '导入记录不存在' });
    }

    const importErrors = db.prepare('SELECT * FROM import_errors WHERE import_id = ?').all(id) as any[];
    let retrySuccess = 0;

    for (const err of importErrors) {
      try {
        const row = JSON.parse(err.row_data);
        const normalized = normalizeRow(row);
        const complaint_no = generateComplaintNo();
        const result = db.prepare(
          `INSERT INTO complaints (complaint_no, tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, status, priority, created_by)
           VALUES (?, ?, ?, ?, ?, ?, 'pending_verify', ?, ?)`
        ).run(
          complaint_no, normalized.tourist_name, normalized.tourist_phone,
          normalized.scenic_spot, normalized.complaint_type, normalized.complaint_content,
          normalized.priority, request.user.id
        );
        db.prepare(
          `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, 'create', ?, '重试导入创建')`
        ).run(result.lastInsertRowid, request.user.id);
        db.prepare('DELETE FROM import_errors WHERE id = ?').run(err.id);
        retrySuccess++;
      } catch {
        continue;
      }
    }

    db.prepare(
      `UPDATE import_records SET success_count = success_count + ?, fail_count = fail_count - ? WHERE id = ?`
    ).run(retrySuccess, retrySuccess, id);

    return { message: '重试完成', retrySuccess };
  });

  app.get('/history', async (request) => {
    const { page = '1', pageSize = '20' } = request.query as any;
    const pageNum = Math.max(1, parseInt(page));
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize)));
    const offset = (pageNum - 1) * pageSizeNum;

    const total = (db.prepare('SELECT COUNT(*) as total FROM import_records').get() as any).total;
    const records = db.prepare(
      `SELECT ir.*, u.display_name as operator_name FROM import_records ir LEFT JOIN users u ON ir.operated_by = u.id ORDER BY ir.created_at DESC LIMIT ? OFFSET ?`
    ).all(pageSizeNum, offset);

    return { data: records, total, page: pageNum, pageSize: pageSizeNum };
  });
}

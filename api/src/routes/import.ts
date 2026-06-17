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

function createNotification(userId: number, title: string, content: string, type: string = 'info', complaintId?: number) {
  db.prepare(
    `INSERT INTO notifications (user_id, title, content, type, related_complaint_id) VALUES (?, ?, ?, ?, ?)`
  ).run(userId, title, content, type, complaintId || null);
}

function notifyComplaint(title: string, content: string, complaintId: number) {
  const dispatchers = db.prepare("SELECT id FROM users WHERE role = 'dispatcher'").all() as any[];
  for (const d of dispatchers) {
    createNotification(d.id, title, content, 'info', complaintId);
  }
  const managers = db.prepare("SELECT id FROM users WHERE role = 'manager'").all() as any[];
  for (const m of managers) {
    createNotification(m.id, title, content, 'info', complaintId);
  }
}

type ImportMode = 'new_only' | 'overwrite' | 'mixed';

export default async function importRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.post('/upload', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: '请上传文件' });
    }

    const fields = await data.fields;
    const modeField = fields?.mode as any;
    const mode: ImportMode = (modeField?.value as ImportMode) || 'mixed';

    if (!['new_only', 'overwrite', 'mixed'].includes(mode)) {
      return reply.code(400).send({ error: '无效的导入模式，仅支持 new_only/overwrite/mixed' });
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
      `INSERT INTO import_records (filename, total_rows, success_count, fail_count, status, operated_by) 
       VALUES (?, ?, 0, 0, 'processing', ?)`
    ).run(filename, rows.length, request.user.id);

    const importId = importRecord.lastInsertRowid as number;

    let insertedCount = 0;
    let updatedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    const conflictResults: { id: number; row_index: number; field: string; existing_value: string; new_value: string; complaint_id: number; resolved?: boolean }[] = [];
    const failedResults: { id: number; row_index: number; reason: string; data: string; retried?: boolean }[] = [];
    const createdComplaintIds: number[] = [];
    const updatedComplaintIds: number[] = [];

    const insertStmt = db.prepare(
      `INSERT INTO complaints (complaint_no, tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, status, priority, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending_verify', ?, ?)`
    );

    const updateStmt = db.prepare(
      `UPDATE complaints SET 
          tourist_phone = ?, 
          complaint_type = ?, 
          complaint_content = ?,
          priority = ?, 
          status = 'pending_verify', 
          version = version + 1, 
          updated_at = datetime('now', 'localtime') 
         WHERE id = ?`
    );

    const insertRecordStmt = db.prepare(
      `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, 'create', ?, '批量导入创建')`
    );

    const insertUpdateRecordStmt = db.prepare(
      `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, 'create', ?, '批量导入覆盖更新')`
    );

    const insertUpdateExceptionStmt = db.prepare(
      `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, 'conflict', '批量导入冲突覆盖')`
    );

    const insertConflictStmt = db.prepare(
      `INSERT INTO import_conflicts (import_id, row_number, complaint_id, field_name, existing_value, new_value, row_data)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    const insertErrorStmt = db.prepare(
      `INSERT INTO import_errors (import_id, row_number, row_data, error_message) VALUES (?, ?, ?, ?)`
    );

    const transaction = db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNumber = i + 2;
        const validationError = validateRow(row);

        if (validationError) {
          const errResult = insertErrorStmt.run(importId, rowNumber, JSON.stringify(row), validationError);
          failedResults.push({
            id: errResult.lastInsertRowid as number,
            row_index: rowNumber,
            reason: validationError,
            data: JSON.stringify(row),
            retried: false,
          });
          failedCount++;
          continue;
        }

        const normalized = normalizeRow(row);
        const existing = db.prepare(
          `SELECT id, complaint_no, complaint_content FROM complaints 
           WHERE tourist_name = ? AND scenic_spot = ? AND complaint_type = ? 
           ORDER BY created_at DESC LIMIT 1`
        ).get(normalized.tourist_name, normalized.scenic_spot, normalized.complaint_type) as any;

        if (existing) {
          if (mode === 'new_only') {
            const conflictMsg = `检测到同类投诉已存在（${existing.complaint_no}），仅新增模式下不创建`;
            const errResult = insertErrorStmt.run(importId, rowNumber, JSON.stringify(row), conflictMsg);
            failedResults.push({
              id: errResult.lastInsertRowid as number,
              row_index: rowNumber,
              reason: conflictMsg,
              data: JSON.stringify(row),
              retried: false,
            });
            failedCount++;
            continue;
          }

          if (mode === 'overwrite') {
            updateStmt.run(
              normalized.tourist_phone,
              normalized.complaint_type,
              normalized.complaint_content,
              normalized.priority,
              existing.id
            );
            insertUpdateRecordStmt.run(existing.id, request.user.id);
            insertUpdateExceptionStmt.run(existing.id);
            updatedComplaintIds.push(existing.id);
            conflictResults.push({
              id: 0,
              row_index: rowNumber,
              field: '投诉内容',
              existing_value: existing.complaint_content || '',
              new_value: normalized.complaint_content || '',
              complaint_id: existing.id,
              resolved: true,
            });
            updatedCount++;
            continue;
          }

          const conflictResult = insertConflictStmt.run(
            importId, rowNumber, existing.id,
            '投诉内容', existing.complaint_content, normalized.complaint_content,
            JSON.stringify(row)
          );
          conflictResults.push({
            id: conflictResult.lastInsertRowid as number,
            row_index: rowNumber,
            field: '投诉内容',
            existing_value: existing.complaint_content || '',
            new_value: normalized.complaint_content || '',
            complaint_id: existing.id,
            resolved: false,
          });
          conflictCount++;
        } else {
          try {
            const complaintNo = generateComplaintNo();
            const result = insertStmt.run(
              complaintNo, normalized.tourist_name, normalized.tourist_phone,
              normalized.scenic_spot, normalized.complaint_type, normalized.complaint_content,
              normalized.priority, request.user.id
            );
            const newId = result.lastInsertRowid as number;
            insertRecordStmt.run(newId, request.user.id);
            createdComplaintIds.push(newId);
            insertedCount++;
          } catch (err: any) {
            const errResult = insertErrorStmt.run(importId, rowNumber, JSON.stringify(row), err.message);
            failedResults.push({
              id: errResult.lastInsertRowid as number,
              row_index: rowNumber,
              reason: err.message,
              data: JSON.stringify(row),
              retried: false,
            });
            failedCount++;
          }
        }
      }
    });

    try {
      transaction();
      db.prepare(
        `UPDATE import_records SET success_count = ?, fail_count = ?, status = 'completed' WHERE id = ?`
      ).run(insertedCount + updatedCount, failedCount + conflictCount, importId);

      for (const cid of createdComplaintIds) {
        const c = db.prepare('SELECT complaint_no FROM complaints WHERE id = ?').get(cid) as any;
        if (c) {
          notifyComplaint('新投诉工单待处理', `批量导入新增工单 ${c.complaint_no}，请到责任分派列表查看`, cid);
        }
      }
      for (const cid of updatedComplaintIds) {
        const c = db.prepare('SELECT complaint_no FROM complaints WHERE id = ?').get(cid) as any;
        if (c) {
          notifyComplaint('投诉工单有更新', `批量导入覆盖更新工单 ${c.complaint_no}，请到责任分派列表查看`, cid);
        }
      }
    } catch (err: any) {
      db.prepare(`UPDATE import_records SET status = 'failed' WHERE id = ?`).run(importId);
      return reply.code(500).send({ error: '导入过程中发生错误', detail: err.message });
    }

    return {
      importId,
      mode,
      total: rows.length,
      inserted: insertedCount,
      updated: updatedCount,
      conflicts: conflictResults,
      failed: failedResults,
    };
  });

  app.post('/confirm', async (request, reply) => {
    const { importId, conflicts } = request.body as { importId: number; conflicts: { conflictId: number; resolved: boolean }[] };

    if (!importId) {
      return reply.code(400).send({ error: '缺少导入记录ID' });
    }

    const importRecord = db.prepare('SELECT * FROM import_records WHERE id = ?').get(importId) as any;
    if (!importRecord) {
      return reply.code(404).send({ error: '导入记录不存在' });
    }

    const unresolvedConflicts = db.prepare(
      `SELECT ic.* FROM import_conflicts ic WHERE ic.import_id = ? AND ic.resolved = 0`
    ).all(importId) as any[];

    let updatedCount = 0;
    const updatedComplaintIds: number[] = [];

    if (conflicts && conflicts.length > 0) {
      const insertRecordStmt = db.prepare(
        `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, 'create', ?, '批量导入覆盖更新')`
      );

      const insertExceptionStmt = db.prepare(
        `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, 'conflict', '批量导入冲突覆盖')`
      );

      const transaction = db.transaction(() => {
        for (const conflict of conflicts) {
          if (!conflict.resolved) continue;

          const conflictRow = unresolvedConflicts.find((c: any) => c.id === conflict.conflictId);
          if (!conflictRow) continue;

          const rowData = JSON.parse(conflictRow.row_data);
          const normalized = normalizeRow(rowData);

          db.prepare(
            `UPDATE complaints SET 
                tourist_phone = ?, 
                complaint_type = ?, 
                complaint_content = ?,
                priority = ?, 
                status = 'pending_verify', 
                version = version + 1, 
                updated_at = datetime('now', 'localtime') 
               WHERE id = ?`
          ).run(
            normalized.tourist_phone,
            normalized.complaint_type,
            normalized.complaint_content,
            normalized.priority,
            conflictRow.complaint_id
          );

          insertRecordStmt.run(conflictRow.complaint_id, request.user.id);
          insertExceptionStmt.run(conflictRow.complaint_id);
          db.prepare(`UPDATE import_conflicts SET resolved = 1 WHERE id = ?`).run(conflictRow.id);
          updatedCount++;
          updatedComplaintIds.push(conflictRow.complaint_id);
        }
      });

      try {
        transaction();
      } catch (err: any) {
        return reply.code(500).send({ error: '确认覆盖时发生错误', detail: err.message });
      }
    }

    db.prepare(
      `UPDATE import_records 
       SET success_count = success_count + ?, 
           fail_count = fail_count - ?,
           status = 'completed'
       WHERE id = ?`
    ).run(updatedCount, updatedCount, importId);

    for (const cid of updatedComplaintIds) {
      const c = db.prepare('SELECT complaint_no FROM complaints WHERE id = ?').get(cid) as any;
      if (c) {
        notifyComplaint('投诉工单有更新', `批量导入覆盖更新工单 ${c.complaint_no}，请到责任分派列表查看`, cid);
      }
    }

    const updatedConflicts = db.prepare(
      `SELECT ic.id, ic.row_number as row_index, ic.field_name as field, ic.existing_value, ic.new_value, ic.complaint_id, ic.resolved
       FROM import_conflicts ic WHERE ic.import_id = ? ORDER BY ic.row_number`
    ).all(importId) as any[];

    const updatedErrors = db.prepare(
      `SELECT ie.id, ie.row_number as row_index, ie.error_message as reason, ie.row_data as data, ie.retried
       FROM import_errors ie WHERE ie.import_id = ? ORDER BY ie.row_number`
    ).all(importId) as any[];

    const updatedRecord = db.prepare('SELECT * FROM import_records WHERE id = ?').get(importId) as any;

    return {
      message: '导入已确认',
      updated: updatedCount,
      importId,
      total: updatedRecord.total_rows,
      inserted: updatedRecord.success_count - updatedCount,
      updatedCount,
      conflicts: updatedConflicts.map((c: any) => ({
        id: c.id,
        row_index: c.row_index,
        field: c.field,
        existing_value: c.existing_value,
        new_value: c.new_value,
        complaint_id: c.complaint_id,
        resolved: !!c.resolved,
      })),
      failed: updatedErrors.map((e: any) => ({
        id: e.id,
        row_index: e.row_index,
        reason: e.reason,
        data: e.data,
        retried: !!e.retried,
      })),
    };
  });

  app.post('/retry/:errorId', async (request, reply) => {
    const { errorId } = request.params as { errorId: string };
    const body = request.body as { corrections?: Record<string, string> } | undefined;
    const corrections = body?.corrections || {};

    const errorRow = db.prepare('SELECT * FROM import_errors WHERE id = ?').get(errorId) as any;
    if (!errorRow) {
      return reply.code(404).send({ error: '失败记录不存在' });
    }

    const importId = errorRow.import_id;
    let success = false;
    let newComplaintId: number | null = null;
    let newComplaintNo: string | null = null;
    let retryErrorMsg: string | null = null;

    const originalData = JSON.parse(errorRow.row_data) as Record<string, string>;
    const mergedData = { ...originalData, ...corrections };

    const validationError = validateRow(mergedData);
    if (validationError) {
      retryErrorMsg = validationError;
      db.prepare(
        `INSERT INTO import_retries (import_error_id, import_id, corrected_data, success, error_message) VALUES (?, ?, ?, 0, ?)`
      ).run(errorRow.id, importId, JSON.stringify(mergedData), retryErrorMsg);

      const allErrors = db.prepare(
        `SELECT ie.id, ie.row_number as row_index, ie.error_message as reason, ie.row_data as data, ie.retried
         FROM import_errors ie WHERE ie.import_id = ? ORDER BY ie.row_number`
      ).all(importId) as any[];

      return {
        success: false,
        message: `补正校验未通过: ${retryErrorMsg}`,
        newComplaintId: null,
        complaint_no: null,
        failed: allErrors.map((e: any) => ({
          id: e.id,
          row_index: e.row_index,
          reason: e.reason,
          data: e.data,
          retried: !!e.retried,
        })),
      };
    }

    const normalized = normalizeRow(mergedData);

    try {
      const complaintNo = generateComplaintNo();

      const result = db.prepare(
        `INSERT INTO complaints (complaint_no, tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, status, priority, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'pending_verify', ?, ?)`
      ).run(
        complaintNo, normalized.tourist_name, normalized.tourist_phone,
        normalized.scenic_spot, normalized.complaint_type, normalized.complaint_content,
        normalized.priority, request.user.id
      );

      newComplaintId = result.lastInsertRowid as number;
      newComplaintNo = complaintNo;

      db.prepare(
        `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, 'create', ?, '重试导入创建')`
      ).run(newComplaintId, request.user.id);

      db.prepare(
        `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, 'missing_evidence', '导入失败后补正重试创建')`
      ).run(newComplaintId);

      db.prepare(
        `INSERT INTO import_retries (import_error_id, import_id, corrected_data, success, new_complaint_id) VALUES (?, ?, ?, 1, ?)`
      ).run(errorRow.id, importId, JSON.stringify(mergedData), newComplaintId);

      db.prepare(
        `UPDATE import_errors SET retried = 1 WHERE id = ?`
      ).run(errorRow.id);

      db.prepare(
        `UPDATE import_records SET success_count = success_count + 1, fail_count = fail_count - 1 WHERE id = ?`
      ).run(importId);

      notifyComplaint('新投诉工单待处理', `重试导入新增工单 ${complaintNo}，请到责任分派列表查看`, newComplaintId);

      success = true;
    } catch (err: any) {
      retryErrorMsg = err.message || '重试失败';
      db.prepare(
        `INSERT INTO import_retries (import_error_id, import_id, corrected_data, success, error_message) VALUES (?, ?, ?, 0, ?)`
      ).run(errorRow.id, importId, JSON.stringify(mergedData), retryErrorMsg);
    }

    const updatedErrors = db.prepare(
      `SELECT ie.id, ie.row_number as row_index, ie.error_message as reason, ie.row_data as data, ie.retried
       FROM import_errors ie WHERE ie.import_id = ? ORDER BY ie.row_number`
    ).all(importId) as any[];

    return {
      success,
      message: success ? '重试成功' : `重试失败: ${retryErrorMsg}`,
      newComplaintId,
      complaint_no: newComplaintNo,
      failed: updatedErrors.map((e: any) => ({
        id: e.id,
        row_index: e.row_index,
        reason: e.reason,
        data: e.data,
        retried: !!e.retried,
      })),
    };
  });

  app.get('/history', async () => {
    const records = db.prepare(
      `SELECT ir.id, ir.filename, ir.total_rows as total, ir.success_count as success, ir.fail_count as failed, ir.status, ir.created_at
       FROM import_records ir 
       ORDER BY ir.created_at DESC`
    ).all() as any[];

    return records;
  });

  app.get('/:importId/details', async (request, reply) => {
    const { importId } = request.params as { importId: string };

    const importRecord = db.prepare('SELECT * FROM import_records WHERE id = ?').get(importId) as any;
    if (!importRecord) {
      return reply.code(404).send({ error: '导入记录不存在' });
    }

    const conflicts = db.prepare(
      `SELECT ic.id, ic.row_number as row_index, ic.field_name as field, ic.existing_value, ic.new_value, ic.complaint_id, ic.resolved
       FROM import_conflicts ic WHERE ic.import_id = ? ORDER BY ic.row_number`
    ).all(importId) as any[];

    const errors = db.prepare(
      `SELECT ie.id, ie.row_number as row_index, ie.error_message as reason, ie.row_data as data, ie.retried
       FROM import_errors ie WHERE ie.import_id = ? ORDER BY ie.row_number`
    ).all(importId) as any[];

    const retries = db.prepare(
      `SELECT ir.id, ir.import_error_id, ir.corrected_data, ir.success, ir.new_complaint_id, ir.error_message, ir.created_at
       FROM import_retries ir WHERE ir.import_id = ? ORDER BY ir.created_at`
    ).all(importId) as any[];

    const resolvedConflictCount = conflicts.filter((c: any) => c.resolved).length;

    return {
      importId: importRecord.id,
      filename: importRecord.filename,
      total: importRecord.total_rows,
      inserted: importRecord.success_count - resolvedConflictCount,
      updated: resolvedConflictCount,
      status: importRecord.status,
      conflicts: conflicts.map((c: any) => ({
        id: c.id,
        row_index: c.row_index,
        field: c.field,
        existing_value: c.existing_value,
        new_value: c.new_value,
        complaint_id: c.complaint_id,
        resolved: !!c.resolved,
      })),
      failed: errors.map((e: any) => ({
        id: e.id,
        row_index: e.row_index,
        reason: e.reason,
        data: e.data,
        retried: !!e.retried,
      })),
      retries: retries.map((r: any) => ({
        id: r.id,
        import_error_id: r.import_error_id,
        corrected_data: r.corrected_data,
        success: !!r.success,
        new_complaint_id: r.new_complaint_id,
        error_message: r.error_message,
        created_at: r.created_at,
      })),
    };
  });
}

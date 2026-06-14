import { db } from '../db/index.js';
import type { LossRecord, LossRecordDetail } from '../../shared/types.js';

function mapRow(row: any): LossRecord {
  return {
    id: row.id,
    recordNo: row.record_no,
    productName: row.product_name,
    productCategory: row.product_category,
    lossQuantity: row.loss_quantity,
    lossAmount: row.loss_amount,
    lossReason: row.loss_reason,
    exceptionType: row.exception_type,
    status: row.status,
    businessModule: row.business_module,
    currentHandler: row.current_handler,
    currentHandlerRole: row.current_handler_role,
    createdBy: row.created_by,
    deadline: row.deadline,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findAll(filters: {
  status?: string;
  module?: string;
  group?: string;
  keyword?: string;
  handlerRole?: string;
  handlerName?: string;
}): LossRecord[] {
  let sql = 'SELECT * FROM loss_records WHERE 1=1';
  const params: any[] = [];

  if (filters.status) {
    sql += ' AND status = ?';
    params.push(filters.status);
  }

  if (filters.module) {
    sql += ' AND business_module = ?';
    params.push(filters.module);
  }

  if (filters.keyword) {
    sql += ' AND (product_name LIKE ? OR record_no LIKE ? OR loss_reason LIKE ?)';
    const kw = `%${filters.keyword}%`;
    params.push(kw, kw, kw);
  }

  if (filters.handlerRole) {
    sql += ' AND current_handler_role = ?';
    params.push(filters.handlerRole);
  }

  if (filters.handlerName) {
    sql += ' AND current_handler = ?';
    params.push(filters.handlerName);
  }

  if (filters.group) {
    const now = new Date();
    const hours48 = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const hours48Str = hours48.toISOString().replace('T', ' ').substring(0, 19);
    const nowStr = now.toISOString().replace('T', ' ').substring(0, 19);

    if (filters.group === '正常') {
      sql += ' AND deadline > ? AND status != ?';
      params.push(hours48Str, '已归档');
    } else if (filters.group === '临期') {
      sql += ' AND deadline <= ? AND deadline > ? AND status != ?';
      params.push(hours48Str, nowStr, '已归档');
    } else if (filters.group === '逾期') {
      sql += ' AND deadline <= ? AND status != ?';
      params.push(nowStr, '已归档');
    }
  }

  sql += ' ORDER BY updated_at DESC';

  const rows = db.prepare(sql).all(...params);
  return rows.map(mapRow);
}

export function findById(id: string): LossRecordDetail | null {
  const row = db.prepare('SELECT * FROM loss_records WHERE id = ?').get(id);
  if (!row) return null;

  const record = mapRow(row);

  const attachments = db.prepare('SELECT * FROM attachments WHERE record_id = ? ORDER BY uploaded_at DESC').all(id);

  const processingRows = db.prepare('SELECT * FROM processing_records WHERE record_id = ? ORDER BY created_at ASC').all(id);
  const processingRecords = processingRows.map((pr: any) => {
    const prAttachments = db.prepare('SELECT * FROM processing_attachments WHERE processing_id = ? ORDER BY uploaded_at DESC').all(pr.id);
    return {
      id: pr.id,
      recordId: pr.record_id,
      handlerName: pr.handler_name,
      handlerRole: pr.handler_role,
      action: pr.action,
      opinion: pr.opinion || '',
      auditNote: pr.audit_note || '',
      attachments: prAttachments.map((pa: any) => ({
        id: pa.id,
        processingId: pa.processing_id,
        fileName: pa.file_name,
        fileUrl: pa.file_url,
        uploadedBy: pa.uploaded_by,
        uploadedAt: pa.uploaded_at,
      })),
      createdAt: pr.created_at,
    };
  });

  const auditNotes = db.prepare('SELECT * FROM audit_notes WHERE record_id = ? ORDER BY created_at ASC').all(id).map((an: any) => ({
    id: an.id,
    recordId: an.record_id,
    content: an.content,
    createdBy: an.created_by,
    createdAt: an.created_at,
  }));

  return {
    ...record,
    attachments: attachments.map((a: any) => ({
      id: a.id,
      recordId: a.record_id,
      fileName: a.file_name,
      fileUrl: a.file_url,
      uploadedBy: a.uploaded_by,
      uploadedAt: a.uploaded_at,
    })),
    processingRecords,
    auditNotes,
  };
}

export function create(record: {
  id: string;
  recordNo: string;
  productName: string;
  productCategory: string;
  lossQuantity: number;
  lossAmount: number;
  lossReason: string;
  exceptionType: string | null;
  status: string;
  businessModule: string;
  currentHandler: string;
  currentHandlerRole: string;
  createdBy: string;
  deadline: string;
}): LossRecord {
  db.prepare(`
    INSERT INTO loss_records (id, record_no, product_name, product_category, loss_quantity, loss_amount, loss_reason, exception_type, status, business_module, current_handler, current_handler_role, created_by, deadline, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now','localtime'), datetime('now','localtime'))
  `).run(
    record.id, record.recordNo, record.productName, record.productCategory,
    record.lossQuantity, record.lossAmount, record.lossReason, record.exceptionType,
    record.status, record.businessModule, record.currentHandler, record.currentHandlerRole,
    record.createdBy, record.deadline
  );

  const row = db.prepare('SELECT * FROM loss_records WHERE id = ?').get(record.id);
  return mapRow(row);
}

export function update(id: string, data: Partial<{
  productName: string;
  productCategory: string;
  lossQuantity: number;
  lossAmount: number;
  lossReason: string;
  exceptionType: string | null;
  status: string;
  businessModule: string;
  currentHandler: string;
  currentHandlerRole: string;
  deadline: string;
  version: number;
}>): LossRecord {
  const fields: string[] = [];
  const params: any[] = [];

  const fieldMap: Record<string, string> = {
    productName: 'product_name',
    productCategory: 'product_category',
    lossQuantity: 'loss_quantity',
    lossAmount: 'loss_amount',
    lossReason: 'loss_reason',
    exceptionType: 'exception_type',
    status: 'status',
    businessModule: 'business_module',
    currentHandler: 'current_handler',
    currentHandlerRole: 'current_handler_role',
    deadline: 'deadline',
    version: 'version',
  };

  for (const [key, col] of Object.entries(fieldMap)) {
    if ((data as any)[key] !== undefined) {
      fields.push(`${col} = ?`);
      params.push((data as any)[key]);
    }
  }

  if (fields.length === 0) {
    const row = db.prepare('SELECT * FROM loss_records WHERE id = ?').get(id);
    return mapRow(row);
  }

  fields.push("updated_at = datetime('now','localtime')");
  params.push(id);

  db.prepare(`UPDATE loss_records SET ${fields.join(', ')} WHERE id = ?`).run(...params);

  const row = db.prepare('SELECT * FROM loss_records WHERE id = ?').get(id);
  return mapRow(row);
}

export function incrementVersion(id: string): number {
  db.prepare("UPDATE loss_records SET version = version + 1, updated_at = datetime('now','localtime') WHERE id = ?").run(id);
  const row = db.prepare('SELECT version FROM loss_records WHERE id = ?').get(id) as any;
  return row.version;
}

export function countByStatus(): Record<string, number> {
  const rows = db.prepare('SELECT status, COUNT(*) as count FROM loss_records GROUP BY status').all() as any[];
  const result: Record<string, number> = {};
  for (const row of rows) {
    result[row.status] = row.count;
  }
  return result;
}

export function getRawById(id: string): any {
  return db.prepare('SELECT * FROM loss_records WHERE id = ?').get(id);
}

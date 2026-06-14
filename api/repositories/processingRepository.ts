import { db } from '../db/index.js';
import type { ProcessingRecord, Attachment, ProcessingAttachment } from '../../shared/types.js';

export function createProcessingRecord(data: {
  id: string;
  recordId: string;
  handlerName: string;
  handlerRole: string;
  action: string;
  opinion: string;
  auditNote: string;
}): ProcessingRecord {
  db.prepare(`
    INSERT INTO processing_records (id, record_id, handler_name, handler_role, action, opinion, audit_note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now','localtime'))
  `).run(data.id, data.recordId, data.handlerName, data.handlerRole, data.action, data.opinion, data.auditNote);

  const row = db.prepare('SELECT * FROM processing_records WHERE id = ?').get(data.id) as any;
  return {
    id: row.id,
    recordId: row.record_id,
    handlerName: row.handler_name,
    handlerRole: row.handler_role,
    action: row.action,
    opinion: row.opinion || '',
    auditNote: row.audit_note || '',
    attachments: [],
    createdAt: row.created_at,
  };
}

export function findByRecordId(recordId: string): ProcessingRecord[] {
  const rows = db.prepare('SELECT * FROM processing_records WHERE record_id = ? ORDER BY created_at ASC').all(recordId) as any[];
  return rows.map(row => {
    const attachments = db.prepare('SELECT * FROM processing_attachments WHERE processing_id = ? ORDER BY uploaded_at DESC').all(row.id) as any[];
    return {
      id: row.id,
      recordId: row.record_id,
      handlerName: row.handler_name,
      handlerRole: row.handler_role,
      action: row.action,
      opinion: row.opinion || '',
      auditNote: row.audit_note || '',
      attachments: attachments.map(pa => ({
        id: pa.id,
        processingId: pa.processing_id,
        fileName: pa.file_name,
        fileUrl: pa.file_url,
        uploadedBy: pa.uploaded_by,
        uploadedAt: pa.uploaded_at,
      })),
      createdAt: row.created_at,
    };
  });
}

export function createAttachment(data: {
  id: string;
  recordId: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string;
}): Attachment {
  db.prepare(`
    INSERT INTO attachments (id, record_id, file_name, file_url, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, datetime('now','localtime'))
  `).run(data.id, data.recordId, data.fileName, data.fileUrl, data.uploadedBy);

  const row = db.prepare('SELECT * FROM attachments WHERE id = ?').get(data.id) as any;
  return {
    id: row.id,
    recordId: row.record_id,
    fileName: row.file_name,
    fileUrl: row.file_url,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  };
}

export function findAttachmentsByRecordId(recordId: string): Attachment[] {
  const rows = db.prepare('SELECT * FROM attachments WHERE record_id = ? ORDER BY uploaded_at DESC').all(recordId) as any[];
  return rows.map(row => ({
    id: row.id,
    recordId: row.record_id,
    fileName: row.file_name,
    fileUrl: row.file_url,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  }));
}

export function createProcessingAttachment(data: {
  id: string;
  processingId: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string;
}): ProcessingAttachment {
  db.prepare(`
    INSERT INTO processing_attachments (id, processing_id, file_name, file_url, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, datetime('now','localtime'))
  `).run(data.id, data.processingId, data.fileName, data.fileUrl, data.uploadedBy);

  const row = db.prepare('SELECT * FROM processing_attachments WHERE id = ?').get(data.id) as any;
  return {
    id: row.id,
    processingId: row.processing_id,
    fileName: row.file_name,
    fileUrl: row.file_url,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  };
}

export function findAttachmentsByProcessingId(processingId: string): ProcessingAttachment[] {
  const rows = db.prepare('SELECT * FROM processing_attachments WHERE processing_id = ? ORDER BY uploaded_at DESC').all(processingId) as any[];
  return rows.map(row => ({
    id: row.id,
    processingId: row.processing_id,
    fileName: row.file_name,
    fileUrl: row.file_url,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  }));
}

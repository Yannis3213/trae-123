import { db } from '../db/index.js';
import type { AuditNote } from '../../shared/types.js';

export function create(data: {
  id: string;
  recordId: string;
  content: string;
  createdBy: string;
}): AuditNote {
  db.prepare(`
    INSERT INTO audit_notes (id, record_id, content, created_by, created_at)
    VALUES (?, ?, ?, ?, datetime('now','localtime'))
  `).run(data.id, data.recordId, data.content, data.createdBy);

  const row = db.prepare('SELECT * FROM audit_notes WHERE id = ?').get(data.id) as any;
  return {
    id: row.id,
    recordId: row.record_id,
    content: row.content,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export function findByRecordId(recordId: string): AuditNote[] {
  const rows = db.prepare('SELECT * FROM audit_notes WHERE record_id = ? ORDER BY created_at ASC').all(recordId) as any[];
  return rows.map(row => ({
    id: row.id,
    recordId: row.record_id,
    content: row.content,
    createdBy: row.created_by,
    createdAt: row.created_at,
  }));
}

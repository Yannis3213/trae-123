import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database/database.module';

@Injectable()
export class AuditService {
  private db: Database.Database;

  constructor() {
    this.db = getDatabase();
  }

  canViewDeclaration(user: { id: string; role: string }, decl: any): boolean {
    if (user.role === 'risk_manager') {
      return true;
    }
    if (user.role === 'customer_manager') {
      return decl.creator_id === user.id;
    }
    if (user.role === 'transaction_specialist') {
      return decl.assignee_id === user.id || decl.status === 'pending';
    }
    return false;
  }

  getAuditRecords(declarationId: string, user: { id: string; role: string }) {
    const decl = this.db.prepare('SELECT * FROM declarations WHERE id = ?').get(declarationId);
    if (!decl) {
      throw new NotFoundException('申报单不存在');
    }
    if (!this.canViewDeclaration(user, decl)) {
      throw new ForbiddenException('您无权查看此申报单的审核记录');
    }

    const processRecords = this.db.prepare(
      `SELECT p.*, u.display_name as operator_name FROM process_records p LEFT JOIN users u ON p.operator_id = u.id WHERE p.declaration_id = ? ORDER BY p.created_at ASC`
    ).all(declarationId);

    const auditNotes = this.db.prepare(
      `SELECT n.*, u.display_name as author_name FROM audit_notes n LEFT JOIN users u ON n.author_id = u.id WHERE n.declaration_id = ? ORDER BY n.created_at ASC`
    ).all(declarationId);

    const exceptionReasons = this.db.prepare(
      `SELECT e.*, u.display_name as recorder_name FROM exception_reasons e LEFT JOIN users u ON e.recorded_by = u.id WHERE e.declaration_id = ? ORDER BY e.recorded_at ASC`
    ).all(declarationId);

    return {
      process_records: processRecords,
      audit_notes: auditNotes,
      exception_reasons: exceptionReasons,
    };
  }

  addNote(declarationId: string, content: string, authorId: string, user: { id: string; role: string }) {
    const decl = this.db.prepare('SELECT * FROM declarations WHERE id = ?').get(declarationId);
    if (!decl) {
      throw new NotFoundException('申报单不存在');
    }
    if (!this.canViewDeclaration(user, decl)) {
      throw new ForbiddenException('您无权为此申报单添加审核备注');
    }

    const id = uuidv4();
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    this.db.prepare(
      `INSERT INTO audit_notes (id, declaration_id, content, author_id, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(id, declarationId, content, authorId, now);
    return this.db.prepare('SELECT n.*, u.display_name as author_name FROM audit_notes n LEFT JOIN users u ON n.author_id = u.id WHERE n.id = ?').get(id);
  }
}

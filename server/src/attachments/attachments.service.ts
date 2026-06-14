import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database/database.module';

@Injectable()
export class AttachmentsService {
  private db: Database.Database;

  constructor() {
    this.db = getDatabase();
  }

  canModifyAttachments(decl: any, user: { id: string; role: string }): boolean {
    if (user.role === 'transaction_specialist') {
      return decl.assignee_id === user.id;
    }
    if (user.role === 'customer_manager') {
      return decl.creator_id === user.id && decl.status === 'pending';
    }
    return false;
  }

  create(data: {
    declaration_id: string;
    file_name: string;
    file_type: string;
    file_size: number;
    category: string;
    uploaded_by: string;
    user: { id: string; role: string };
  }) {
    const decl = this.db.prepare('SELECT * FROM declarations WHERE id = ?').get(data.declaration_id) as any;
    if (!decl) {
      throw new NotFoundException('申报单不存在');
    }

    if (!this.canModifyAttachments(decl, data.user)) {
      throw new ForbiddenException('您无权上传此申报单的附件');
    }

    const id = uuidv4();
    this.db.prepare(
      `INSERT INTO attachments (id, declaration_id, file_name, file_type, file_size, category, uploaded_by, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(id, data.declaration_id, data.file_name, data.file_type, data.file_size, data.category, data.uploaded_by);

    return this.db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
  }

  remove(id: string, user: { id: string; role: string }) {
    const attachment = this.db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as any;
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }

    const decl = this.db.prepare('SELECT * FROM declarations WHERE id = ?').get(attachment.declaration_id) as any;
    if (!this.canModifyAttachments(decl, user)) {
      throw new ForbiddenException('您无权删除此附件');
    }

    this.db.prepare('DELETE FROM attachments WHERE id = ?').run(id);
    return { success: true };
  }
}

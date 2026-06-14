import { Injectable, NotFoundException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database/database.module';

@Injectable()
export class AttachmentsService {
  private db: Database.Database;

  constructor() {
    this.db = getDatabase();
  }

  create(data: {
    declaration_id: string;
    file_name: string;
    file_type: string;
    file_size: number;
    category: string;
    uploaded_by: string;
  }) {
    const decl = this.db.prepare('SELECT id FROM declarations WHERE id = ?').get(data.declaration_id);
    if (!decl) {
      throw new NotFoundException('申报单不存在');
    }

    const id = uuidv4();
    this.db.prepare(
      `INSERT INTO attachments (id, declaration_id, file_name, file_type, file_size, category, uploaded_by, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(id, data.declaration_id, data.file_name, data.file_type, data.file_size, data.category, data.uploaded_by);

    return this.db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
  }

  remove(id: string, userId: string) {
    const attachment = this.db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as any;
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }

    this.db.prepare('DELETE FROM attachments WHERE id = ?').run(id);
    return { success: true };
  }
}

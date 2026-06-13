import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { type ProcessingRecordRow, type AbnormalReasonRow } from '../shared/types.js';

@Injectable()
export class AuditService {
  constructor(private dbService: DatabaseService) {}

  findProcessingRecordsByCheckId(checkId: string): ProcessingRecordRow[] {
    return this.dbService.query<ProcessingRecordRow>(
      'SELECT * FROM processing_record WHERE check_id = ? ORDER BY created_at ASC',
      [checkId],
    );
  }

  findAbnormalReasonsByCheckId(checkId: string): AbnormalReasonRow[] {
    return this.dbService.query<AbnormalReasonRow>(
      'SELECT * FROM abnormal_reason WHERE check_id = ? ORDER BY created_at ASC',
      [checkId],
    );
  }

  findAllAbnormalReasons(filters?: {
    category?: string;
    checkId?: string;
  }): AbnormalReasonRow[] {
    let sql = 'SELECT * FROM abnormal_reason WHERE 1=1';
    const params: any[] = [];
    if (filters?.category) {
      sql += ' AND category = ?';
      params.push(filters.category);
    }
    if (filters?.checkId) {
      sql += ' AND check_id = ?';
      params.push(filters.checkId);
    }
    sql += ' ORDER BY created_at DESC';
    return this.dbService.query<AbnormalReasonRow>(sql, params);
  }
}

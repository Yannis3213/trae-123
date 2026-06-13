import { Injectable, Inject } from '@nestjs/common';

@Injectable()
export class AuditService {
  constructor(@Inject('DATABASE_CONNECTION') private db: any) {}

  findAll(query: { reportId?: string; operatorId?: string; action?: string; startDate?: string; endDate?: string; page?: number; pageSize?: number }) {
    const { reportId, operatorId, action, startDate, endDate, page = 1, pageSize = 20 } = query;
    const conditions: string[] = [];
    const params: any[] = [];

    if (reportId) {
      conditions.push('reportId = ?');
      params.push(reportId);
    }
    if (operatorId) {
      conditions.push('operatorId = ?');
      params.push(operatorId);
    }
    if (action) {
      conditions.push('action = ?');
      params.push(action);
    }
    if (startDate) {
      conditions.push('createdAt >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('createdAt <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const countRow = this.db.prepare(`SELECT COUNT(*) as total FROM audit_logs ${whereClause}`).get(...params) as any;
    const total = countRow.total;
    const offset = (page - 1) * pageSize;
    const data = this.db.prepare(`SELECT * FROM audit_logs ${whereClause} ORDER BY createdAt DESC LIMIT ? OFFSET ?`).all(...params, pageSize, offset);

    return { data, total, page, pageSize };
  }

  findByReportId(reportId: string) {
    return this.db.prepare('SELECT * FROM audit_logs WHERE reportId = ? ORDER BY createdAt ASC').all(reportId);
  }

  exportAll(query: { reportId?: string; operatorId?: string; action?: string; startDate?: string; endDate?: string }) {
    const { reportId, operatorId, action, startDate, endDate } = query;
    const conditions: string[] = [];
    const params: any[] = [];

    if (reportId) { conditions.push('reportId = ?'); params.push(reportId); }
    if (operatorId) { conditions.push('operatorId = ?'); params.push(operatorId); }
    if (action) { conditions.push('action = ?'); params.push(action); }
    if (startDate) { conditions.push('createdAt >= ?'); params.push(startDate); }
    if (endDate) { conditions.push('createdAt <= ?'); params.push(endDate); }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const data = this.db.prepare(`SELECT * FROM audit_logs ${whereClause} ORDER BY createdAt DESC`).all(...params);

    return {
      exportTime: new Date().toISOString(),
      filterCriteria: query,
      total: data.length,
      data,
    };
  }
}

import { Injectable } from '@nestjs/common';
import DatabaseService from '../../common/database';
import { CreateAuditLogDto, QueryAuditLogDto } from './audit-log.dto';

@Injectable()
export class AuditLogService {
  private db: any;

  constructor(private readonly dbService: DatabaseService) {
    this.db = this.dbService.db;
  }

  findByApplicationId(applicationId: number) {
    const stmt = this.db.prepare(
      'SELECT * FROM audit_logs WHERE application_id = ? ORDER BY created_at DESC',
    );
    return stmt.all(applicationId);
  }

  findAll(query: QueryAuditLogDto) {
    const page = Number(query.page) || 1;
    const pageSize = Number(query.pageSize) || 10;
    const { application_no, operator_role, action, dateFrom, dateTo } = query;

    const conditions: string[] = [];
    const params: any[] = [];

    if (application_no) {
      conditions.push('application_no LIKE ?');
      params.push(`%${application_no}%`);
    }

    if (operator_role) {
      conditions.push('operator_role = ?');
      params.push(operator_role);
    }

    if (action) {
      conditions.push('action = ?');
      params.push(action);
    }

    if (dateFrom) {
      conditions.push('created_at >= ?');
      params.push(dateFrom);
    }

    if (dateTo) {
      conditions.push('created_at <= ?');
      params.push(dateTo);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countStmt = this.db.prepare(`SELECT COUNT(*) as total FROM audit_logs ${whereClause}`);
    const { total } = countStmt.get(...params) as { total: number };

    const offset = (page - 1) * pageSize;
    const dataStmt = this.db.prepare(
      `SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    );
    const data = dataStmt.all(...params, pageSize, offset);

    return { data, total, page, pageSize };
  }

  create(logData: CreateAuditLogDto) {
    const {
      application_id,
      application_no,
      operator,
      operator_role,
      action,
      old_status,
      new_status,
      old_handler,
      new_handler,
      exception_reason,
      failure_reason,
      notes,
      version,
    } = logData;

    const stmt = this.db.prepare(`
      INSERT INTO audit_logs (
        application_id, application_no, operator, operator_role,
        action, old_status, new_status, old_handler, new_handler,
        exception_reason, failure_reason, notes, version, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const created_at = new Date().toISOString();
    const result = stmt.run(
      application_id,
      application_no,
      operator,
      operator_role,
      action,
      old_status ?? null,
      new_status ?? null,
      old_handler ?? null,
      new_handler ?? null,
      exception_reason ?? null,
      failure_reason ?? null,
      notes ?? null,
      version ?? 1,
      created_at,
    );

    return this.db.prepare('SELECT * FROM audit_logs WHERE id = ?').get(result.lastInsertRowid);
  }

  getApplicationTimeline(applicationId: number) {
    const stmt = this.db.prepare(
      'SELECT * FROM audit_logs WHERE application_id = ? ORDER BY created_at ASC',
    );
    const logs = stmt.all(applicationId);

    return logs.map((log: any) => {
      const details: string[] = [];
      if (log.old_status && log.new_status) {
        details.push(`状态变更: ${log.old_status} → ${log.new_status}`);
      }
      if (log.old_handler && log.new_handler) {
        details.push(`处理人变更: ${log.old_handler} → ${log.new_handler}`);
      }
      if (log.exception_reason) {
        details.push(`异常原因: ${log.exception_reason}`);
      }
      if (log.failure_reason) {
        details.push(`失败原因: ${log.failure_reason}`);
      }
      if (log.notes) {
        details.push(log.notes);
      }

      return {
        time: log.created_at,
        operator: log.operator,
        role: log.operator_role,
        action: log.action,
        detail: details.join('；'),
      };
    });
  }
}

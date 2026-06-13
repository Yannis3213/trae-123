import { Injectable, Inject } from '@nestjs/common';

@Injectable()
export class ExportService {
  constructor(@Inject('DATABASE_CONNECTION') private db: any) {}

  exportReports(query: { status?: string; module?: string; creatorId?: string; startDate?: string; endDate?: string; search?: string; currentHandlerId?: string }) {
    const { status, module, creatorId, currentHandlerId, startDate, endDate, search } = query;
    const conditions: string[] = [];
    const params: any[] = [];

    if (status) {
      if (status.includes(',')) {
        const statuses = status.split(',');
        conditions.push(`status IN (${statuses.map(() => '?').join(', ')})`);
        params.push(...statuses);
      } else {
        conditions.push('status = ?');
        params.push(status);
      }
    }
    if (module) { conditions.push('module = ?'); params.push(module); }
    if (creatorId) { conditions.push('creatorId = ?'); params.push(creatorId); }
    if (currentHandlerId) { conditions.push('currentHandlerId = ?'); params.push(currentHandlerId); }
    if (startDate) { conditions.push('createdAt >= ?'); params.push(startDate); }
    if (endDate) { conditions.push('createdAt <= ?'); params.push(endDate); }
    if (search) { conditions.push('(reportNo LIKE ? OR title LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const data = this.db.prepare(`SELECT * FROM progress_reports ${whereClause} ORDER BY createdAt DESC`).all(...params);

    return {
      metadata: {
        exportTime: new Date().toISOString(),
        filterCriteria: query,
        totalRecords: data.length,
        dataSource: '工程监理公司-批量导入后校验进度报告系统',
      },
      data,
    };
  }

  exportAudit(query: { reportId?: string; operatorId?: string; action?: string; startDate?: string; endDate?: string }) {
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
      metadata: {
        exportTime: new Date().toISOString(),
        filterCriteria: query,
        totalRecords: data.length,
        dataSource: '工程监理公司-批量导入后校验进度报告系统-审计日志',
      },
      data,
    };
  }
}

import { Injectable, ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database/database.module';

interface StatusChangeInput {
  declarationId: string;
  toStatus: string;
  version: number;
  remark?: string;
  reason?: string;
  user: { id: string; role: string };
}

@Injectable()
export class DeclarationsService {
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

  hasAllAttachments(declId: string, requiredAttachments: string[]): boolean {
    if (!requiredAttachments || requiredAttachments.length === 0) return true;
    const existing = this.db.prepare(
      'SELECT DISTINCT category FROM attachments WHERE declaration_id = ?'
    ).all(declId) as any[];
    const existingCategories = new Set(existing.map((e) => e.category));
    return requiredAttachments.every((r) => existingCategories.has(r));
  }

  findAll(query: {
    status?: string;
    overdue?: string;
    keyword?: string;
    scope?: string;
    user: { id: string; role: string };
  }) {
    let sql = `SELECT d.*, u.display_name as creator_name, a.display_name as assignee_name
               FROM declarations d
               LEFT JOIN users u ON d.creator_id = u.id
               LEFT JOIN users a ON d.assignee_id = a.id
               WHERE 1=1`;
    const params: any[] = [];

    const scope = query.scope || 'my';

    if (query.user.role === 'customer_manager') {
      sql += ' AND d.creator_id = ?';
      params.push(query.user.id);
    } else if (query.user.role === 'transaction_specialist') {
      if (scope === 'all') {
        sql += ' AND (d.assignee_id = ? OR d.status = ?)';
        params.push(query.user.id, 'pending');
      } else {
        sql += ' AND d.assignee_id = ?';
        params.push(query.user.id);
      }
    } else if (query.user.role === 'risk_manager') {
      if (scope !== 'all') {
        sql += ' AND (d.status IN (?, ?, ?, ?) OR d.assignee_id IS NULL)';
        params.push('processing', 'reviewed', 'returned', 'archived');
      }
    }

    if (query.status) {
      const statuses = query.status.split(',').filter(Boolean);
      if (statuses.length > 1) {
        const placeholders = statuses.map(() => '?').join(', ');
        sql += ` AND d.status IN (${placeholders})`;
        params.push(...statuses);
      } else {
        sql += ' AND d.status = ?';
        params.push(query.status);
      }
    }
    if (query.overdue) {
      sql += ' AND d.overdue_level = ?';
      params.push(query.overdue);
    }
    if (query.keyword) {
      sql += ' AND (d.title LIKE ? OR d.serial_no LIKE ?)';
      params.push(`%${query.keyword}%`, `%${query.keyword}%`);
    }

    sql += ' ORDER BY d.created_at DESC';

    const rows = this.db.prepare(sql).all(...params) as any[];
    return rows.map((row) => {
      const requiredAttachments = JSON.parse(row.required_attachments || '[]');
      return {
        ...row,
        required_attachments: requiredAttachments,
        has_all_attachments: this.hasAllAttachments(row.id, requiredAttachments),
      };
    });
  }

  findOne(id: string, user: { id: string; role: string }) {
    const decl = this.db.prepare(
      `SELECT d.*, u.display_name as creator_name, a.display_name as assignee_name
       FROM declarations d
       LEFT JOIN users u ON d.creator_id = u.id
       LEFT JOIN users a ON d.assignee_id = a.id
       WHERE d.id = ?`
    ).get(id) as any;

    if (!decl) {
      throw new NotFoundException('申报单不存在');
    }

    if (!this.canViewDeclaration(user, decl)) {
      throw new ForbiddenException('您无权查看此申报单');
    }

    const requiredAttachments = JSON.parse(decl.required_attachments || '[]');
    const attachments = this.db.prepare('SELECT * FROM attachments WHERE declaration_id = ?').all(id);
    const processRecords = this.db.prepare('SELECT p.*, u.display_name as operator_name FROM process_records p LEFT JOIN users u ON p.operator_id = u.id WHERE p.declaration_id = ? ORDER BY p.created_at ASC').all(id);
    const auditNotes = this.db.prepare('SELECT n.*, u.display_name as author_name FROM audit_notes n LEFT JOIN users u ON n.author_id = u.id WHERE n.declaration_id = ? ORDER BY n.created_at ASC').all(id);
    const exceptionReasons = this.db.prepare('SELECT e.*, u.display_name as recorder_name FROM exception_reasons e LEFT JOIN users u ON e.recorded_by = u.id WHERE e.declaration_id = ? ORDER BY e.recorded_at ASC').all(id);

    return {
      ...decl,
      required_attachments: requiredAttachments,
      has_all_attachments: this.hasAllAttachments(id, requiredAttachments),
      attachments,
      process_records: processRecords,
      audit_notes: auditNotes,
      exception_reasons: exceptionReasons,
    };
  }

  create(data: {
    serial_no: string;
    title: string;
    type: string;
    deadline: string;
    required_attachments?: string[];
    creator_id: string;
    user: { id: string; role: string };
  }) {
    const id = uuidv4();
    const requiredAttachments = JSON.stringify(data.required_attachments || []);

    this.db.prepare(
      `INSERT INTO declarations (id, serial_no, title, type, status, overdue_level, deadline, creator_id, assignee_id, version, required_attachments)
       VALUES (?, ?, ?, ?, 'pending', 'normal', ?, ?, NULL, 1, ?)`
    ).run(id, data.serial_no, data.title, data.type, data.deadline, data.creator_id, requiredAttachments);

    return this.findOne(id, data.user);
  }

  changeStatus(input: StatusChangeInput) {
    const { declarationId, toStatus, version, remark, reason, user } = input;

    const decl = this.db.prepare('SELECT * FROM declarations WHERE id = ?').get(declarationId) as any;
    if (!decl) {
      throw new NotFoundException('申报单不存在');
    }

    if (decl.version !== version) {
      throw new BadRequestException('版本冲突，申报单已被其他用户修改，请刷新后重试');
    }

    const fromStatus = decl.status;
    this.validateStatusTransition(fromStatus, toStatus, user, decl, reason);

    const isForwardAdvancement = this.isForwardAdvancement(fromStatus, toStatus);
    const isOverdue = decl.overdue_level === 'overdue';

    const updateFields: any = {
      status: toStatus,
      updated_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      version: version + 1,
    };

    if (toStatus === 'transferred' && fromStatus === 'pending') {
      updateFields.assignee_id = user.id;
    }

    if ((toStatus === 'pending' && fromStatus !== 'pending') || toStatus === 'returned') {
      updateFields.assignee_id = null;
    }

    const setClauses = Object.keys(updateFields)
      .map((k) => `${k} = @${k}`)
      .join(', ');
    this.db.prepare(`UPDATE declarations SET ${setClauses} WHERE id = @id`).run({
      ...updateFields,
      id: declarationId,
    });

    const actionMap: Record<string, string> = {
      transferred: '认领申报单',
      processing: '开始处理',
      reviewed: '提交审核',
      archived: '归档',
      returned: '退回补正',
      pending: '退回补正',
    };

    this.db.prepare(
      `INSERT INTO process_records (id, declaration_id, from_status, to_status, operator_id, action, remark, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uuidv4(),
      declarationId,
      fromStatus,
      toStatus,
      user.id,
      actionMap[toStatus] || `状态变更为${toStatus}`,
      remark || '',
      new Date().toISOString().slice(0, 19).replace('T', ' ')
    );

    if (reason && (toStatus === 'returned' || toStatus === 'pending')) {
      const category = toStatus === 'pending' && fromStatus === 'processing' ? 'status_conflict' : 'other';
      this.db.prepare(
        `INSERT INTO exception_reasons (id, declaration_id, reason, category, recorded_by, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        uuidv4(),
        declarationId,
        reason,
        category,
        user.id,
        new Date().toISOString().slice(0, 19).replace('T', ' ')
      );
    }

    if (isOverdue && isForwardAdvancement) {
      this.db.prepare(
        `INSERT INTO exception_reasons (id, declaration_id, reason, category, recorded_by, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        uuidv4(),
        declarationId,
        '逾期申报单状态推进',
        'timeout',
        user.id,
        new Date().toISOString().slice(0, 19).replace('T', ' ')
      );
    }

    return this.findOne(declarationId, user);
  }

  private isForwardAdvancement(fromStatus: string, toStatus: string): boolean {
    const order = ['pending', 'transferred', 'processing', 'reviewed', 'archived'];
    const fromIndex = order.indexOf(fromStatus);
    const toIndex = order.indexOf(toStatus);
    return fromIndex !== -1 && toIndex !== -1 && toIndex > fromIndex;
  }

  private validateStatusTransition(
    fromStatus: string,
    toStatus: string,
    user: { id: string; role: string },
    decl: any,
    reason?: string
  ) {
    if (fromStatus === 'pending' && toStatus === 'transferred') {
      if (user.role !== 'transaction_specialist') {
        throw new ForbiddenException('只有交易专员可以认领申报单');
      }
      return;
    }

    if (fromStatus === 'transferred' && toStatus === 'processing') {
      if (user.role !== 'transaction_specialist' || user.id !== decl.assignee_id) {
        throw new ForbiddenException('只有被指派的交易专员可以开始处理');
      }
      return;
    }

    if (fromStatus === 'processing' && toStatus === 'reviewed') {
      if (user.role !== 'transaction_specialist' || user.id !== decl.assignee_id) {
        throw new ForbiddenException('只有被指派的交易专员可以提交审核');
      }
      this.checkRequiredAttachments(decl);
      return;
    }

    if (fromStatus === 'reviewed' && toStatus === 'archived') {
      if (user.role !== 'risk_manager') {
        throw new ForbiddenException('只有风控经理可以归档');
      }
      this.checkRequiredAttachments(decl);
      return;
    }

    if (fromStatus === 'reviewed' && toStatus === 'returned') {
      if (user.role !== 'risk_manager') {
        throw new ForbiddenException('只有风控经理可以退回');
      }
      if (!reason) {
        throw new BadRequestException('退回补正必须提供原因');
      }
      return;
    }

    if (fromStatus === 'processing' && toStatus === 'pending') {
      if (user.role !== 'customer_manager' && user.role !== 'risk_manager') {
        throw new ForbiddenException('只有客户经理或风控经理可以退回处理中的申报单');
      }
      if (!reason) {
        throw new BadRequestException('退回补正必须提供原因');
      }
      return;
    }

    throw new BadRequestException(`不允许的状态变更: ${fromStatus} → ${toStatus}`);
  }

  private checkRequiredAttachments(decl: any) {
    const required: string[] = JSON.parse(decl.required_attachments || '[]');
    if (required.length === 0) return;

    const existing = this.db.prepare(
      'SELECT DISTINCT category FROM attachments WHERE declaration_id = ?'
    ).all(decl.id) as any[];

    const existingCategories = new Set(existing.map((e) => e.category));
    const missing = required.filter((r) => !existingCategories.has(r));

    if (missing.length > 0) {
      throw new BadRequestException(`缺少必要附件: ${missing.join(', ')}`);
    }
  }

  batchProcess(
    items: Array<{
      declarationId: string;
      toStatus: string;
      version: number;
      remark?: string;
      reason?: string;
    }>,
    user: { id: string; role: string }
  ) {
    const results = items.map((item) => {
      try {
        const result = this.changeStatus({
          declarationId: item.declarationId,
          toStatus: item.toStatus,
          version: item.version,
          remark: item.remark,
          reason: item.reason,
          user,
        });
        return { declarationId: item.declarationId, success: true, data: result };
      } catch (err: any) {
        return {
          declarationId: item.declarationId,
          success: false,
          reason: err.message,
        };
      }
    });

    return results;
  }

  batchOverdue(
    items: Array<{
      declarationId: string;
      toStatus: string;
      version: number;
      remark?: string;
    }>,
    user: { id: string; role: string }
  ) {
    if (user.role !== 'risk_manager') {
      throw new ForbiddenException('只有风控经理可以执行逾期批量处理');
    }

    const results = items.map((item) => {
      try {
        const decl = this.db.prepare('SELECT * FROM declarations WHERE id = ?').get(item.declarationId) as any;
        if (!decl) {
          return { declarationId: item.declarationId, success: false, reason: '申报单不存在' };
        }

        if (decl.overdue_level !== 'overdue') {
          return { declarationId: item.declarationId, success: false, reason: '申报单未逾期' };
        }

        const requiredAttachments = JSON.parse(decl.required_attachments || '[]');
        const hasAllAttachments = this.hasAllAttachments(decl.id, requiredAttachments);

        if (!hasAllAttachments) {
          this.db.prepare(
            `INSERT INTO exception_reasons (id, declaration_id, reason, category, recorded_by, recorded_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(
            uuidv4(),
            decl.id,
            '逾期补正：附件不齐全',
            'missing_attachment',
            user.id,
            new Date().toISOString().slice(0, 19).replace('T', ' ')
          );

          this.db.prepare(
            `INSERT INTO process_records (id, declaration_id, from_status, to_status, operator_id, action, remark, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            uuidv4(),
            decl.id,
            decl.status,
            decl.status,
            user.id,
            '逾期批量推进',
            '逾期批量推进-被拦截：附件不齐全',
            new Date().toISOString().slice(0, 19).replace('T', ' ')
          );

          return {
            declarationId: item.declarationId,
            success: false,
            reason: '逾期补正：附件不齐全',
            blocked: true,
          };
        }

        const result = this.changeStatus({
          declarationId: item.declarationId,
          toStatus: item.toStatus,
          version: item.version,
          remark: item.remark || '逾期批量推进-已通过',
          user,
        });

        return { declarationId: item.declarationId, success: true, data: result };
      } catch (err: any) {
        return {
          declarationId: item.declarationId,
          success: false,
          reason: err.message,
        };
      }
    });

    return results;
  }
}

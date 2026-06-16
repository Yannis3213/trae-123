import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import DatabaseService from '../../common/database';
import { stringify } from 'csv-stringify/sync';

const VALID_STATUSES = ['待分派', '已转办', '已回访'];

const MODULE_HANDLER_MAP: Record<string, string> = {
  访客预约: '企业客服',
  门岗核验: '工程主管',
  离园归档: '园区经理',
};

@Injectable()
export class VisitorApplicationService {
  constructor(private readonly dbService: DatabaseService) {}

  get db(): any {
    return this.dbService.db;
  }

  private buildWhereClause(query: any): { where: string; params: any[] } {
    const conditions: string[] = [];
    const params: any[] = [];

    if (query.status) {
      conditions.push('status = ?');
      params.push(query.status);
    }
    if (query.module) {
      conditions.push('module = ?');
      params.push(query.module);
    }
    if (query.is_overdue !== undefined && query.is_overdue !== null && query.is_overdue !== '') {
      conditions.push('is_overdue = ?');
      params.push(Number(query.is_overdue));
    }
    if (query.materials_status) {
      conditions.push('materials_status = ?');
      params.push(query.materials_status);
    }
    if (query.handler) {
      conditions.push('current_handler = ?');
      params.push(query.handler);
    }
    if (query.keyword) {
      conditions.push(
        '(application_no LIKE ? OR visitor_name LIKE ? OR company_name LIKE ?)',
      );
      const kw = `%${query.keyword}%`;
      params.push(kw, kw, kw);
    }
    if (query.dateFrom) {
      conditions.push('visit_date >= ?');
      params.push(query.dateFrom);
    }
    if (query.dateTo) {
      conditions.push('visit_date <= ?');
      params.push(query.dateTo);
    }

    const where =
      conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    return { where, params };
  }

  private writeAuditLog(
    applicationId: number,
    applicationNo: string | null,
    operator: string,
    operatorRole: string,
    action: string,
    oldStatus: string | null,
    newStatus: string | null,
    oldHandler: string | null,
    newHandler: string | null,
    exceptionReason: string | null,
    failureReason: string | null,
    notes: string | null,
    version: number,
  ) {
    const nowISO = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO audit_logs (
          application_id, application_no, operator, operator_role,
          action, old_status, new_status, old_handler, new_handler,
          exception_reason, failure_reason, notes, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        applicationId,
        applicationNo,
        operator,
        operatorRole,
        action,
        oldStatus,
        newStatus,
        oldHandler,
        newHandler,
        exceptionReason,
        failureReason,
        notes,
        version,
        nowISO,
      );
  }

  private lookupHandlerName(role: string): string {
    const user = this.db
      .prepare('SELECT display_name FROM users WHERE role = ?')
      .get(role) as any;
    return user ? user.display_name : role;
  }

  async findAll(query: any) {
    const page = Number(query.page) || 1;
    const pageSize = Number(query.pageSize) || 10;
    const offset = (page - 1) * pageSize;

    const { where, params } = this.buildWhereClause(query);

    const countRow = this.db
      .prepare(`SELECT COUNT(*) as total FROM visitor_applications ${where}`)
      .get(...params) as any;
    const total = countRow.total;

    const data = this.db
      .prepare(
        `SELECT * FROM visitor_applications ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, offset) as any[];

    const statusRows = this.db
      .prepare(
        'SELECT status, COUNT(*) as count FROM visitor_applications GROUP BY status',
      )
      .all() as any[];

    const statistics: Record<string, number> = {
      待分派: 0,
      已转办: 0,
      已回访: 0,
    };
    for (const row of statusRows) {
      if (statistics[row.status] !== undefined) {
        statistics[row.status] = row.count;
      }
    }

    return { data, total, page, pageSize, statistics };
  }

  async findOne(id: number) {
    const app = this.db
      .prepare('SELECT * FROM visitor_applications WHERE id = ?')
      .get(id) as any;
    if (!app) {
      throw new NotFoundException('访客申请不存在');
    }

    const logs = this.db
      .prepare(
        'SELECT * FROM audit_logs WHERE application_id = ? ORDER BY created_at ASC',
      )
      .all(id) as any[];

    const supplements = this.db
      .prepare(
        'SELECT * FROM material_supplements WHERE application_id = ? ORDER BY created_at ASC',
      )
      .all(id) as any[];

    return { ...app, audit_logs: logs, material_supplements: supplements };
  }

  async create(dto: any) {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `FK${dateStr}`;

    const countRow = this.db
      .prepare(
        'SELECT COUNT(*) as count FROM visitor_applications WHERE application_no LIKE ?',
      )
      .get(`${prefix}%`) as any;

    const seq = String(countRow.count + 1).padStart(4, '0');
    const application_no = `${prefix}${seq}`;

    const mod = dto.module || '访客预约';
    const handler = MODULE_HANDLER_MAP[mod] || '企业客服';
    const handlerName = this.lookupHandlerName(handler);
    const nowISO = now.toISOString();

    const result = this.db
      .prepare(
        `INSERT INTO visitor_applications (
          application_no, visitor_name, visitor_phone, visitor_id_card,
          company_name, host_name, host_department, visit_purpose,
          visit_date, expected_entry_time, expected_exit_time, vehicle_plate,
          materials_status, missing_materials_desc, status,
          current_handler, current_handler_name, exception_reason,
          is_overdue, overdue_days, correction_count, version, audit_notes, module,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?
        )`,
      )
      .run(
        application_no,
        dto.visitor_name,
        dto.visitor_phone || null,
        dto.visitor_id_card || null,
        dto.company_name,
        dto.host_name || null,
        dto.host_department || null,
        dto.visit_purpose || null,
        dto.visit_date,
        dto.expected_entry_time || null,
        dto.expected_exit_time || null,
        dto.vehicle_plate || null,
        dto.materials_status || 'complete',
        dto.missing_materials_desc || null,
        '待分派',
        handler,
        handlerName,
        dto.exception_reason || null,
        0,
        0,
        0,
        1,
        dto.audit_notes || null,
        mod,
        nowISO,
        nowISO,
      );

    const operator = dto.operator || handlerName;
    const operatorRole = dto.operator_role || handler;

    this.writeAuditLog(
      Number(result.lastInsertRowid),
      application_no,
      operator,
      operatorRole,
      '创建申请',
      null,
      '待分派',
      null,
      handler,
      null,
      null,
      dto.audit_notes || '新建访客申请',
      1,
    );

    return this.findOne(Number(result.lastInsertRowid));
  }

  async transitionStatus(id: number, dto: any) {
    const app = this.db
      .prepare('SELECT * FROM visitor_applications WHERE id = ?')
      .get(id) as any;
    if (!app) {
      throw new NotFoundException('访客申请不存在');
    }

    const { new_status, operator, operator_role, notes, exception_reason } = dto;
    const old_status = app.status;

    if (!VALID_STATUSES.includes(new_status)) {
      throw new BadRequestException('无效的目标状态');
    }

    if (old_status === '待分派' && new_status === '已转办') {
      if (operator_role !== '企业客服' && operator_role !== '工程主管') {
        throw new ForbiddenException('只有企业客服或工程主管可以将待分派转为已转办');
      }
    } else if (old_status === '已转办' && new_status === '已回访') {
      if (operator_role !== '园区经理') {
        throw new ForbiddenException('只有园区经理可以将已转办转为已回访');
      }
    } else if (old_status === '待分派' && new_status === '待分派') {
      if (!exception_reason) {
        throw new BadRequestException('补正操作必须提供异常原因');
      }
    } else {
      throw new BadRequestException(
        `不允许从"${old_status}"转换到"${new_status}"`,
      );
    }

    let newHandler = app.current_handler;
    let newHandlerName = app.current_handler_name;

    if (new_status === '已转办') {
      newHandler = '工程主管';
      newHandlerName = this.lookupHandlerName('工程主管');
    } else if (new_status === '已回访') {
      newHandler = '园区经理';
      newHandlerName = this.lookupHandlerName('园区经理');
    }

    const newVersion = app.version + 1;
    const nowISO = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE visitor_applications
         SET status = ?, current_handler = ?, current_handler_name = ?,
             exception_reason = ?, version = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        new_status,
        newHandler,
        newHandlerName,
        exception_reason || app.exception_reason,
        newVersion,
        nowISO,
        id,
      );

    const action =
      new_status === old_status
        ? '补正'
        : new_status === '已转办'
          ? '转办申请'
          : new_status === '已回访'
            ? '回访确认'
            : '状态变更';

    this.writeAuditLog(
      id,
      app.application_no,
      operator,
      operator_role,
      action,
      old_status,
      new_status,
      app.current_handler,
      newHandler,
      exception_reason || null,
      null,
      notes || null,
      newVersion,
    );

    return this.findOne(id);
  }

  async batchTransition(dto: any) {
    const { ids, new_status, operator, operator_role, notes, exception_reason } =
      dto;
    const success: number[] = [];
    const failed: { id: number; reason: string }[] = [];

    for (const id of ids) {
      const app = this.db
        .prepare('SELECT * FROM visitor_applications WHERE id = ?')
        .get(id) as any;

      if (!app) {
        failed.push({ id, reason: '访客申请不存在' });
        this.writeAuditLog(
          id,
          null,
          operator,
          operator_role,
          '批量操作失败',
          null,
          new_status,
          null,
          null,
          null,
          '访客申请不存在',
          null,
          1,
        );
        continue;
      }

      if (app.is_overdue === 1 && new_status === '已回访') {
        failed.push({ id, reason: '逾期项不能批量审批为已回访，须单独处理' });
        this.writeAuditLog(
          id,
          app.application_no,
          operator,
          operator_role,
          '批量操作失败',
          app.status,
          new_status,
          app.current_handler,
          null,
          null,
          '逾期项不能批量审批为已回访',
          null,
          app.version,
        );
        continue;
      }

      if (app.status === '待分派' && new_status === '已转办') {
        if (operator_role !== '企业客服' && operator_role !== '工程主管') {
          failed.push({
            id,
            reason: '只有企业客服或工程主管可以将待分派转为已转办',
          });
          this.writeAuditLog(
            id,
            app.application_no,
            operator,
            operator_role,
            '批量操作失败',
            app.status,
            new_status,
            app.current_handler,
            null,
            null,
            '角色无权限执行此转换',
            null,
            app.version,
          );
          continue;
        }
      } else if (app.status === '已转办' && new_status === '已回访') {
        if (operator_role !== '园区经理') {
          failed.push({
            id,
            reason: '只有园区经理可以将已转办转为已回访',
          });
          this.writeAuditLog(
            id,
            app.application_no,
            operator,
            operator_role,
            '批量操作失败',
            app.status,
            new_status,
            app.current_handler,
            null,
            null,
            '角色无权限执行此转换',
            null,
            app.version,
          );
          continue;
        }
      } else if (app.status === '待分派' && new_status === '待分派') {
        if (!exception_reason) {
          failed.push({ id, reason: '补正操作必须提供异常原因' });
          this.writeAuditLog(
            id,
            app.application_no,
            operator,
            operator_role,
            '批量操作失败',
            app.status,
            new_status,
            app.current_handler,
            null,
            null,
            '补正操作缺少异常原因',
            null,
            app.version,
          );
          continue;
        }
      } else {
        failed.push({
          id,
          reason: `不允许从"${app.status}"转换到"${new_status}"`,
        });
        this.writeAuditLog(
          id,
          app.application_no,
          operator,
          operator_role,
          '批量操作失败',
          app.status,
          new_status,
          app.current_handler,
          null,
          null,
          '不允许的状态转换',
          null,
          app.version,
        );
        continue;
      }

      let newHandler = app.current_handler;
      let newHandlerName = app.current_handler_name;

      if (new_status === '已转办') {
        newHandler = '工程主管';
        newHandlerName = this.lookupHandlerName('工程主管');
      } else if (new_status === '已回访') {
        newHandler = '园区经理';
        newHandlerName = this.lookupHandlerName('园区经理');
      }

      const newVersion = app.version + 1;
      const nowISO = new Date().toISOString();

      this.db
        .prepare(
          `UPDATE visitor_applications
           SET status = ?, current_handler = ?, current_handler_name = ?,
               exception_reason = ?, version = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          new_status,
          newHandler,
          newHandlerName,
          exception_reason || app.exception_reason,
          newVersion,
          nowISO,
          id,
        );

      const action =
        new_status === app.status
          ? '补正'
          : new_status === '已转办'
            ? '转办申请'
            : new_status === '已回访'
              ? '回访确认'
              : '状态变更';

      this.writeAuditLog(
        id,
        app.application_no,
        operator,
        operator_role,
        action,
        app.status,
        new_status,
        app.current_handler,
        newHandler,
        exception_reason || null,
        null,
        notes || null,
        newVersion,
      );

      success.push(id);
    }

    return { success, failed };
  }

  async returnForCorrection(id: number, dto: any) {
    const app = this.db
      .prepare('SELECT * FROM visitor_applications WHERE id = ?')
      .get(id) as any;
    if (!app) {
      throw new NotFoundException('访客申请不存在');
    }

    if (app.status !== '待分派' && app.status !== '已转办') {
      throw new BadRequestException('只有待分派或已转办状态的申请可以退回补正');
    }

    const { operator, operator_role, exception_reason, notes } = dto;

    if (!exception_reason || !exception_reason.trim()) {
      throw new BadRequestException('退回补正必须填写异常原因');
    }

    const newCorrectionCount = app.correction_count + 1;
    const newMaterialsStatus =
      app.materials_status === 'incomplete'
        ? 'supplementing'
        : app.materials_status;
    const newVersion = app.version + 1;
    const nowISO = new Date().toISOString();

    const oldHandler = app.current_handler;
    let newHandler = oldHandler;
    let newHandlerName = app.current_handler_name;

    if (app.status === '已转办') {
      newHandler = '企业客服';
      newHandlerName = this.lookupHandlerName('企业客服');
    }

    this.db
      .prepare(
        `UPDATE visitor_applications
         SET status = '待分派', correction_count = ?, materials_status = ?,
             current_handler = ?, current_handler_name = ?,
             exception_reason = ?, version = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        newCorrectionCount,
        newMaterialsStatus,
        newHandler,
        newHandlerName,
        exception_reason,
        newVersion,
        nowISO,
        id,
      );

    this.writeAuditLog(
      id,
      app.application_no,
      operator,
      operator_role,
      '退回补正',
      app.status,
      '待分派',
      oldHandler,
      newHandler,
      exception_reason,
      null,
      notes || null,
      newVersion,
    );

    return this.findOne(id);
  }

  async supplementMaterials(id: number, dto: any) {
    const app = this.db
      .prepare('SELECT * FROM visitor_applications WHERE id = ?')
      .get(id) as any;
    if (!app) {
      throw new NotFoundException('访客申请不存在');
    }

    const { operator, operator_role, materials, notes, auto_transition } = dto;

    if (operator_role !== '企业客服') {
      throw new ForbiddenException('只有企业客服可以录入材料补齐信息');
    }

    if (!materials || !Array.isArray(materials) || materials.length === 0) {
      throw new BadRequestException('请至少提交一项材料补齐信息');
    }

    const nowISO = new Date().toISOString();
    const newVersion = app.version + 1;

    const deleteStmt = this.db.prepare('DELETE FROM material_supplements WHERE application_id = ?');
    const insertStmt = this.db.prepare(`
      INSERT INTO material_supplements (
        application_id, application_no, material_name, material_status,
        supplement_time, supplemented_by, supplemented_by_role, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.db.transaction(() => {
      deleteStmt.run(id);
      for (const m of materials) {
        insertStmt.run(
          id,
          app.application_no,
          m.material_name,
          m.material_status || 'pending',
          m.supplement_time || (m.material_status !== 'pending' ? nowISO : null),
          m.supplemented_by || operator,
          m.supplemented_by_role || operator_role,
          m.remarks || null,
          nowISO,
        );
      }
    })();

    const rows = this.db.prepare(`
      SELECT material_status, COUNT(*) as cnt FROM material_supplements WHERE application_id = ? GROUP BY material_status
    `).all(id) as any[];
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.material_status] = r.cnt;

    const pendingCount = counts['pending'] || 0;
    const totalCount = (counts['pending'] || 0) + (counts['supplemented'] || 0) + (counts['verified'] || 0);

    let newMaterialsStatus = app.materials_status;
    if (pendingCount === 0 && totalCount > 0) {
      newMaterialsStatus = 'complete';
    } else if (pendingCount < totalCount) {
      newMaterialsStatus = 'supplementing';
    } else {
      newMaterialsStatus = 'incomplete';
    }

    let finalStatus = app.status;
    let newHandler = app.current_handler;
    let newHandlerName = app.current_handler_name;
    let writtenAction = '材料补齐';
    let writtenExceptionReason = app.exception_reason;

    if (newMaterialsStatus === 'complete' && app.status === '待分派' && auto_transition === true) {
      finalStatus = '已转办';
      newHandler = '工程主管';
      newHandlerName = this.lookupHandlerName('工程主管');
      writtenAction = '材料齐全转办';
      writtenExceptionReason = null;
    } else if (newMaterialsStatus === 'complete') {
      writtenAction = '材料补齐（齐全）';
    }

    this.db.prepare(`
      UPDATE visitor_applications
      SET materials_status = ?, missing_materials_desc = ?, status = ?,
          current_handler = ?, current_handler_name = ?,
          exception_reason = ?, version = ?, updated_at = ?
      WHERE id = ?
    `).run(
      newMaterialsStatus,
      newMaterialsStatus === 'complete'
        ? null
        : materials.filter((m: any) => m.material_status === 'pending').map((m: any) => m.material_name).join('、'),
      finalStatus,
      newHandler,
      newHandlerName,
      writtenExceptionReason,
      newVersion,
      nowISO,
      id,
    );

    this.writeAuditLog(
      id,
      app.application_no,
      operator,
      operator_role,
      writtenAction,
      app.status,
      finalStatus,
      app.current_handler,
      newHandler,
      newMaterialsStatus === 'complete' ? '材料已全部补齐' : `材料待补齐${pendingCount}项`,
      null,
      [notes, `材料总数:${totalCount} 已补齐:${totalCount - pendingCount} 待补:${pendingCount}`].filter(Boolean).join(' | '),
      newVersion,
    );

    return this.findOne(id);
  }

  async reviewConflict(id: number, dto: any) {
    const app = this.db
      .prepare('SELECT * FROM visitor_applications WHERE id = ?')
      .get(id) as any;
    if (!app) {
      throw new NotFoundException('访客申请不存在');
    }

    const { operator, operator_role, review_result, review_notes, exception_reason, auto_transition } = dto;

    if (operator_role !== '工程主管' && operator_role !== '园区经理') {
      throw new ForbiddenException('只有工程主管或园区经理可以进行异常复核');
    }

    if (!review_notes || !review_notes.trim()) {
      throw new BadRequestException('复核必须填写复核说明（review_notes 必填）');
    }

    const validResults = ['resolved', 'rejected', 'escalated'];
    if (!validResults.includes(review_result)) {
      throw new BadRequestException('复核结果只能是 resolved / rejected / escalated');
    }

    const nowISO = new Date().toISOString();
    const newVersion = app.version + 1;

    let finalStatus = app.status;
    let newHandler = app.current_handler;
    let newHandlerName = app.current_handler_name;
    let writtenAction = '复核完成';
    let finalExceptionReason = exception_reason || app.exception_reason;
    let conflictResolved = 0;

    const reviewerName = this.lookupHandlerName(operator_role);

    if (review_result === 'resolved') {
      conflictResolved = 1;
      writtenAction = '复核通过（冲突解除）';
      finalExceptionReason = null;
      if (auto_transition === true && app.status === '待分派') {
        finalStatus = '已转办';
        newHandler = '工程主管';
        newHandlerName = this.lookupHandlerName('工程主管');
        writtenAction = '复核通过并转办';
      }
    } else if (review_result === 'rejected') {
      writtenAction = '复核驳回';
    } else if (review_result === 'escalated') {
      writtenAction = '复核升级';
      newHandler = '园区经理';
      newHandlerName = this.lookupHandlerName('园区经理');
    }

    this.db.prepare(`
      UPDATE visitor_applications
      SET review_result = ?, reviewed_by = ?, reviewed_by_name = ?,
          reviewed_at = ?, conflict_resolved = ?, exception_reason = ?,
          status = ?, current_handler = ?, current_handler_name = ?,
          version = ?, updated_at = ?
      WHERE id = ?
    `).run(
      review_result,
      operator_role,
      reviewerName,
      nowISO,
      conflictResolved,
      finalExceptionReason,
      finalStatus,
      newHandler,
      newHandlerName,
      newVersion,
      nowISO,
      id,
    );

    this.writeAuditLog(
      id,
      app.application_no,
      operator,
      operator_role,
      writtenAction,
      app.status,
      finalStatus,
      app.current_handler,
      newHandler,
      exception_reason || null,
      null,
      [review_notes, `复核结果:${review_result}`].filter(Boolean).join(' | '),
      newVersion,
    );

    return this.findOne(id);
  }

  async releaseOverdue(id: number, dto: any) {
    const app = this.db
      .prepare('SELECT * FROM visitor_applications WHERE id = ?')
      .get(id) as any;
    if (!app) {
      throw new NotFoundException('访客申请不存在');
    }

    if (app.is_overdue !== 1) {
      throw new BadRequestException('该申请不是逾期申请，无需单独放行');
    }

    const { operator, operator_role, release_notes, exception_reason, notes } = dto;

    if (operator_role !== '园区经理') {
      throw new ForbiddenException('只有园区经理可以进行逾期单独放行');
    }

    if (!release_notes || !release_notes.trim()) {
      throw new BadRequestException('逾期放行必须填写放行备注（release_notes 必填）');
    }

    if (app.status !== '已转办') {
      throw new BadRequestException(`逾期申请当前状态为"${app.status}"，须为"已转办"状态才可放行`);
    }

    const nowISO = new Date().toISOString();
    const newVersion = app.version + 1;
    const newHandler = '园区经理';
    const newHandlerName = this.lookupHandlerName('园区经理');

    this.db.prepare(`
      UPDATE visitor_applications
      SET status = '已回访', current_handler = ?, current_handler_name = ?,
          overdue_release_notes = ?, exception_reason = ?,
          version = ?, updated_at = ?
      WHERE id = ?
    `).run(
      newHandler,
      newHandlerName,
      release_notes,
      exception_reason || app.exception_reason,
      newVersion,
      nowISO,
      id,
    );

    this.writeAuditLog(
      id,
      app.application_no,
      operator,
      operator_role,
      '逾期单独放行',
      app.status,
      '已回访',
      app.current_handler,
      newHandler,
      exception_reason || `逾期${app.overdue_days || 0}天`,
      null,
      [release_notes, notes].filter(Boolean).join(' | '),
      newVersion,
    );

    return this.findOne(id);
  }

  async exportCsv(query: any) {
    const { where, params } = this.buildWhereClause(query);

    const data = this.db
      .prepare(
        `SELECT application_no, visitor_name, company_name, host_name,
                visit_purpose, visit_date, status, current_handler,
                exception_reason, created_at
         FROM visitor_applications ${where} ORDER BY created_at DESC`,
      )
      .all(...params) as any[];

    const records = data.map((row) => [
      row.application_no,
      row.visitor_name,
      row.company_name,
      row.host_name || '',
      row.visit_purpose || '',
      row.visit_date,
      row.status,
      row.current_handler,
      row.exception_reason || '',
      row.created_at,
    ]);

    return stringify(records, {
      header: true,
      columns: [
        '申请编号',
        '访客姓名',
        '来访企业',
        '接待人',
        '来访事由',
        '来访日期',
        '状态',
        '当前处理人',
        '异常原因',
        '创建时间',
      ],
    });
  }

  async getStatistics() {
    const rows = this.db
      .prepare(
        'SELECT status, COUNT(*) as count FROM visitor_applications GROUP BY status',
      )
      .all() as any[];

    const result: Record<string, number> = {
      待分派: 0,
      已转办: 0,
      已回访: 0,
    };
    for (const row of rows) {
      if (result[row.status] !== undefined) {
        result[row.status] = row.count;
      }
    }

    const overdueRow = this.db
      .prepare(
        'SELECT COUNT(*) as count FROM visitor_applications WHERE is_overdue = 1',
      )
      .get() as any;

    result.overdue_count = overdueRow.count;
    return result;
  }
}

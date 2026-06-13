import { Injectable, Inject, BadRequestException, NotFoundException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreateReportDto, UpdateReportDto, ActionDto, CorrectDto, BatchImportDto, QueryReportDto } from './reports.dto.js';

const STATUS_TRANSITIONS: Record<string, { requiredRole: string; requiredStatus: string; nextStatus: string; nextHandlerRole: string }> = {
  submit: { requiredRole: 'registrar', requiredStatus: 'draft', nextStatus: 'pending_review', nextHandlerRole: 'reviewer' },
  review: { requiredRole: 'reviewer', requiredStatus: 'pending_review', nextStatus: 'pending_approval', nextHandlerRole: 'approver' },
  approve: { requiredRole: 'approver', requiredStatus: 'pending_approval', nextStatus: 'approved', nextHandlerRole: 'approver' },
  return: { requiredRole: 'reviewer', requiredStatus: 'pending_review', nextStatus: 'returned', nextHandlerRole: 'registrar' },
  return_approver: { requiredRole: 'approver', requiredStatus: 'pending_approval', nextStatus: 'returned', nextHandlerRole: 'registrar' },
  correct: { requiredRole: 'registrar', requiredStatus: 'returned', nextStatus: 'pending_review', nextHandlerRole: 'reviewer' },
};

const REQUIRED_FIELDS: Record<string, string[]> = {
  weekly: ['reportingPeriod', 'progressSummary', 'completedItems', 'nextWeekPlan', 'issues'],
  deviation: ['plannedProgress', 'actualProgress', 'deviationRate', 'deviationReason', 'correctiveAction'],
  owner: ['milestoneAchieved', 'riskWarnings', 'overallAssessment', 'ownerComments'],
};

const ACTION_LABELS: Record<string, string> = {
  submit: '提交',
  review: '审核通过',
  approve: '复核归档',
  return: '退回',
  correct: '补正提交',
  create: '创建',
  update: '更新',
  batch_import: '批量导入',
};

const STATUS_LABELS: Record<string, string> = {
  draft: '草稿',
  pending_review: '待审核',
  pending_approval: '待复核',
  approved: '已归档',
  returned: '已退回',
};

const processingReportIds = new Set<string>();

@Injectable()
export class ReportsService {
  constructor(@Inject('DATABASE_CONNECTION') private db: any) {}

  private findUserByRole(role: string): { id: string; role: string } | undefined {
    return this.db.prepare('SELECT id, role FROM users WHERE role = ?').get(role);
  }

  private validateContent(module: string, contentStr: string): { valid: boolean; missingFields?: string[] } {
    const required = REQUIRED_FIELDS[module];
    if (!required) {
      return { valid: true };
    }
    let content: any;
    try {
      content = typeof contentStr === 'string' ? JSON.parse(contentStr) : contentStr;
    } catch {
      return { valid: false, missingFields: ['content(格式错误)'] };
    }
    const missing: string[] = [];
    for (const field of required) {
      const val = content[field];
      if (val === undefined || val === null || val === '') {
        missing.push(field);
      } else if (Array.isArray(val) && val.length === 0) {
        missing.push(field);
      }
    }
    if (missing.length > 0) {
      return { valid: false, missingFields: missing };
    }
    return { valid: true };
  }

  private writeAuditLog(reportId: string | null, action: string, operatorId: string, operatorRole: string, beforeStatus: string | null, afterStatus: string | null, detail: string | null, failureReason: string | null) {
    this.db.prepare(
      `INSERT INTO audit_logs (id, reportId, action, operatorId, operatorRole, beforeStatus, afterStatus, detail, failureReason, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(uuidv4(), reportId, action, operatorId, operatorRole, beforeStatus, afterStatus, detail, failureReason);
  }

  private writeProcessingRecord(reportId: string, action: string, fromStatus: string, toStatus: string, operatorId: string, operatorRole: string, comment: string | null) {
    this.db.prepare(
      `INSERT INTO processing_records (id, reportId, action, fromStatus, toStatus, operatorId, operatorRole, comment, processedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(uuidv4(), reportId, action, fromStatus, toStatus, operatorId, operatorRole, comment);
  }

  validateAction(report: any, action: string, operatorId: string, operatorRole: string, version: number | undefined): { valid: boolean; error?: string; transition?: any } {
    let transitionKey = action;
    if (action === 'return' && operatorRole === 'approver') {
      transitionKey = 'return_approver';
    }
    const transition = STATUS_TRANSITIONS[transitionKey];
    if (!transition) {
      return { valid: false, error: `未知操作: ${action}` };
    }
    if (operatorRole !== transition.requiredRole) {
      return { valid: false, error: `操作角色不匹配: 需要 ${transition.requiredRole}, 实际 ${operatorRole}` };
    }
    if (report.currentHandlerId !== operatorId) {
      return { valid: false, error: `操作者不是当前处理人: 需要 ${report.currentHandlerId}, 实际 ${operatorId}` };
    }
    if (report.status !== transition.requiredStatus) {
      return { valid: false, error: `报告状态不匹配: 需要 ${transition.requiredStatus}, 实际 ${report.status}` };
    }
    if (version !== undefined && report.version !== version) {
      return { valid: false, error: `版本冲突: 需要 ${report.version}, 实际 ${version}` };
    }
    return { valid: true, transition };
  }

  findAll(query: QueryReportDto) {
    const { status, module, creatorId, currentHandlerId, startDate, endDate, search, page = 1, pageSize = 20 } = query;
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
    if (module) {
      conditions.push('module = ?');
      params.push(module);
    }
    if (creatorId) {
      conditions.push('creatorId = ?');
      params.push(creatorId);
    }
    if (currentHandlerId) {
      conditions.push('currentHandlerId = ?');
      params.push(currentHandlerId);
    }
    if (startDate) {
      conditions.push('createdAt >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('createdAt <= ?');
      params.push(endDate);
    }
    if (search) {
      conditions.push('(reportNo LIKE ? OR title LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const countRow = this.db.prepare(`SELECT COUNT(*) as total FROM progress_reports ${whereClause}`).get(...params) as any;
    const total = countRow.total;
    const offset = (page - 1) * pageSize;
    const data = this.db.prepare(`SELECT * FROM progress_reports ${whereClause} ORDER BY createdAt DESC LIMIT ? OFFSET ?`).all(...params, pageSize, offset);

    return { data, total, page, pageSize };
  }

  findById(id: string) {
    const report = this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
    if (!report) {
      throw new NotFoundException('报告不存在');
    }
    const processingRecords = this.db.prepare('SELECT * FROM processing_records WHERE reportId = ? ORDER BY processedAt ASC').all(id);
    return { ...report, processingRecords };
  }

  create(dto: CreateReportDto) {
    const id = uuidv4();
    const reportNo = `RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const reviewer = this.findUserByRole('reviewer');
    if (!reviewer) {
      throw new BadRequestException('未找到审核人');
    }
    const creator = this.db.prepare('SELECT * FROM users WHERE id = ?').get(dto.creatorId);
    if (!creator || creator.role !== 'registrar') {
      throw new BadRequestException('只有登记员可以创建报告');
    }

    this.db.prepare(
      `INSERT INTO progress_reports (id, reportNo, title, module, status, currentHandlerId, currentHandlerRole, creatorId, version, importBatchId, importSource, offlineLedgerNo, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, 1, NULL, NULL, ?, ?, datetime('now'), datetime('now'))`
    ).run(id, reportNo, dto.title, dto.module, dto.creatorId, 'registrar', dto.creatorId, dto.offlineLedgerNo || null, dto.content);

    this.writeAuditLog(id, 'create', dto.creatorId, 'registrar', null, 'draft', `创建报告: ${reportNo}`, null);

    return this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
  }

  update(id: string, dto: UpdateReportDto) {
    if (!dto.operatorId) {
      throw new BadRequestException('缺少操作人信息');
    }
    const operator = this.db.prepare('SELECT id, role FROM users WHERE id = ?').get(dto.operatorId);
    if (!operator) {
      throw new BadRequestException('操作人不存在');
    }

    const report = this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
    if (!report) {
      throw new NotFoundException('报告不存在');
    }
    if (report.status !== 'draft' && report.status !== 'returned') {
      throw new BadRequestException('只有草稿或已退回状态的报告可以修改');
    }
    if (operator.role !== 'registrar') {
      throw new BadRequestException('只有进度登记员可以修改报告内容');
    }
    if (report.currentHandlerId !== dto.operatorId) {
      throw new BadRequestException('操作者不是当前处理人');
    }
    if (report.version !== dto.version) {
      throw new BadRequestException('版本冲突');
    }

    const updates: string[] = [];
    const params: any[] = [];
    if (dto.title !== undefined) {
      updates.push('title = ?');
      params.push(dto.title);
    }
    if (dto.content !== undefined) {
      const contentStr = typeof dto.content === 'string' ? dto.content : JSON.stringify(dto.content);
      updates.push('content = ?');
      params.push(contentStr);
    }
    updates.push('version = version + 1');
    updates.push("updatedAt = datetime('now')");
    params.push(id);

    this.db.prepare(`UPDATE progress_reports SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const actionLabel = report.status === 'returned' ? '补正编辑' : '更新草稿';
    this.writeAuditLog(id, 'update', dto.operatorId, operator.role, report.status, report.status, `[${actionLabel}] ${report.status === 'returned' ? '已退回报告内容修改' : '草稿内容更新'}`, null);

    return this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
  }

  performAction(id: string, action: string, dto: ActionDto) {
    if (!dto.operatorId) {
      throw new BadRequestException('缺少操作人信息');
    }

    const operator = this.db.prepare('SELECT id, role FROM users WHERE id = ?').get(dto.operatorId);
    if (!operator) {
      throw new BadRequestException('操作人不存在');
    }
    const operatorRole = operator.role;

    const report = this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
    if (!report) {
      throw new NotFoundException('报告不存在');
    }

    if (processingReportIds.has(id)) {
      this.writeAuditLog(id, action, dto.operatorId, operatorRole, report.status, report.status, null, '报告正在被处理中，请稍后重试');
      throw new BadRequestException('报告正在被处理中，请稍后重试');
    }

    const validation = this.validateAction(report, action, dto.operatorId, operatorRole, dto.version);
    if (!validation.valid) {
      const detail = `[${ACTION_LABELS[action] || action}] 校验失败: ${validation.error}`;
      this.writeAuditLog(id, action, dto.operatorId, operatorRole, report.status, report.status, detail, validation.error!);
      throw new BadRequestException(validation.error!);
    }

    if (['submit', 'correct', 'review', 'approve'].includes(action)) {
      const contentCheck = this.validateContent(report.module, report.content);
      if (!contentCheck.valid) {
        const reason = `必填证据不完整，缺少字段: ${contentCheck.missingFields?.join(', ')}`;
        const detail = `[${ACTION_LABELS[action] || action}] 校验失败: ${reason}`;
        this.writeAuditLog(id, action, dto.operatorId, operatorRole, report.status, report.status, detail, reason);
        throw new BadRequestException(reason);
      }
    }

    processingReportIds.add(id);
    try {
      const transition = validation.transition!;
      let nextHandlerId: string;
      let nextHandlerRole: string = transition.nextHandlerRole;

      if (action === 'return' && (operatorRole === 'reviewer' || operatorRole === 'approver')) {
        nextHandlerId = report.creatorId;
        nextHandlerRole = 'registrar';
      } else {
        const nextHandler = this.findUserByRole(transition.nextHandlerRole);
        if (!nextHandler) {
          throw new BadRequestException(`未找到角色为 ${transition.nextHandlerRole} 的用户`);
        }
        nextHandlerId = nextHandler.id;
      }

      const newVersion = report.version + 1;
      this.db.prepare(
        `UPDATE progress_reports SET status = ?, currentHandlerId = ?, currentHandlerRole = ?, version = ?, updatedAt = datetime('now') WHERE id = ?`
      ).run(transition.nextStatus, nextHandlerId, nextHandlerRole, newVersion, id);

      this.writeProcessingRecord(id, action, report.status, transition.nextStatus, dto.operatorId, operatorRole, dto.comment || null);

      const nextHandlerName = nextHandlerId;
      const detail = `[${ACTION_LABELS[action] || action}] 成功: ${STATUS_LABELS[report.status] || report.status} → ${STATUS_LABELS[transition.nextStatus] || transition.nextStatus}, 版本 v${report.version}→v${newVersion}, 处理人变更为 ${nextHandlerName}${dto.comment ? `, 备注: ${dto.comment}` : ''}`;
      this.writeAuditLog(id, action, dto.operatorId, operatorRole, report.status, transition.nextStatus, detail, null);

      return this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
    } finally {
      processingReportIds.delete(id);
    }
  }

  correctWithUpdate(id: string, dto: CorrectDto) {
    if (!dto.operatorId) {
      throw new BadRequestException('缺少操作人信息');
    }

    const operator = this.db.prepare('SELECT id, role FROM users WHERE id = ?').get(dto.operatorId);
    if (!operator) {
      throw new BadRequestException('操作人不存在');
    }
    if (operator.role !== 'registrar') {
      this.writeAuditLog(null, 'correct', dto.operatorId, operator.role, null, null, '[补正提交] 失败: 跨角色操作，需要registrar', `跨角色操作: 仅进度登记员可补正`);
      throw new BadRequestException('跨角色操作: 仅进度登记员可补正');
    }

    const report = this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
    if (!report) {
      throw new NotFoundException('报告不存在');
    }
    if (report.status !== 'returned') {
      const reason = `报告状态不匹配: 需要returned，实际${report.status}`;
      this.writeAuditLog(id, 'correct', dto.operatorId, operator.role, report.status, report.status, `[补正提交] 失败: ${reason}`, reason);
      throw new BadRequestException(reason);
    }
    if (report.currentHandlerId !== dto.operatorId) {
      const reason = `操作者不是当前处理人: 需要${report.currentHandlerId}，实际${dto.operatorId}`;
      this.writeAuditLog(id, 'correct', dto.operatorId, operator.role, report.status, report.status, `[补正提交] 失败: ${reason}`, reason);
      throw new BadRequestException(reason);
    }
    if (report.version !== dto.version) {
      const reason = `版本冲突: 需要${report.version}，实际${dto.version}`;
      this.writeAuditLog(id, 'correct', dto.operatorId, operator.role, report.status, report.status, `[补正提交] 失败: ${reason}`, reason);
      throw new BadRequestException(reason);
    }

    if (dto.title !== undefined || dto.content !== undefined) {
      const updates: string[] = [];
      const params: any[] = [];
      if (dto.title !== undefined) {
        updates.push('title = ?');
        params.push(dto.title);
      }
      if (dto.content !== undefined) {
        const contentStr = typeof dto.content === 'string' ? dto.content : JSON.stringify(dto.content);
        updates.push('content = ?');
        params.push(contentStr);
      }
      updates.push("updatedAt = datetime('now')");
      params.push(id);
      this.db.prepare(`UPDATE progress_reports SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }

    const updatedReport = this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
    const contentCheck = this.validateContent(updatedReport.module, updatedReport.content);
    if (!contentCheck.valid) {
      const reason = `必填证据不完整，缺少字段: ${contentCheck.missingFields?.join(', ')}`;
      this.writeAuditLog(id, 'correct', dto.operatorId, operator.role, report.status, report.status, `[补正提交] 失败: ${reason}`, reason);
      throw new BadRequestException(reason);
    }

    const reviewer = this.findUserByRole('reviewer');
    if (!reviewer) {
      throw new BadRequestException('未找到审核人');
    }

    const newVersion = updatedReport.version + 1;
    this.db.prepare(
      `UPDATE progress_reports SET status = 'pending_review', currentHandlerId = ?, currentHandlerRole = 'reviewer', version = ?, updatedAt = datetime('now') WHERE id = ?`
    ).run(reviewer.id, newVersion, id);

    this.writeProcessingRecord(id, 'correct', 'returned', 'pending_review', dto.operatorId, 'registrar', dto.comment || '补正后重新提交');

    const detail = `[补正提交] 成功: 已退回 → 待审核, 版本 v${updatedReport.version}→v${newVersion}, 处理人变更为 ${reviewer.id}${dto.comment ? `, 备注: ${dto.comment}` : ''}`;
    this.writeAuditLog(id, 'correct', dto.operatorId, 'registrar', 'returned', 'pending_review', detail, null);

    return this.db.prepare('SELECT * FROM progress_reports WHERE id = ?').get(id);
  }

  batchImport(dto: BatchImportDto) {
    if (!dto.operatorId) {
      throw new BadRequestException('缺少操作人信息');
    }

    const operator = this.db.prepare('SELECT id, role FROM users WHERE id = ?').get(dto.operatorId);
    if (!operator) {
      throw new BadRequestException('操作人不存在');
    }

    if (operator.role !== 'registrar') {
      this.writeAuditLog(null, 'batch_import', dto.operatorId, operator.role, null, null, `[批量导入] 失败: 跨角色操作，需要registrar，实际${operator.role}`, `跨角色操作: 仅进度登记员可批量导入，当前角色为${operator.role}`);
      throw new BadRequestException(`跨角色操作: 仅进度登记员可批量导入，当前角色为${operator.role}`);
    }

    const batchId = uuidv4();
    const now = new Date();
    const batchNo = `IMP-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${now.toTimeString().slice(0, 8).replace(/:/g, '')}`;

    this.db.prepare(
      `INSERT INTO import_batches (id, batchNo, importSource, totalCount, successCount, failCount, importedAt) VALUES (?, ?, ?, ?, 0, 0, datetime('now'))`
    ).run(batchId, batchNo, dto.importSource, dto.reports.length);

    const reviewer = this.findUserByRole('reviewer');
    if (!reviewer) {
      throw new BadRequestException('未找到审核人');
    }

    let successCount = 0;
    let failCount = 0;
    const results: any[] = [];

    for (let i = 0; i < dto.reports.length; i++) {
      const item = dto.reports[i];
      const resultId = uuidv4();

      const existingByNo = this.db.prepare('SELECT id, importBatchId, importSource, offlineLedgerNo FROM progress_reports WHERE reportNo = ?').get(item.reportNo);
      if (existingByNo) {
        const diffInfo: string[] = [];
        if (existingByNo.importBatchId) diffInfo.push(`已存在批次: ${existingByNo.importBatchId}`);
        if (existingByNo.importSource) diffInfo.push(`来源: ${existingByNo.importSource}`);
        if (existingByNo.offlineLedgerNo) diffInfo.push(`离线台账: ${existingByNo.offlineLedgerNo}`);
        const reason = `报告编号重复: ${item.reportNo}${diffInfo.length > 0 ? ' (' + diffInfo.join(', ') + ')' : ''}`;
        this.db.prepare(
          `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 0, ?, NULL)`
        ).run(resultId, batchId, i + 1, item.reportNo, reason);
        failCount++;
        results.push({ rowNo: i + 1, reportNo: item.reportNo, success: false, reason });
        this.writeAuditLog(null, 'batch_import', dto.operatorId, 'registrar', null, null, `[批量导入] 第${i + 1}行失败: ${reason}`, reason);
        continue;
      }

      if (item.offlineLedgerNo) {
        const existingByLedger = this.db.prepare('SELECT id, reportNo FROM progress_reports WHERE offlineLedgerNo = ?').get(item.offlineLedgerNo);
        if (existingByLedger) {
          const reason = `离线台账冲突: 离线台账号 ${item.offlineLedgerNo} 已被报告 ${existingByLedger.reportNo} 占用`;
          this.db.prepare(
            `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 0, ?, NULL)`
          ).run(resultId, batchId, i + 1, item.reportNo, reason);
          failCount++;
          results.push({ rowNo: i + 1, reportNo: item.reportNo, success: false, reason });
          this.writeAuditLog(null, 'batch_import', dto.operatorId, 'registrar', null, null, `[批量导入] 第${i + 1}行失败: ${reason}`, reason);
          continue;
        }
      }

      const contentCheck = this.validateContent(item.module, item.content);
      if (!contentCheck.valid) {
        const reason = `必填证据不完整，缺少字段: ${contentCheck.missingFields?.join(', ')}`;
        this.db.prepare(
          `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 0, ?, NULL)`
        ).run(resultId, batchId, i + 1, item.reportNo, reason);
        failCount++;
        results.push({ rowNo: i + 1, reportNo: item.reportNo, success: false, reason });
        this.writeAuditLog(null, 'batch_import', dto.operatorId, 'registrar', null, null, `[批量导入] 第${i + 1}行失败: ${reason}`, reason);
        continue;
      }

      if (!item.title || !item.content) {
        this.db.prepare(
          `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 0, ?, NULL)`
        ).run(resultId, batchId, i + 1, item.reportNo, '内容不完整');
        failCount++;
        results.push({ rowNo: i + 1, reportNo: item.reportNo, success: false, reason: '内容不完整' });
        continue;
      }

      const contentStr = typeof item.content === 'string' ? item.content : JSON.stringify(item.content);
      const reportId = uuidv4();
      this.db.prepare(
        `INSERT INTO progress_reports (id, reportNo, title, module, status, currentHandlerId, currentHandlerRole, creatorId, version, importBatchId, importSource, offlineLedgerNo, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, 'pending_review', ?, 'reviewer', ?, 1, ?, ?, ?, ?, datetime('now'), datetime('now'))`
      ).run(reportId, item.reportNo, item.title, item.module, reviewer.id, dto.operatorId, batchId, dto.importSource, item.offlineLedgerNo || null, contentStr);

      const auditDetail = `[批量导入] 成功导入: 编号=${item.reportNo}, 模块=${item.module}, 批次号=${batchNo}, 来源=${dto.importSource}${item.offlineLedgerNo ? `, 离线台账=${item.offlineLedgerNo}` : ''}`;
      this.writeAuditLog(reportId, 'batch_import', dto.operatorId, 'registrar', null, 'pending_review', auditDetail, null);

      this.db.prepare(
        `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 1, NULL, ?)`
      ).run(resultId, batchId, i + 1, item.reportNo, reportId);
      successCount++;
      results.push({ rowNo: i + 1, reportNo: item.reportNo, success: true, reportId });
    }

    this.db.prepare(
      `UPDATE import_batches SET successCount = ?, failCount = ? WHERE id = ?`
    ).run(successCount, failCount, batchId);

    return {
      batchId,
      batchNo,
      totalCount: dto.reports.length,
      successCount,
      failCount,
      results,
    };
  }
}

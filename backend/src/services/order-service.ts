import { getDb } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import {
  RectificationOrderDTO,
  RectificationOrderRow,
  OperationLogDTO,
  OperationLogRow,
  AuditTrailDTO,
  AuditTrailRow,
  OrderStatus,
  DashboardStats,
  WarningItem,
  WarningLevel,
  BatchResult,
  rowToOrderDTO,
  logRowToDTO,
  auditRowToDTO,
} from '../types.js';

export class OrderService {
  getOrders(params: {
    status?: OrderStatus;
    warningLevel?: WarningLevel;
    assigneeId?: string;
    keyword?: string;
    page: number;
    pageSize: number;
  }) {
    const db = getDb();
    let where = 'WHERE 1=1';
    const args: unknown[] = [];

    if (params.status) {
      where += ' AND status = ?';
      args.push(params.status);
    }
    if (params.assigneeId) {
      where += ' AND assignee_id = ?';
      args.push(params.assigneeId);
    }
    if (params.keyword) {
      where += ' AND (order_no LIKE ? OR project_name LIKE ? OR hazard_description LIKE ?)';
      const kw = `%${params.keyword}%`;
      args.push(kw, kw, kw);
    }

    const countRow = db.prepare(`SELECT COUNT(*) as total FROM rectification_orders ${where}`).get(...args) as { total: number };

    const rows = db.prepare(
      `SELECT * FROM rectification_orders ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`
    ).all(...args, params.pageSize, (params.page - 1) * params.pageSize) as RectificationOrderRow[];

    let items = rows.map(rowToOrderDTO);

    if (params.warningLevel) {
      const now = new Date();
      items = items.filter(item => {
        const level = this.calculateWarningLevel(item.dueDate, now);
        return level === params.warningLevel;
      });
    }

    return {
      items,
      total: countRow.total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  getOrderById(id: string): RectificationOrderDTO | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM rectification_orders WHERE id = ?').get(id) as RectificationOrderRow | undefined;
    if (!row) return null;
    return rowToOrderDTO(row);
  }

  createOrder(data: {
    projectName: string;
    hazardDescription: string;
    dueDate: string;
    assigneeId: string;
  }): RectificationOrderDTO {
    const db = getDb();
    const id = uuidv4();
    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM rectification_orders').get() as { cnt: number };
    const orderNo = `AQZG-${year}-${String(countRow.cnt + 1).padStart(3, '0')}`;

    db.prepare(
      `INSERT INTO rectification_orders (id, order_no, project_name, hazard_description, status, due_date, assignee_id, evidence, correction_note, exception_reason, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, '[]', '', '', 1, ?, ?)`
    ).run(id, orderNo, data.projectName, data.hazardDescription, data.dueDate, data.assigneeId, now, now);

    return this.getOrderById(id)!;
  }

  correctOrder(orderId: string, operatorId: string, operatorName: string, operatorRole: string, data: {
    evidence?: string[];
    correctionNote?: string;
    exceptionReason?: string;
    version: number;
  }): { success: boolean; order?: RectificationOrderDTO; reason?: string } {
    const db = getDb();
    const order = this.getOrderById(orderId);
    if (!order) return { success: false, reason: '安全整改单不存在' };

    if (order.status !== 'pending' && order.status !== 'failed') {
      return { success: false, reason: `状态冲突：当前状态为【${order.status}】，仅待核验或核验失败的单据可补正` };
    }

    if (data.version !== order.version) {
      return { success: false, reason: `旧版本冲突：当前版本为${order.version}，提交版本为${data.version}，请刷新后重试` };
    }

    const now = new Date().toISOString();
    const newVersion = order.version + 1;
    const evidence = data.evidence || order.evidence;
    const correctionNote = data.correctionNote ?? order.correctionNote;
    const exceptionReason = data.exceptionReason ?? order.exceptionReason;
    const newStatus: OrderStatus = 'pending';

    db.prepare(
      `UPDATE rectification_orders SET evidence = ?, correction_note = ?, exception_reason = ?, version = ?, status = ?, updated_at = ? WHERE id = ?`
    ).run(JSON.stringify(evidence), correctionNote, exceptionReason, newVersion, newStatus, now, orderId);

    this.addOperationLog(db, {
      orderId,
      operatorId,
      operatorName,
      operatorRole,
      action: '补正',
      fromStatus: order.status,
      toStatus: newStatus,
      detail: `补正整改单：${correctionNote || '无补充说明'}`,
      exceptionReason: exceptionReason || '',
    });

    this.addAuditTrail(db, {
      orderId,
      action: '补正',
      actorRole: operatorRole as any,
      actorName: operatorName,
      fromStatus: order.status,
      toStatus: newStatus,
      remark: `登记员补正：${correctionNote || '无补充说明'}`,
      exceptionReason: exceptionReason || '',
    });

    return { success: true, order: this.getOrderById(orderId)! };
  }

  processOrder(orderId: string, operatorId: string, operatorName: string, operatorRole: string, data: {
    approved: boolean;
    exceptionReason?: string;
    version: number;
  }): { success: boolean; order?: RectificationOrderDTO; reason?: string } {
    const db = getDb();
    const order = this.getOrderById(orderId);
    if (!order) return { success: false, reason: '安全整改单不存在' };

    if (order.status !== 'pending') {
      return { success: false, reason: `状态冲突：当前状态为【${order.status}】，仅待核验的单据可办理` };
    }

    if (data.version !== order.version) {
      return { success: false, reason: `旧版本冲突：当前版本为${order.version}，提交版本为${data.version}，请刷新后重试` };
    }

    if (order.evidence.length === 0 && data.approved) {
      return { success: false, reason: '缺证据：该安全整改单尚未上传证据，无法审核通过' };
    }

    const now = new Date().toISOString();
    const newVersion = order.version + 1;
    const newStatus: OrderStatus = data.approved ? 'inspecting' : 'failed';
    const action = data.approved ? '办理' : '驳回';

    const exceptionReason = data.approved ? '' : (data.exceptionReason || '审核未通过');

    db.prepare(
      `UPDATE rectification_orders SET status = ?, version = ?, exception_reason = ?, updated_at = ? WHERE id = ?`
    ).run(newStatus, newVersion, exceptionReason, now, orderId);

    this.addOperationLog(db, {
      orderId,
      operatorId,
      operatorName,
      operatorRole,
      action,
      fromStatus: order.status,
      toStatus: newStatus,
      detail: data.approved ? '审核通过，推进到核验中' : `审核驳回：${exceptionReason}`,
      exceptionReason,
    });

    this.addAuditTrail(db, {
      orderId,
      action,
      actorRole: operatorRole as any,
      actorName: operatorName,
      fromStatus: order.status,
      toStatus: newStatus,
      remark: data.approved ? '审核主管审核通过，推进到核验中' : `审核主管驳回：${exceptionReason}`,
      exceptionReason,
    });

    return { success: true, order: this.getOrderById(orderId)! };
  }

  inspectOrder(orderId: string, operatorId: string, operatorName: string, operatorRole: string, data: {
    passed: boolean;
    exceptionReason?: string;
    version: number;
  }): { success: boolean; order?: RectificationOrderDTO; reason?: string } {
    const db = getDb();
    const order = this.getOrderById(orderId);
    if (!order) return { success: false, reason: '安全整改单不存在' };

    if (order.status !== 'inspecting') {
      return { success: false, reason: `状态冲突：当前状态为【${order.status}】，仅核验中的单据可复查销项` };
    }

    if (data.version !== order.version) {
      return { success: false, reason: `旧版本冲突：当前版本为${order.version}，提交版本为${data.version}，请刷新后重试` };
    }

    const now = new Date().toISOString();
    const newVersion = order.version + 1;
    const newStatus: OrderStatus = data.passed ? 'completed' : 'failed';
    const action = data.passed ? '复查销项通过' : '复查销项不通过';
    const exceptionReason = data.passed ? '' : (data.exceptionReason || '复查不通过');

    db.prepare(
      `UPDATE rectification_orders SET status = ?, version = ?, exception_reason = ?, updated_at = ? WHERE id = ?`
    ).run(newStatus, newVersion, exceptionReason, now, orderId);

    this.addOperationLog(db, {
      orderId,
      operatorId,
      operatorName,
      operatorRole,
      action,
      fromStatus: order.status,
      toStatus: newStatus,
      detail: data.passed ? '复查通过，核验完成' : `复查不通过：${exceptionReason}`,
      exceptionReason,
    });

    this.addAuditTrail(db, {
      orderId,
      action,
      actorRole: operatorRole as any,
      actorName: operatorName,
      fromStatus: order.status,
      toStatus: newStatus,
      remark: data.passed ? '复查销项通过，核验完成' : `复查销项不通过：${exceptionReason}`,
      exceptionReason,
    });

    return { success: true, order: this.getOrderById(orderId)! };
  }

  reviewOrder(orderId: string, operatorId: string, operatorName: string, operatorRole: string, data: {
    archived: boolean;
    remark?: string;
    evidence?: string[];
    exceptionReason?: string;
    version: number;
  }): { success: boolean; order?: RectificationOrderDTO; reason?: string } {
    const db = getDb();
    const order = this.getOrderById(orderId);
    if (!order) return { success: false, reason: '安全整改单不存在' };

    if (order.status !== 'completed') {
      return { success: false, reason: `状态冲突：当前状态为【${order.status}】，仅核验完成的单据可复核归档` };
    }

    if (data.version !== order.version) {
      return { success: false, reason: `旧版本冲突：当前版本为${order.version}，提交版本为${data.version}，请刷新后重试` };
    }

    if (!data.archived && !data.exceptionReason) {
      return { success: false, reason: '退回必须填写异常原因' };
    }

    const now = new Date().toISOString();
    const newVersion = order.version + 1;
    const newStatus: OrderStatus = data.archived ? 'archived' : 'inspecting';
    const action = data.archived ? '归档' : '退回';
    const remark = data.remark || '';
    const evidence = data.evidence || order.evidence;
    const exceptionReason = data.archived ? '' : (data.exceptionReason || '复核退回');

    const evidenceSummary = evidence.length > 0
      ? `证据${evidence.length}件(${evidence.slice(0, 2).join(', ')}${evidence.length > 2 ? '...' : ''})`
      : '无证据';

    db.prepare(
      `UPDATE rectification_orders SET status = ?, version = ?, evidence = ?, exception_reason = ?, updated_at = ? WHERE id = ?`
    ).run(newStatus, newVersion, JSON.stringify(evidence), exceptionReason, now, orderId);

    this.addOperationLog(db, {
      orderId,
      operatorId,
      operatorName,
      operatorRole,
      action,
      fromStatus: order.status,
      toStatus: newStatus,
      detail: data.archived
        ? `复核归档：${remark}；${evidenceSummary}`
        : `复核退回：${remark}；${evidenceSummary}`,
      exceptionReason,
    });

    this.addAuditTrail(db, {
      orderId,
      action,
      actorRole: operatorRole as any,
      actorName: operatorName,
      fromStatus: order.status,
      toStatus: newStatus,
      remark: data.archived
        ? `复核负责人归档：${remark}；${evidenceSummary}`
        : `复核负责人退回：${remark}；${evidenceSummary}`,
      exceptionReason,
    });

    return { success: true, order: this.getOrderById(orderId)! };
  }

  confirmOrder(orderId: string, operatorId: string, operatorName: string, operatorRole: string, data: {
    confirmed: boolean;
    remark?: string;
    evidence?: string[];
    exceptionReason?: string;
    version: number;
  }): { success: boolean; order?: RectificationOrderDTO; reason?: string } {
    const db = getDb();
    const order = this.getOrderById(orderId);
    if (!order) return { success: false, reason: '安全整改单不存在' };

    if (order.status !== 'completed') {
      return { success: false, reason: `状态冲突：当前状态为【${order.status}】，仅核验完成的单据可进行业主确认` };
    }

    if (data.version !== order.version) {
      return { success: false, reason: `旧版本冲突：当前版本为${order.version}，提交版本为${data.version}，请刷新后重试` };
    }

    if (!data.confirmed && !data.exceptionReason) {
      return { success: false, reason: '驳回必须填写异常原因' };
    }

    const now = new Date().toISOString();
    const newVersion = order.version + 1;
    const newStatus: OrderStatus = data.confirmed ? 'archived' : 'inspecting';
    const action = data.confirmed ? '业主确认归档' : '业主退回';
    const remark = data.remark || '';
    const evidence = data.evidence || order.evidence;
    const exceptionReason = data.confirmed ? '' : (data.exceptionReason || '业主退回');

    const evidenceSummary = evidence.length > 0
      ? `证据${evidence.length}件(${evidence.slice(0, 2).join(', ')}${evidence.length > 2 ? '...' : ''})`
      : '无证据';

    db.prepare(
      `UPDATE rectification_orders SET status = ?, version = ?, evidence = ?, exception_reason = ?, updated_at = ? WHERE id = ?`
    ).run(newStatus, newVersion, JSON.stringify(evidence), exceptionReason, now, orderId);

    this.addOperationLog(db, {
      orderId,
      operatorId,
      operatorName,
      operatorRole,
      action,
      fromStatus: order.status,
      toStatus: newStatus,
      detail: data.confirmed
        ? `业主确认归档：${remark}；${evidenceSummary}`
        : `业主退回：${remark}；${evidenceSummary}`,
      exceptionReason,
    });

    this.addAuditTrail(db, {
      orderId,
      action,
      actorRole: operatorRole as any,
      actorName: operatorName,
      fromStatus: order.status,
      toStatus: newStatus,
      remark: data.confirmed
        ? `业主确认归档：${remark}；${evidenceSummary}`
        : `业主退回：${remark}；${evidenceSummary}`,
      exceptionReason,
    });

    return { success: true, order: this.getOrderById(orderId)! };
  }

  batchOperation(
    orderIds: string[],
    action: 'correct' | 'process' | 'inspect' | 'review' | 'confirm',
    operatorId: string,
    operatorName: string,
    operatorRole: string,
    payload: Record<string, unknown>,
    versions?: Record<string, number>
  ): BatchResult[] {
    const results: BatchResult[] = [];

    for (const orderId of orderIds) {
      try {
        let result: { success: boolean; order?: RectificationOrderDTO; reason?: string };
        const version = versions?.[orderId] ?? (payload.version as number | undefined) ?? 0;

        switch (action) {
          case 'correct':
            result = this.correctOrder(orderId, operatorId, operatorName, operatorRole, {
              evidence: payload.evidence as string[] | undefined,
              correctionNote: payload.correctionNote as string | undefined,
              exceptionReason: payload.exceptionReason as string | undefined,
              version,
            });
            break;
          case 'process':
            result = this.processOrder(orderId, operatorId, operatorName, operatorRole, {
              approved: payload.approved as boolean,
              exceptionReason: payload.exceptionReason as string | undefined,
              version,
            });
            break;
          case 'inspect':
            result = this.inspectOrder(orderId, operatorId, operatorName, operatorRole, {
              passed: payload.passed as boolean,
              exceptionReason: payload.exceptionReason as string | undefined,
              version,
            });
            break;
          case 'review':
            result = this.reviewOrder(orderId, operatorId, operatorName, operatorRole, {
              archived: payload.archived as boolean,
              remark: payload.remark as string | undefined,
              evidence: payload.evidence as string[] | undefined,
              exceptionReason: payload.exceptionReason as string | undefined,
              version,
            });
            break;
          case 'confirm':
            result = this.confirmOrder(orderId, operatorId, operatorName, operatorRole, {
              confirmed: payload.confirmed as boolean,
              remark: payload.remark as string | undefined,
              evidence: payload.evidence as string[] | undefined,
              exceptionReason: payload.exceptionReason as string | undefined,
              version,
            });
            break;
          default:
            result = { success: false, reason: '未知操作类型' };
        }

        results.push({
          orderId,
          success: result.success,
          newStatus: result.order?.status,
          reason: result.reason,
        });
      } catch (error) {
        results.push({
          orderId,
          success: false,
          reason: `系统异常：${error instanceof Error ? error.message : '未知错误'}`,
        });
      }
    }

    return results;
  }

  getOperationLogs(orderId: string): OperationLogDTO[] {
    const db = getDb();
    const rows = db.prepare(
      'SELECT * FROM operation_logs WHERE order_id = ? ORDER BY created_at DESC'
    ).all(orderId) as OperationLogRow[];
    return rows.map(logRowToDTO);
  }

  getAuditTrails(orderId: string): AuditTrailDTO[] {
    const db = getDb();
    const rows = db.prepare(
      'SELECT * FROM audit_trails WHERE order_id = ? ORDER BY created_at DESC'
    ).all(orderId) as AuditTrailRow[];
    return rows.map(auditRowToDTO);
  }

  getRecentLogs(limit: number = 20): OperationLogDTO[] {
    const db = getDb();
    const rows = db.prepare(
      'SELECT * FROM operation_logs ORDER BY created_at DESC LIMIT ?'
    ).all(limit) as OperationLogRow[];
    return rows.map(logRowToDTO);
  }

  getDashboardStats(): DashboardStats {
    const db = getDb();
    const rows = db.prepare(
      "SELECT status, COUNT(*) as cnt FROM rectification_orders GROUP BY status"
    ).all() as { status: OrderStatus; cnt: number }[];

    const stats: DashboardStats = {
      pending: 0,
      inspecting: 0,
      completed: 0,
      failed: 0,
      archived: 0,
      total: 0,
    };

    for (const row of rows) {
      stats[row.status] = row.cnt;
      stats.total += row.cnt;
    }

    return stats;
  }

  getWarnings(): WarningItem[] {
    const db = getDb();
    const now = new Date();
    const rows = db.prepare(
      'SELECT ro.*, u.display_name as assignee_name FROM rectification_orders ro LEFT JOIN users u ON ro.assignee_id = u.id WHERE ro.status != ? ORDER BY ro.due_date ASC'
    ).all('archived') as (RectificationOrderRow & { assignee_name: string })[];

    return rows.map(row => {
      const level = this.calculateWarningLevel(row.due_date, now);
      const dueDate = new Date(row.due_date);
      const daysRemaining = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      return {
        orderId: row.id,
        orderNo: row.order_no,
        projectName: row.project_name,
        hazardDescription: row.hazard_description,
        dueDate: row.due_date,
        assigneeName: row.assignee_name || '未知',
        level,
        daysRemaining,
      };
    });
  }

  private calculateWarningLevel(dueDate: string, now: Date): WarningLevel {
    const due = new Date(dueDate);
    const diff = due.getTime() - now.getTime();
    const daysRemaining = diff / (1000 * 60 * 60 * 24);

    if (daysRemaining < 0) return 'overdue';
    if (daysRemaining <= 3) return 'approaching';
    return 'normal';
  }

  private addOperationLog(db: any, data: {
    orderId: string;
    operatorId: string;
    operatorName: string;
    operatorRole: string;
    action: string;
    fromStatus: OrderStatus;
    toStatus: OrderStatus;
    detail: string;
    exceptionReason: string;
  }) {
    db.prepare(
      `INSERT INTO operation_logs (id, order_id, operator_id, operator_name, operator_role, action, from_status, to_status, detail, exception_reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(uuidv4(), data.orderId, data.operatorId, data.operatorName, data.operatorRole, data.action, data.fromStatus, data.toStatus, data.detail, data.exceptionReason);
  }

  private addAuditTrail(db: any, data: {
    orderId: string;
    action: string;
    actorRole: string;
    actorName: string;
    fromStatus: OrderStatus;
    toStatus: OrderStatus;
    remark: string;
    exceptionReason: string;
  }) {
    db.prepare(
      `INSERT INTO audit_trails (id, order_id, action, actor_role, actor_name, from_status, to_status, remark, exception_reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(uuidv4(), data.orderId, data.action, data.actorRole, data.actorName, data.fromStatus, data.toStatus, data.remark, data.exceptionReason);
  }
}

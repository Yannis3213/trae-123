import { Injectable, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { v4 as uuidv4 } from 'uuid';
import {
  type CheckRow,
  type AuthUser,
  type CheckStatus,
  type UserRole,
  type ProcessingAction,
  type AbnormalReasonCategory,
  ACTION_REQUIRED_STATUS,
  ACTION_REQUIRED_ROLE,
} from '../shared/types.js';

@Injectable()
export class ChecksService {
  constructor(private dbService: DatabaseService) {}

  findAll(filters: {
    status?: CheckStatus;
    handlerId?: string;
    keyword?: string;
    role?: UserRole;
  }, user: AuthUser): CheckRow[] {
    if (filters?.role && filters.role !== user.role) {
      throw new ForbiddenException('禁止筛选非当前角色的核查单');
    }
    if (filters?.handlerId && filters.handlerId !== user.id) {
      throw new ForbiddenException('禁止筛选非当前处理人的核查单');
    }
    let sql = 'SELECT * FROM "check" WHERE current_handler_id = ? AND current_handler_role = ?';
    const params: any[] = [user.id, user.role];
    if (filters?.status) {
      sql += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters?.keyword) {
      sql += ' AND (customer_name LIKE ? OR customer_code LIKE ? OR abnormal_type LIKE ? OR id LIKE ?)';
      const kw = `%${filters.keyword}%`;
      params.push(kw, kw, kw, kw);
    }
    sql += ' ORDER BY created_at DESC';
    return this.dbService.query<CheckRow>(sql, params);
  }

  findById(id: string): CheckRow | undefined {
    return this.dbService.get<CheckRow>('SELECT * FROM "check" WHERE id = ?', [id]);
  }

  create(data: {
    abnormal_trade_id: string;
    abnormal_type: string;
    customer_name: string;
    customer_code: string;
    trade_detail: string;
    trade_time: string;
    abnormal_amount: number;
    deadline: string;
  }, user: AuthUser): CheckRow {
    const now = new Date().toISOString();
    const id = uuidv4();
    this.dbService.run(
      `INSERT INTO "check" (id, abnormal_trade_id, abnormal_type, customer_name, customer_code,
        trade_detail, trade_time, abnormal_amount, status, current_handler_id, current_handler_role,
        version, deadline, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_correction', ?, 'advisor', 1, ?, ?, ?)`,
      [
        id, data.abnormal_trade_id, data.abnormal_type, data.customer_name,
        data.customer_code, data.trade_detail, data.trade_time, data.abnormal_amount,
        user.id, data.deadline, now, now,
      ],
    );
    this.addProcessingRecord(id, 'create', user, '创建核查单');
    return this.findById(id)!;
  }

  submit(id: string, user: AuthUser, version: number, body: {
    check_conclusion: string;
    supplementary_materials?: string;
  }): CheckRow {
    const check = this.validateAction(id, user, 'submit', version);

    const hasMaterial = this.dbService.get(
      'SELECT id FROM attachment WHERE check_id = ? AND category = ?',
      [id, 'abnormal_material'],
    );
    if (!hasMaterial) {
      this.addAbnormalReason(id, '缺少异常材料附件，无法提交', 'missing_material');
      throw new ConflictException('缺少异常材料附件，无法提交');
    }

    const hasEvidence = this.dbService.get(
      'SELECT id FROM attachment WHERE check_id = ? AND category = ?',
      [id, 'registration_evidence'],
    );
    if (!hasEvidence) {
      this.addAbnormalReason(id, '缺少登记证据附件，无法提交', 'missing_evidence');
      throw new ConflictException('缺少登记证据附件，无法提交');
    }

    const complianceUser = this.dbService.get<{id: string}>('SELECT id FROM user WHERE role = ? LIMIT 1', ['compliance']);
    const now = new Date().toISOString();
    this.dbService.run(
      `UPDATE "check" SET status = 'under_review', current_handler_role = 'compliance', current_handler_id = ?,
        check_conclusion = ?, supplementary_materials = ?, submitted_at = ?, submitted_by = ?,
        version = version + 1, updated_at = ?
       WHERE id = ?`,
      [complianceUser!.id, body.check_conclusion, body.supplementary_materials || null, now, user.id, now, id],
    );
    this.addProcessingRecord(id, 'submit', user, '理财顾问提交核查单');
    return this.findById(id)!;
  }

  reviewPass(id: string, user: AuthUser, version: number, body: {
    review_opinion: string;
  }): CheckRow {
    const check = this.validateAction(id, user, 'review_pass', version);

    const now_time = new Date();
    if (now_time > new Date(check.deadline)) {
      this.addAbnormalReason(id, `核查单已超过截止日期${check.deadline}，当前仍处于审核中`, 'timeout');
      throw new ConflictException(`核查单已超过截止日期${check.deadline}，不允许复核`);
    }

    const hasEvidence = this.dbService.get(
      'SELECT id FROM attachment WHERE check_id = ? AND category = ?',
      [id, 'review_evidence'],
    );
    if (!hasEvidence) {
      this.addAbnormalReason(id, '缺少复核证据附件，无法通过复核', 'missing_evidence');
      throw new ConflictException('缺少复核证据附件，无法通过复核');
    }

    const managerUser = this.dbService.get<{id: string}>('SELECT id FROM user WHERE role = ? LIMIT 1', ['manager']);
    const now = new Date().toISOString();
    this.dbService.run(
      `UPDATE "check" SET current_handler_role = 'manager', current_handler_id = ?,
        review_opinion = ?, review_passed = 1, reviewed_at = ?, reviewed_by = ?,
        version = version + 1, updated_at = ?
       WHERE id = ?`,
      [managerUser!.id, body.review_opinion, now, user.id, now, id],
    );
    this.addProcessingRecord(id, 'review_pass', user, '合规审核通过，转营业部经理确认');
    return this.findById(id)!;
  }

  reviewReject(id: string, user: AuthUser, version: number, body: {
    review_opinion: string;
  }): CheckRow {
    this.validateAction(id, user, 'review_reject', version);

    const advisorUser = this.dbService.get<{submitted_by: string}>(
      'SELECT submitted_by FROM "check" WHERE id = ?',
      [id],
    );
    const now = new Date().toISOString();
    this.dbService.run(
      `UPDATE "check" SET status = 'pending_correction', current_handler_role = 'advisor', current_handler_id = ?,
        review_opinion = ?, review_passed = 0, reviewed_at = ?, reviewed_by = ?,
        version = version + 1, updated_at = ?
       WHERE id = ?`,
      [advisorUser!.submitted_by || user.id, body.review_opinion, now, user.id, now, id],
    );
    this.addProcessingRecord(id, 'review_reject', user, '合规审核驳回，退回理财顾问修改');
    return this.findById(id)!;
  }

  confirmPass(id: string, user: AuthUser, version: number, body: {
    confirm_opinion: string;
  }): CheckRow {
    const check = this.validateAction(id, user, 'confirm_pass', version);

    const now_time = new Date();
    if (now_time > new Date(check.deadline)) {
      this.addAbnormalReason(id, `核查单已超过截止日期${check.deadline}，确认时发现超时`, 'timeout');
      throw new ConflictException(`核查单已超过截止日期${check.deadline}，不允许确认`);
    }

    const hasEvidence = this.dbService.get(
      'SELECT id FROM attachment WHERE check_id = ? AND category = ?',
      [id, 'confirm_evidence'],
    );
    if (!hasEvidence) {
      this.addAbnormalReason(id, '缺少确认证据附件，无法通过确认', 'missing_evidence');
      throw new ConflictException('缺少确认证据附件，无法通过确认');
    }

    const now = new Date().toISOString();
    this.dbService.run(
      `UPDATE "check" SET status = 'completed',
        confirm_opinion = ?, confirm_passed = 1,
        confirmed_at = ?, confirmed_by = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      [body.confirm_opinion, now, user.id, now, id],
    );
    this.addProcessingRecord(id, 'confirm_pass', user, '经理确认通过');
    return this.findById(id)!;
  }

  confirmReject(id: string, user: AuthUser, version: number, body: {
    confirm_opinion: string;
  }): CheckRow {
    const check = this.validateAction(id, user, 'confirm_reject', version);

    const complianceUser = this.dbService.get<{id: string}>('SELECT id FROM user WHERE role = ? LIMIT 1', ['compliance']);
    const now = new Date().toISOString();
    this.dbService.run(
      `UPDATE "check" SET current_handler_role = 'compliance', current_handler_id = ?,
        confirm_opinion = ?, confirm_passed = 0,
        confirmed_at = ?, confirmed_by = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      [complianceUser!.id, body.confirm_opinion, now, user.id, now, id],
    );
    this.addProcessingRecord(id, 'confirm_reject', user, '经理确认驳回，退回合规专员重新复核');
    return this.findById(id)!;
  }

  returnToAdvisor(id: string, user: AuthUser, version: number, body: {
    remark: string;
  }): CheckRow {
    const check = this.validateAction(id, user, 'return', version);

    if (user.role === 'manager') {
      const complianceUser = this.dbService.get<{id: string}>('SELECT id FROM user WHERE role = ? LIMIT 1', ['compliance']);
      const now = new Date().toISOString();
      this.dbService.run(
        `UPDATE "check" SET current_handler_role = 'compliance', current_handler_id = ?,
          version = version + 1, updated_at = ?
         WHERE id = ?`,
        [complianceUser!.id, now, id],
      );
      this.addProcessingRecord(id, 'return', user, body.remark || '营业部经理退回合规专员');
    } else {
      const advisorUser = this.dbService.get<{submitted_by: string}>(
        'SELECT submitted_by FROM "check" WHERE id = ?',
        [id],
      );
      const now = new Date().toISOString();
      this.dbService.run(
        `UPDATE "check" SET status = 'pending_correction', current_handler_role = 'advisor', current_handler_id = ?,
          version = version + 1, updated_at = ?
         WHERE id = ?`,
        [advisorUser?.submitted_by || user.id, now, id],
      );
      this.addProcessingRecord(id, 'return', user, body.remark || '退回理财顾问补正');
    }
    return this.findById(id)!;
  }

  private validateAction(
    id: string,
    user: AuthUser,
    action: ProcessingAction,
    version: number,
  ): CheckRow {
    const check = this.dbService.get<CheckRow>('SELECT * FROM "check" WHERE id = ?', [id]);
    if (!check) throw new BadRequestException('核查单不存在');

    const requiredStatus = ACTION_REQUIRED_STATUS[action];
    if (!requiredStatus) throw new BadRequestException('未知操作');

    if (check.status !== requiredStatus) {
      const reason = `状态冲突：当前状态 ${check.status} 不允许执行 ${action} 操作，需要状态 ${requiredStatus}`;
      this.addAbnormalReason(id, reason, 'status_conflict');
      throw new ConflictException(reason);
    }

    const requiredRole = ACTION_REQUIRED_ROLE[action];
    const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role as any)) {
      const reason = `越权操作：当前角色 ${user.role} 无权执行 ${action} 操作，需要 ${allowedRoles.join(' 或 ')} 角色`;
      this.addAbnormalReason(id, reason, 'wrong_role');
      throw new ForbiddenException(reason);
    }

    if (check.current_handler_id !== user.id) {
      const reason = `非当前处理人：当前处理人为 ${check.current_handler_role}，您以 ${user.role} 角色无权操作`;
      this.addAbnormalReason(id, reason, 'wrong_handler');
      throw new ForbiddenException(reason);
    }

    if (check.version !== version) {
      const reason = `版本冲突：提交版本 ${version}，当前版本 ${check.version}，数据已被他人修改`;
      this.addAbnormalReason(id, reason, 'version_conflict');
      throw new ConflictException(reason);
    }

    return check;
  }

  findGroups(user: AuthUser) {
    const checks = this.findAll({}, user);
    const pendingCorrection = checks.filter(c => c.status === 'pending_correction').length;
    const underReview = checks.filter(c => c.status === 'under_review').length;
    const completed = checks.filter(c => c.status === 'completed').length;
    return { pending_correction: pendingCorrection, under_review: underReview, completed };
  }

  findDetailById(id: string) {
    const check = this.findById(id);
    if (!check) return null;

    const attachments = this.dbService.query(
      'SELECT * FROM attachment WHERE check_id = ? ORDER BY uploaded_at DESC',
      [id],
    );
    const records = this.dbService.query(
      'SELECT * FROM processing_record WHERE check_id = ? ORDER BY created_at ASC',
      [id],
    );
    const reasons = this.dbService.query(
      'SELECT * FROM abnormal_reason WHERE check_id = ? ORDER BY created_at DESC',
      [id],
    );

    return { ...check, attachments, records, abnormalReasons: reasons };
  }

  addProcessingRecord(
    checkId: string,
    action: ProcessingAction,
    user: AuthUser,
    remark: string,
  ) {
    const now = new Date().toISOString();
    this.dbService.run(
      'INSERT INTO processing_record (id, check_id, action, operator_id, operator_role, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [uuidv4(), checkId, action, user.id, user.role, remark, now],
    );
  }

  addAbnormalReason(
    checkId: string,
    reason: string,
    category: AbnormalReasonCategory,
  ) {
    const now = new Date().toISOString();
    this.dbService.run(
      'INSERT INTO abnormal_reason (id, check_id, reason, category, created_at) VALUES (?, ?, ?, ?, ?)',
      [uuidv4(), checkId, reason, category, now],
    );
  }
}

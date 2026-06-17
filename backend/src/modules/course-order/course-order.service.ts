import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CourseOrder, OrderStatus, WarningLevel } from '../../entities/course-order.entity';
import { CourseBooking } from '../../entities/course-booking.entity';
import { CourseVerification, VerificationStatus } from '../../entities/course-verification.entity';
import { TrainingFeedback } from '../../entities/training-feedback.entity';
import { AuditLog, AuditAction } from '../../entities/audit-log.entity';
import { User, UserRole } from '../../entities/user.entity';
import * as dayjs from 'dayjs';

export interface ReviewResult {
  passed: boolean;
  abnormalReasons: string[];
  bookingIssues: string[];
  verificationIssues: string[];
  feedbackIssues: string[];
}

export interface ResponsibleInfo {
  role: UserRole | '';
  name: string;
  reason: string;
}

@Injectable()
export class CourseOrderService {
  constructor(
    @InjectRepository(CourseOrder) private orderRepo: Repository<CourseOrder>,
    @InjectRepository(CourseBooking) private bookingRepo: Repository<CourseBooking>,
    @InjectRepository(CourseVerification) private verificationRepo: Repository<CourseVerification>,
    @InjectRepository(TrainingFeedback) private feedbackRepo: Repository<TrainingFeedback>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
    @InjectRepository(User) private userRepo: Repository<User>,
  ) {}

  private async getOperator(operatorId: string) {
    const operator = await this.userRepo.findOneBy({ id: operatorId });
    if (!operator) {
      throw new ForbiddenException('操作人不存在');
    }
    return operator;
  }

  private checkRole(operator: User, allowedRoles: UserRole[]) {
    if (!allowedRoles.includes(operator.role)) {
      throw new ForbiddenException(
        `角色【${this.getRoleLabel(operator.role)}】无权执行此操作，需要：${allowedRoles.map((r) => this.getRoleLabel(r)).join('、')}`,
      );
    }
  }

  private checkStatus(order: any, allowedStatuses: OrderStatus[]) {
    if (!allowedStatuses.includes(order.status)) {
      throw new BadRequestException(
        `当前状态【${this.getStatusText(order.status)}】不可执行此操作，需要：${allowedStatuses.map((s) => this.getStatusText(s)).join('、')}`,
      );
    }
  }

  private checkNode(order: any, allowedNodes: string[]) {
    if (!allowedNodes.includes(order.currentNode)) {
      throw new BadRequestException(
        `当前节点【${this.getNodeLabel(order.currentNode)}】不可执行此操作，需要在：${allowedNodes.map((n) => this.getNodeLabel(n)).join('、')}阶段办理`,
      );
    }
  }

  private checkStatusConflict(order: any, operation: string) {
    const conflict = this.detectStatusConflict(order);
    if (conflict.hasConflict) {
      const reasons = conflict.reasons.map((r, i) => `${i + 1}. ${r}`).join('；');
      throw new BadRequestException(
        `状态冲突阻断${operation}：${reasons}。请先处置状态冲突后再办理。`,
      );
    }
  }

  private canSkipNodeCheck(operator: User, order: any): boolean {
    if (operator.role === 'manager') return true;
    if (order.status === 'completed') return true;
    return false;
  }

  async findAll(status?: OrderStatus, role?: string, userId?: string) {
    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.consultant', 'consultant')
      .leftJoinAndSelect('order.supervisor', 'supervisor')
      .leftJoinAndSelect('order.manager', 'manager')
      .orderBy('order.createdAt', 'DESC');

    if (status) {
      qb.andWhere('order.status = :status', { status });
    }

    if (role && userId) {
      if (role === 'consultant') {
        qb.andWhere('order.consultantId = :userId', { userId });
      }
    }

    const orders = await qb.getMany();
    return orders.map((order) => this.enrichOrder(order));
  }

  async findOne(id: string, operatorId?: string) {
    const order = await this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.bookings', 'bookings')
      .leftJoinAndSelect('order.verifications', 'verifications')
      .leftJoinAndSelect('order.feedbacks', 'feedbacks')
      .leftJoinAndSelect('order.auditLogs', 'auditLogs')
      .leftJoinAndSelect('order.consultant', 'consultant')
      .leftJoinAndSelect('order.supervisor', 'supervisor')
      .leftJoinAndSelect('order.manager', 'manager')
      .where('order.id = :id', { id })
      .orderBy('auditLogs.createdAt', 'ASC')
      .addOrderBy('bookings.createdAt', 'ASC')
      .addOrderBy('verifications.createdAt', 'ASC')
      .addOrderBy('feedbacks.createdAt', 'ASC')
      .getOne();

    if (!order) {
      throw new NotFoundException('课程单不存在');
    }

    let operatorRole: UserRole | undefined;
    if (operatorId) {
      const operator = await this.userRepo.findOneBy({ id: operatorId });
      if (operator) {
        operatorRole = operator.role;
      }
    }

    return this.enrichOrderWithDetail(order, operatorRole);
  }

  private enrichOrder(order: CourseOrder) {
    const { warningLevel, daysLeft } = this.calculateWarning(order);
    const responsibleInfo = this.calculateResponsiblePerson(order);
    const timeoutReason = this.calculateNodeTimeoutReason(order, warningLevel);
    const statusConflictInfo = this.detectStatusConflict(order);
    return {
      ...order,
      warningLevel,
      daysLeft,
      statusText: this.getStatusText(order.status),
      warningText: this.getWarningText(warningLevel),
      nodeLabel: this.getNodeLabel(order.currentNode),
      responsibleInfo,
      timeoutReason,
      statusConflictInfo,
      statusConflict: statusConflictInfo,
    };
  }

  private enrichOrderWithDetail(order: CourseOrder, operatorRole?: UserRole) {
    const enriched = this.enrichOrder(order);
    const reviewResult = this.validateOrderForReview(order);
    const responsibleInfo = enriched.responsibleInfo;
    const role = operatorRole || responsibleInfo.role;
    return {
      ...enriched,
      reviewResult,
      canReview: order.status === 'reviewing' && !enriched.statusConflictInfo.hasConflict,
      canSubmit: order.status === 'pending_fix' && order.currentNode === 'booking' && !enriched.statusConflictInfo.hasConflict,
      canComplete: order.status === 'reviewing' && order.currentNode === 'completed' && !enriched.statusConflictInfo.hasConflict,
      canSaveVerification: this.canSaveVerificationByRoleAndNode(role as UserRole, order.status as OrderStatus, order.currentNode) && !enriched.statusConflictInfo.hasConflict,
      canSaveFeedback: this.canSaveFeedbackByRoleAndNode(role as UserRole, order.status as OrderStatus, order.currentNode) && !enriched.statusConflictInfo.hasConflict,
      canHandleTimeout: this.canHandleTimeout(role as UserRole, order) && !enriched.statusConflictInfo.hasConflict,
      canResolveConflict: this.canResolveConflict(role as UserRole, order, enriched.statusConflictInfo),
      statusConflict: enriched.statusConflictInfo,
    };
  }

  private canSaveVerificationByRoleAndNode(role: UserRole, status: OrderStatus, currentNode: string): boolean {
    if (role !== 'supervisor') return false;
    if (status === 'completed') return false;
    if (currentNode === 'booking') return false;
    return currentNode === 'verification' || currentNode === 'feedback';
  }

  private canSaveFeedbackByRoleAndNode(role: UserRole, status: OrderStatus, currentNode: string): boolean {
    if (!['supervisor', 'consultant'].includes(role)) return false;
    if (status === 'completed') return false;
    if (currentNode === 'booking') return false;
    if (currentNode === 'verification') return false;
    return currentNode === 'feedback';
  }

  private canHandleTimeout(role: UserRole, order: any): boolean {
    if (!['supervisor', 'manager'].includes(role)) return false;
    return order.warningLevel === 'overdue' || order.warningLevel === 'warning';
  }

  private canResolveConflict(
    role: UserRole,
    order: any,
    statusConflict: { hasConflict: boolean; reasons: string[] },
  ): { canResolve: boolean; allowedActions: string[] } {
    if (!statusConflict.hasConflict) {
      return { canResolve: false, allowedActions: [] };
    }

    const allowedActions: string[] = [];

    if (role === 'manager') {
      allowedActions.push('reset_to_booking', 'fix_records', 'void_order');
    } else if (role === 'supervisor') {
      if (order.currentNode === 'verification' || order.currentNode === 'feedback') {
        allowedActions.push('fix_records');
      }
    } else if (role === 'consultant') {
      if (order.currentNode === 'booking') {
        allowedActions.push('fix_records');
      }
    }

    return {
      canResolve: allowedActions.length > 0,
      allowedActions,
    };
  }

  calculateResponsiblePerson(order: CourseOrder): ResponsibleInfo {
    const { warningLevel } = this.calculateWarning(order);
    const node = order.currentNode;
    const status = order.status;
    const isOverdue = warningLevel === 'overdue';
    const isWarning = warningLevel === 'warning';

    if (status === 'completed' || node === 'completed') {
      return {
        role: 'manager',
        name: order.manager?.name || '',
        reason: isOverdue ? '已办结（存在历史逾期），门店经理最终确认' : '已办结，门店经理最终确认',
      };
    }

    if (node === 'verification') {
      if (isOverdue) {
        return {
          role: 'supervisor',
          name: order.supervisor?.name || '',
          reason: '核销阶段逾期，私教主管负责处置',
        };
      }
      if (isWarning) {
        return {
          role: 'supervisor',
          name: order.supervisor?.name || '',
          reason: '核销阶段临期，请私教主管尽快办理',
        };
      }
      return {
        role: 'supervisor',
        name: order.supervisor?.name || '',
        reason: '核销阶段，私教主管负责办理',
      };
    }

    if (node === 'feedback') {
      if (isOverdue) {
        return {
          role: 'supervisor',
          name: order.supervisor?.name || '',
          reason: '反馈阶段逾期，私教主管负责跟进',
        };
      }
      if (isWarning) {
        return {
          role: 'supervisor',
          name: order.supervisor?.name || '',
          reason: '反馈阶段临期，请私教主管尽快提交',
        };
      }
      return {
        role: 'supervisor',
        name: order.supervisor?.name || '',
        reason: '反馈阶段，私教主管负责提交',
      };
    }

    if (node === 'booking') {
      if (isOverdue) {
        return {
          role: 'consultant',
          name: order.consultant?.name || '',
          reason: status === 'pending_fix'
            ? '待补正阶段逾期，会籍顾问负责补正材料并提交'
            : '预约阶段逾期，会籍顾问负责提交复核',
        };
      }
      if (isWarning) {
        return {
          role: 'consultant',
          name: order.consultant?.name || '',
          reason: status === 'pending_fix'
            ? '待补正阶段临期，请会籍顾问尽快补正'
            : '预约阶段临期，请会籍顾问尽快提交',
        };
      }
      return {
        role: 'consultant',
        name: order.consultant?.name || '',
        reason: status === 'pending_fix'
          ? '待补正阶段，会籍顾问负责补正材料'
          : '预约阶段，会籍顾问负责',
      };
    }

    return { role: '', name: '', reason: '' };
  }

  calculateNodeTimeoutReason(order: CourseOrder, warningLevel: WarningLevel): string {
    if (warningLevel === 'normal') return '';
    const node = order.currentNode;

    if (warningLevel === 'overdue') {
      const reasons: Record<string, string> = {
        booking: '预约材料提交逾期，会籍顾问未在时限内提交完整材料',
        verification: '课时核销逾期，私教主管未在预约后3天内核销',
        feedback: '训练反馈逾期，私教主管未在核销后及时提交反馈',
        completed: '',
      };
      return reasons[node] || '办理超时';
    }

    if (warningLevel === 'warning') {
      const reasons: Record<string, string> = {
        booking: '预约阶段即将到期，请会籍顾问尽快提交复核',
        verification: '核销阶段即将到期，请私教主管尽快办理核销',
        feedback: '反馈阶段即将到期，请私教主管尽快提交反馈',
        completed: '',
      };
      return reasons[node] || '即将到期';
    }

    return '';
  }

  detectStatusConflict(order: any): {
    hasConflict: boolean;
    reasons: string[];
  } {
    const reasons: string[] = [];
    const status = order.status;
    const node = order.currentNode;
    const hasBooking = order.bookings && order.bookings.length > 0;
    const hasVerification = order.verifications && order.verifications.length > 0;
    const hasFeedback = order.feedbacks && order.feedbacks.length > 0;

    if (status === 'pending_fix') {
      if (node !== 'booking') {
        reasons.push(`状态冲突：状态为【待补正】但节点为【${this.getNodeLabel(node)}】，待补正仅可在【私教预约】节点`);
      }
    }
    if (status === 'reviewing') {
      if (node === 'booking') {
        reasons.push('状态冲突：状态为【复核中】但节点仍在【私教预约】，复核中应已进入核销或反馈阶段');
      }
    }
    if (status === 'completed') {
      if (node !== 'completed') {
        reasons.push(`状态冲突：状态为【办结】但节点为【${this.getNodeLabel(node)}】，办结节点应标记为已完成`);
      }
      if (!hasBooking || !hasVerification || !hasFeedback) {
        const missing: string[] = [];
        if (!hasBooking) missing.push('预约记录');
        if (!hasVerification) missing.push('核销记录');
        if (!hasFeedback) missing.push('反馈记录');
        reasons.push(`记录缺失：办结状态缺少${missing.join('、')}，三段记录不完整`);
      }
    }

    if (node === 'verification' && !hasBooking) {
      reasons.push('记录冲突：已进入【课时核销】节点但缺少【私教预约】记录');
    }
    if (node === 'feedback' && !hasVerification) {
      reasons.push('记录冲突：已进入【训练反馈】节点但缺少【课时核销】记录');
    }
    if (node === 'feedback' && !hasBooking) {
      reasons.push('记录冲突：已进入【训练反馈】节点但缺少【私教预约】记录');
    }

    if (hasVerification && node === 'booking') {
      reasons.push('进度超前：已有【课时核销】记录但节点仍在【私教预约】');
    }
    if (hasFeedback && node === 'booking') {
      reasons.push('进度超前：已有【训练反馈】记录但节点仍在【私教预约】');
    }
    if (hasFeedback && node === 'verification') {
      reasons.push('进度超前：已有【训练反馈】记录但节点仍在【课时核销】');
    }

    const dbHasConflict = typeof order.statusConflict === 'boolean'
      ? order.statusConflict
      : false;
    const dbReason = order.statusConflictReason || '';

    return {
      hasConflict: reasons.length > 0 || dbHasConflict,
      reasons: dbHasConflict && dbReason
        ? [...reasons, dbReason].filter(Boolean)
        : reasons,
    };
  }

  private calculateWarning(order: CourseOrder): {
    warningLevel: WarningLevel;
    daysLeft: number;
  } {
    if (!order.deadline) {
      return { warningLevel: 'normal', daysLeft: 999 };
    }
    const now = dayjs();
    const deadline = dayjs(order.deadline);
    const daysLeft = deadline.diff(now, 'day');

    if (daysLeft < 0) {
      return { warningLevel: 'overdue', daysLeft };
    } else if (daysLeft <= 1) {
      return { warningLevel: 'warning', daysLeft };
    }
    return { warningLevel: 'normal', daysLeft };
  }

  private getStatusText(status: OrderStatus): string {
    const map = {
      pending_fix: '待补正',
      reviewing: '复核中',
      completed: '办结',
    };
    return map[status];
  }

  private getWarningText(level: WarningLevel): string {
    const map = {
      normal: '正常',
      warning: '临期',
      overdue: '逾期',
    };
    return map[level];
  }

  private getRoleLabel(role: string): string {
    const map = {
      consultant: '会籍顾问',
      supervisor: '私教主管',
      manager: '门店经理',
    };
    return map[role] || role;
  }

  private getNodeLabel(node: string): string {
    const map: Record<string, string> = {
      booking: '私教预约',
      verification: '课时核销',
      feedback: '训练反馈',
      completed: '办结',
    };
    return map[node] || node;
  }

  validateOrderForReview(order: CourseOrder): ReviewResult {
    const abnormalReasons: string[] = [];
    const bookingIssues: string[] = [];
    const verificationIssues: string[] = [];
    const feedbackIssues: string[] = [];

    if (order.bookings && order.bookings.length > 0) {
      const booking = order.bookings[0];
      if (!booking.hasContract) {
        bookingIssues.push('缺少合同文件');
      }
      if (!booking.hasIdCard) {
        bookingIssues.push('缺少身份证复印件');
      }
      if (!booking.hasHealthDeclaration) {
        bookingIssues.push('缺少健康声明书');
      }
      if (!booking.isComplete) {
        bookingIssues.push('预约信息不完整');
      }
    } else {
      bookingIssues.push('未找到预约记录');
    }

    if (order.verifications && order.verifications.length > 0) {
      const verification = order.verifications[0];
      if (verification.status === 'overdue') {
        verificationIssues.push('课时核销逾期');
      }
      if (!verification.signatureImage) {
        verificationIssues.push('缺少会员签字确认');
      }
      if (verification.sessionsUsed <= 0) {
        verificationIssues.push('核销课时数异常');
      }
    } else {
      verificationIssues.push('未找到核销记录');
    }

    if (order.feedbacks && order.feedbacks.length > 0) {
      const feedback = order.feedbacks[0];
      if (!feedback.hasPhotoEvidence) {
        feedbackIssues.push('缺少训练照片证据');
      }
      if (!feedback.hasVideoEvidence) {
        feedbackIssues.push('缺少训练视频证据');
      }
      if (feedback.satisfactionScore <= 0) {
        feedbackIssues.push('未填写满意度评分');
      }
      if (!feedback.trainingContent) {
        feedbackIssues.push('未填写训练内容');
      }
    } else {
      feedbackIssues.push('未找到反馈记录');
    }

    abnormalReasons.push(...bookingIssues, ...verificationIssues, ...feedbackIssues);

    return {
      passed: abnormalReasons.length === 0,
      abnormalReasons,
      bookingIssues,
      verificationIssues,
      feedbackIssues,
    };
  }

  async submitForReview(orderId: string, operatorId: string) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['consultant']);
    this.checkStatus(order, ['pending_fix']);
    this.checkNode(order, ['booking']);
    this.checkStatusConflict(order, '提交复核');

    const reviewResult = this.validateOrderForReview(order as any);

    await this.orderRepo.save({
      id: orderId,
      status: 'reviewing' as OrderStatus,
      currentNode: 'verification',
      supervisorId: order.supervisor?.id || operatorId,
    });

    await this.createAuditLog({
      orderId,
      action: 'review',
      actionName: '提交复核',
      description: '会籍顾问提交私教主管复核',
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: 'pending_fix',
      toStatus: 'reviewing',
      nodeName: '提交复核',
      isAbnormal: false,
    });

    if (reviewResult.abnormalReasons.length > 0) {
      await this.createAuditLog({
        orderId,
        action: 'abnormal',
        actionName: '异常拦截',
        description: '复核校验发现异常',
        abnormalReason: reviewResult.abnormalReasons.join('；'),
        operatorId,
        operatorName: operator.name,
        operatorRole: operator.role,
        fromStatus: 'pending_fix',
        toStatus: 'reviewing',
        nodeName: '复核校验',
        isAbnormal: true,
      });

      await this.orderRepo.save({
        id: orderId,
        auditRemark: reviewResult.abnormalReasons.join('；'),
      });
    }

    return this.findOne(orderId);
  }

  async returnForFix(orderId: string, operatorId: string, reason: string) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['supervisor']);
    this.checkStatus(order, ['reviewing']);

    await this.orderRepo.save({
      id: orderId,
      status: 'pending_fix' as OrderStatus,
      currentNode: 'booking',
      fixRemark: reason,
      nodeTimeoutReason: `主管退回：${reason}`,
    });

    await this.createAuditLog({
      orderId,
      action: 'return',
      actionName: '退回补正',
      description: '私教主管审核不通过，退回会籍顾问补正',
      abnormalReason: reason,
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: 'reviewing',
      toStatus: 'pending_fix',
      nodeName: '退回补正',
      isAbnormal: true,
    });

    return this.findOne(orderId);
  }

  async completeOrder(orderId: string, operatorId: string) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['manager']);
    this.checkStatus(order, ['reviewing']);
    this.checkStatusConflict(order, '办结确认');

    const reviewResult = this.validateOrderForReview(order as any);

    if (!reviewResult.passed) {
      throw new BadRequestException('存在异常，无法办结：' + reviewResult.abnormalReasons.join('；'));
    }

    await this.orderRepo.save({
      id: orderId,
      status: 'completed' as OrderStatus,
      managerId: operatorId,
      currentNode: 'completed',
      responsiblePerson: operator.name,
    });

    await this.createAuditLog({
      orderId,
      action: 'complete',
      actionName: '确认办结',
      description: '门店经理确认办结',
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: 'reviewing',
      toStatus: 'completed',
      nodeName: '办结',
      isAbnormal: false,
    });

    return this.findOne(orderId);
  }

  async reviewBySupervisor(orderId: string, operatorId: string) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['supervisor']);
    this.checkStatus(order, ['reviewing']);

    const reviewResult = this.validateOrderForReview(order as any);

    await this.orderRepo.save({
      id: orderId,
      supervisorId: operatorId,
      auditRemark: reviewResult.abnormalReasons.join('；'),
    });

    await this.createAuditLog({
      orderId,
      action: 'verify',
      actionName: '私教主管复核',
      description: reviewResult.passed
        ? '私教主管复核通过'
        : '私教主管复核，发现异常：' + reviewResult.abnormalReasons.join('；'),
      abnormalReason: reviewResult.passed ? '' : reviewResult.abnormalReasons.join('；'),
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: 'reviewing',
      toStatus: 'reviewing',
      nodeName: '私教主管复核',
      isAbnormal: !reviewResult.passed,
    });

    return {
      ...(await this.findOne(orderId) as any),
      reviewResult,
    };
  }

  async fixOrder(orderId: string, operatorId: string, fixData: any) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['consultant']);
    this.checkStatus(order, ['pending_fix']);
    this.checkNode(order, ['booking']);
    this.checkStatusConflict(order, '补正材料');

    if (fixData.booking) {
      const booking = order.bookings?.[0];
      if (booking) {
        await this.bookingRepo.save({
          id: booking.id,
          ...fixData.booking,
          operatorId,
          isComplete: true,
        });
      }
    }

    await this.createAuditLog({
      orderId,
      action: 'fix',
      actionName: '补正材料',
      description: '会籍顾问补正预约材料',
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: 'pending_fix',
      toStatus: 'pending_fix',
      nodeName: '私教预约',
      isAbnormal: false,
    });

    return this.findOne(orderId);
  }

  async saveVerification(orderId: string, operatorId: string, data: any) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['supervisor']);
    this.checkStatus(order, ['pending_fix', 'reviewing']);
    this.checkStatusConflict(order, '保存核销');

    if (order.currentNode === 'booking') {
      throw new BadRequestException(
        `越级办理拦截：当前节点【${this.getNodeLabel(order.currentNode)}】（状态：${this.getStatusText(order.status)}）不可办理核销，` +
        `请先由会籍顾问完成预约材料补正并提交复核，推进到【课时核销】节点后再办理`,
      );
    }
    if (order.currentNode !== 'verification' && order.currentNode !== 'feedback') {
      throw new BadRequestException(
        `越级办理拦截：当前节点【${this.getNodeLabel(order.currentNode)}】不可办理核销，仅可在【课时核销】阶段办理`,
      );
    }

    const isOverdue = order.warningLevel === 'overdue';

    const existing = order.verifications?.[0];
    if (existing) {
      await this.verificationRepo.save({
        id: existing.id,
        verificationTime: data.verificationTime || new Date(),
        sessionsUsed: data.sessionsUsed || 0,
        coachName: data.coachName || '',
        signatureImage: data.signatureImage || '',
        status: isOverdue ? 'overdue' : 'normal',
        remark: data.remark || (isOverdue ? '课时核销逾期' : ''),
        operatorId,
      });
    } else {
      const verification = this.verificationRepo.create({
        orderId,
        verificationTime: data.verificationTime || new Date(),
        sessionsUsed: data.sessionsUsed || 0,
        coachName: data.coachName || '',
        signatureImage: data.signatureImage || '',
        status: isOverdue ? 'overdue' : 'normal',
        remark: data.remark || (isOverdue ? '课时核销逾期' : ''),
        operatorId,
      });
      await this.verificationRepo.save(verification);
    }

    let remainingSessions = order.remainingSessions;
    if (data.sessionsUsed && data.sessionsUsed > 0) {
      remainingSessions = Math.max(0, order.totalSessions - data.sessionsUsed);
      await this.orderRepo.save({
        id: orderId,
        remainingSessions,
        currentNode: 'feedback',
        responsiblePerson: operator.name,
      });
    } else {
      await this.orderRepo.save({
        id: orderId,
        currentNode: 'feedback',
        responsiblePerson: operator.name,
      });
    }

    const desc = isOverdue
      ? `课时核销已保存（逾期状态），核销${data.sessionsUsed || 0}节`
      : `课时核销已保存，核销${data.sessionsUsed || 0}节`;

    await this.createAuditLog({
      orderId,
      action: 'save_verification',
      actionName: '保存课时核销',
      description: desc,
      abnormalReason: isOverdue ? '课时核销逾期，已标记异常' : '',
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: order.status,
      toStatus: order.status,
      nodeName: '课时核销',
      isAbnormal: isOverdue,
    });

    if (isOverdue) {
      const abnormalReason = `课时核销逾期，责任人：${operator.name}`;
      await this.orderRepo.save({
        id: orderId,
        auditRemark: abnormalReason,
        nodeTimeoutReason: '课时核销超过3天时限',
      });

      await this.createAuditLog({
        orderId,
        action: 'abnormal',
        actionName: '核销逾期拦截',
        description: '课时核销超过规定时限，异常已拦截进审计备注',
        abnormalReason,
        operatorId,
        operatorName: operator.name,
        operatorRole: operator.role,
        fromStatus: order.status,
        toStatus: order.status,
        nodeName: '课时核销',
        isAbnormal: true,
      });
    }

    return this.findOne(orderId);
  }

  async saveFeedback(orderId: string, operatorId: string, data: any) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['supervisor', 'consultant']);
    this.checkStatus(order, ['pending_fix', 'reviewing']);
    this.checkStatusConflict(order, '保存反馈');

    if (order.currentNode === 'booking') {
      throw new BadRequestException(
        `越级办理拦截：当前节点【${this.getNodeLabel(order.currentNode)}】（状态：${this.getStatusText(order.status)}）不可提交反馈，` +
        `请先完成预约和课时核销，推进到【训练反馈】节点后再提交`,
      );
    }
    if (order.currentNode === 'verification') {
      throw new BadRequestException(
        `越级办理拦截：当前节点【${this.getNodeLabel(order.currentNode)}】不可提交反馈，请先完成课时核销后再提交反馈`,
      );
    }
    if (order.currentNode !== 'feedback') {
      throw new BadRequestException(
        `越级办理拦截：当前节点【${this.getNodeLabel(order.currentNode)}】不可提交反馈，仅可在【训练反馈】阶段提交`,
      );
    }

    const existing = order.feedbacks?.[0];
    if (existing) {
      await this.feedbackRepo.save({
        id: existing.id,
        trainingDate: data.trainingDate || new Date(),
        trainingDuration: data.trainingDuration || 0,
        trainingContent: data.trainingContent || '',
        satisfactionScore: data.satisfactionScore || 0,
        memberComment: data.memberComment || '',
        hasPhotoEvidence: data.hasPhotoEvidence || false,
        hasVideoEvidence: data.hasVideoEvidence || false,
        evidenceRemark: data.evidenceRemark || '',
        operatorId,
      });
    } else {
      const feedback = this.feedbackRepo.create({
        orderId,
        trainingDate: data.trainingDate || new Date(),
        trainingDuration: data.trainingDuration || 0,
        trainingContent: data.trainingContent || '',
        satisfactionScore: data.satisfactionScore || 0,
        memberComment: data.memberComment || '',
        hasPhotoEvidence: data.hasPhotoEvidence || false,
        hasVideoEvidence: data.hasVideoEvidence || false,
        evidenceRemark: data.evidenceRemark || '',
        operatorId,
      });
      await this.feedbackRepo.save(feedback);
    }

    await this.orderRepo.save({
      id: orderId,
      responsiblePerson: operator.name,
    });

    const hasEvidenceIssues = !data.hasPhotoEvidence || !data.hasVideoEvidence || !data.satisfactionScore || !data.trainingContent;
    const isOverdue = order.warningLevel === 'overdue';
    const isAbnormal = hasEvidenceIssues || isOverdue;

    const desc = hasEvidenceIssues
      ? `训练反馈已保存（存在证据缺失）`
      : `训练反馈已保存，满意度${data.satisfactionScore || 0}分`;

    await this.createAuditLog({
      orderId,
      action: 'save_feedback',
      actionName: '保存训练反馈',
      description: desc,
      abnormalReason: hasEvidenceIssues ? '训练反馈证据不完整' : (isOverdue ? '反馈阶段逾期提交' : ''),
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: order.status,
      toStatus: order.status,
      nodeName: '训练反馈',
      isAbnormal,
    });

    if (hasEvidenceIssues || isOverdue) {
      const issues: string[] = [];
      if (isOverdue) issues.push('反馈阶段逾期提交');
      if (!data.hasPhotoEvidence) issues.push('缺少照片证据');
      if (!data.hasVideoEvidence) issues.push('缺少视频证据');
      if (!data.satisfactionScore) issues.push('未填写满意度');
      if (!data.trainingContent) issues.push('未填写训练内容');
      const abnormalReason = `训练反馈异常：${issues.join('；')}，责任人：${operator.name}`;

      await this.orderRepo.save({
        id: orderId,
        auditRemark: abnormalReason,
        nodeTimeoutReason: isOverdue ? '训练反馈提交超期' : order.nodeTimeoutReason,
      });

      await this.createAuditLog({
        orderId,
        action: 'abnormal',
        actionName: '反馈异常拦截',
        description: '训练反馈存在异常，已拦截进审计备注',
        abnormalReason,
        operatorId,
        operatorName: operator.name,
        operatorRole: operator.role,
        fromStatus: order.status,
        toStatus: order.status,
        nodeName: '训练反馈',
        isAbnormal: true,
      });
    }

    return this.findOne(orderId);
  }

  async handleTimeout(orderId: string, operatorId: string, disposal: string) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['supervisor', 'manager']);
    this.checkStatusConflict(order, '超时处置');

    const isOverdue = order.warningLevel === 'overdue';
    const isWarning = order.warningLevel === 'warning';

    if (!isOverdue && !isWarning) {
      throw new BadRequestException('该课程单未逾期或临期，无需处置');
    }

    const timeoutReason = this.calculateNodeTimeoutReason(order as any, order.warningLevel as WarningLevel);

    await this.createAuditLog({
      orderId,
      action: 'timeout_disposal',
      actionName: isOverdue ? '逾期处置' : '临期处置',
      description: `${this.getRoleLabel(operator.role)}执行${isOverdue ? '逾期' : '临期'}处置：${disposal}`,
      abnormalReason: timeoutReason,
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: order.status,
      toStatus: order.status,
      nodeName: order.currentNode,
      isAbnormal: true,
    });

    const currentAuditRemark = order.auditRemark || '';
    const newRemark = currentAuditRemark
      ? `${currentAuditRemark}；已处置：${disposal}`
      : `已处置：${disposal}`;

    await this.orderRepo.save({
      id: orderId,
      auditRemark: newRemark,
      nodeTimeoutReason: timeoutReason,
      responsiblePerson: operator.name,
    });

    return this.findOne(orderId);
  }

  async resolveConflict(
    orderId: string,
    operatorId: string,
    action: 'reset_to_booking' | 'fix_records' | 'void_order',
    remark: string,
  ) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);
    const conflict = this.detectStatusConflict(order);

    if (!conflict.hasConflict) {
      throw new BadRequestException('该课程单无状态冲突，无需处置');
    }

    const resolveResult = this.canResolveConflict(
      operator.role,
      order,
      conflict,
    );
    if (!resolveResult.canResolve || !resolveResult.allowedActions.includes(action)) {
      throw new BadRequestException(
        `您没有权限执行【${this.getConflictActionLabel(action)}】处置，` +
        `当前角色仅可执行：${resolveResult.allowedActions.map(a => this.getConflictActionLabel(a)).join('、')}`,
      );
    }

    const conflictReasons = conflict.reasons.join('；');
    let newStatus = order.status;
    let newNode = order.currentNode;
    let newAuditRemark = order.auditRemark || '';
    let newResponsible = order.responsiblePerson;
    let actionName = '';
    let description = '';

    switch (action) {
      case 'reset_to_booking':
        newStatus = 'pending_fix';
        newNode = 'booking';
        newResponsible = order.consultant?.name || '';
        actionName = '重置节点';
        description = `门店经理执行状态冲突处置：重置到【私教预约】节点，${remark ? '备注：' + remark : ''}`;
        newAuditRemark = newAuditRemark
          ? `${newAuditRemark}；状态冲突已重置：${conflictReasons}`
          : `状态冲突已重置：${conflictReasons}`;
        break;

      case 'fix_records':
        newAuditRemark = newAuditRemark
          ? `${newAuditRemark}；状态冲突已补录：${conflictReasons}；${remark ? '补录说明：' + remark : ''}`
          : `状态冲突已补录：${conflictReasons}；${remark ? '补录说明：' + remark : ''}`;
        actionName = '补录记录';
        description = `${this.getRoleLabel(operator.role)}执行状态冲突处置：补录缺失记录，${remark ? '备注：' + remark : ''}`;
        break;

      case 'void_order':
        newStatus = 'pending_fix';
        newNode = 'booking';
        newResponsible = order.consultant?.name || '';
        newAuditRemark = newAuditRemark
          ? `${newAuditRemark}；订单已作废：${conflictReasons}；${remark ? '作废原因：' + remark : ''}`
          : `订单已作废：${conflictReasons}；${remark ? '作废原因：' + remark : ''}`;
        actionName = '作废订单';
        description = `门店经理执行状态冲突处置：作废订单，${remark ? '备注：' + remark : ''}`;
        break;
    }

    await this.orderRepo.save({
      id: orderId,
      status: newStatus,
      currentNode: newNode,
      responsiblePerson: newResponsible,
      auditRemark: newAuditRemark,
      statusConflict: false,
      statusConflictReason: '',
    });

    await this.createAuditLog({
      orderId,
      action: 'resolve_conflict',
      actionName,
      description,
      abnormalReason: conflictReasons,
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: order.status,
      toStatus: newStatus,
      nodeName: order.currentNode,
      isAbnormal: true,
    });

    return this.findOne(orderId);
  }

  private getConflictActionLabel(action: string): string {
    const map: Record<string, string> = {
      reset_to_booking: '重置节点',
      fix_records: '补录记录',
      void_order: '作废订单',
    };
    return map[action] || action;
  }

  private async createAuditLog(data: Partial<AuditLog>) {
    const log = this.auditRepo.create(data);
    return this.auditRepo.save(log);
  }

  async getAuditLogs(orderId: string) {
    return this.auditRepo.find({
      where: { orderId },
      order: { createdAt: 'ASC' },
    });
  }

  async getUsers() {
    return this.userRepo.find({
      order: { createdAt: 'ASC' },
    });
  }

  async getDashboardStats() {
    const [total, pending, reviewing, completed] = await Promise.all([
      this.orderRepo.count(),
      this.orderRepo.count({ where: { status: 'pending_fix' } }),
      this.orderRepo.count({ where: { status: 'reviewing' } }),
      this.orderRepo.count({ where: { status: 'completed' } }),
    ]);

    const orders = await this.orderRepo.find();
    let warningCount = 0;
    let overdueCount = 0;
    let normalCount = 0;

    for (const order of orders) {
      const { warningLevel } = this.calculateWarning(order);
      if (warningLevel === 'normal') normalCount++;
      if (warningLevel === 'warning') warningCount++;
      if (warningLevel === 'overdue') overdueCount++;
    }

    return {
      total,
      pending,
      reviewing,
      completed,
      normalCount,
      warningCount,
      overdueCount,
    };
  }
}

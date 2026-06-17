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

  private validateRole(operatorId: string, allowedRoles: UserRole[]) {
    const user = this.userRepo.findOneBy({ id: operatorId });
    if (!user) {
      throw new ForbiddenException('操作人不存在');
    }
  }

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

  async findOne(id: string) {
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

    return this.enrichOrderWithDetail(order);
  }

  private enrichOrder(order: CourseOrder) {
    const { warningLevel, daysLeft } = this.calculateWarning(order);
    return {
      ...order,
      warningLevel,
      daysLeft,
      statusText: this.getStatusText(order.status),
      warningText: this.getWarningText(warningLevel),
    };
  }

  private enrichOrderWithDetail(order: CourseOrder) {
    const enriched = this.enrichOrder(order);
    const reviewResult = this.validateOrderForReview(order);
    return {
      ...enriched,
      reviewResult,
      canReview: order.status === 'reviewing',
      canSubmit: order.status === 'pending_fix',
      canComplete: order.status === 'reviewing',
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

    const reviewResult = this.validateOrderForReview(order as any);

    await this.orderRepo.save({
      id: orderId,
      status: 'reviewing' as OrderStatus,
      currentNode: 'verification',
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
      fixRemark: reason,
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

    const reviewResult = this.validateOrderForReview(order as any);

    if (!reviewResult.passed) {
      throw new BadRequestException('存在异常，无法办结：' + reviewResult.abnormalReasons.join('；'));
    }

    await this.orderRepo.save({
      id: orderId,
      status: 'completed' as OrderStatus,
      managerId: operatorId,
      currentNode: 'completed',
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
      ...this.enrichOrderWithDetail(await this.findOne(orderId) as any),
      reviewResult,
    };
  }

  async fixOrder(orderId: string, operatorId: string, fixData: any) {
    const order = await this.findOne(orderId);
    const operator = await this.getOperator(operatorId);

    this.checkRole(operator, ['consultant']);
    this.checkStatus(order, ['pending_fix']);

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
    const desc = hasEvidenceIssues
      ? `训练反馈已保存（存在证据缺失）`
      : `训练反馈已保存，满意度${data.satisfactionScore || 0}分`;

    await this.createAuditLog({
      orderId,
      action: 'save_feedback',
      actionName: '保存训练反馈',
      description: desc,
      abnormalReason: hasEvidenceIssues ? '训练反馈证据不完整' : '',
      operatorId,
      operatorName: operator.name,
      operatorRole: operator.role,
      fromStatus: order.status,
      toStatus: order.status,
      nodeName: '训练反馈',
      isAbnormal: hasEvidenceIssues,
    });

    if (hasEvidenceIssues) {
      const issues: string[] = [];
      if (!data.hasPhotoEvidence) issues.push('缺少照片证据');
      if (!data.hasVideoEvidence) issues.push('缺少视频证据');
      if (!data.satisfactionScore) issues.push('未填写满意度');
      if (!data.trainingContent) issues.push('未填写训练内容');
      const abnormalReason = `训练反馈异常：${issues.join('；')}，责任人：${operator.name}`;

      await this.orderRepo.save({
        id: orderId,
        auditRemark: abnormalReason,
      });

      await this.createAuditLog({
        orderId,
        action: 'abnormal',
        actionName: '反馈证据拦截',
        description: '训练反馈证据不完整，异常已拦截进审计备注',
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

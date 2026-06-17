import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../entities/user.entity';
import { CourseOrder } from '../entities/course-order.entity';
import { CourseBooking } from '../entities/course-booking.entity';
import { CourseVerification } from '../entities/course-verification.entity';
import { TrainingFeedback } from '../entities/training-feedback.entity';
import { AuditLog } from '../entities/audit-log.entity';
import * as dayjs from 'dayjs';

@Injectable()
export class SeedService implements OnModuleInit {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(CourseOrder) private orderRepo: Repository<CourseOrder>,
    @InjectRepository(CourseBooking) private bookingRepo: Repository<CourseBooking>,
    @InjectRepository(CourseVerification) private verificationRepo: Repository<CourseVerification>,
    @InjectRepository(TrainingFeedback) private feedbackRepo: Repository<TrainingFeedback>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
  ) {}

  async onModuleInit() {
    const userCount = await this.userRepo.count();
    if (userCount > 0) {
      console.log('演示数据已存在，跳过初始化');
      return;
    }
    console.log('开始初始化演示数据...');
    await this.seedUsers();
    await this.seedOrders();
    console.log('演示数据初始化完成');
  }

  private async seedUsers() {
    const users = [
      { username: 'consultant01', name: '张会籍', role: 'consultant' as UserRole, store: '朝阳门店' },
      { username: 'supervisor01', name: '李主管', role: 'supervisor' as UserRole, store: '朝阳门店' },
      { username: 'manager01', name: '王经理', role: 'manager' as UserRole, store: '朝阳门店' },
    ];
    for (const u of users) {
      const user = this.userRepo.create(u);
      await this.userRepo.save(user);
    }
  }

  private async seedOrders() {
    const consultant = await this.userRepo.findOneBy({ username: 'consultant01' });
    const supervisor = await this.userRepo.findOneBy({ username: 'supervisor01' });
    const manager = await this.userRepo.findOneBy({ username: 'manager01' });

    const ordersData = [
      {
        orderNo: 'PT202512001', memberName: '陈明', memberPhone: '13800001001',
        courseName: '私教基础课程(24节)', totalSessions: 24, remainingSessions: 20,
        amount: 7200, status: 'completed' as const, consultant, supervisor, manager,
        currentNode: 'completed', type: 'normal',
        deadlineDays: 30,
      },
      {
        orderNo: 'PT202512002', memberName: '李婷', memberPhone: '13800001002',
        courseName: '减脂塑形课程(12节)', totalSessions: 12, remainingSessions: 8,
        amount: 3600, status: 'reviewing' as const, consultant, supervisor, manager: null,
        currentNode: 'verification', type: 'warning',
        deadlineDays: 1,
      },
      {
        orderNo: 'PT202512003', memberName: '王强', memberPhone: '13800001003',
        courseName: '增肌训练课程(36节)', totalSessions: 36, remainingSessions: 30,
        amount: 10800, status: 'pending_fix' as const, consultant, supervisor: null, manager: null,
        currentNode: 'booking', type: 'missing_materials',
        deadlineDays: 2,
      },
      {
        orderNo: 'PT202512004', memberName: '赵丽', memberPhone: '13800001004',
        courseName: '康复训练课程(20节)', totalSessions: 20, remainingSessions: 15,
        amount: 6000, status: 'pending_fix' as const, consultant, supervisor, manager: null,
        currentNode: 'verification', type: 'verification_overdue',
        deadlineDays: -2,
      },
      {
        orderNo: 'PT202512005', memberName: '孙浩', memberPhone: '13800001005',
        courseName: '拳击私教课程(16节)', totalSessions: 16, remainingSessions: 12,
        amount: 4800, status: 'pending_fix' as const, consultant, supervisor, manager: null,
        currentNode: 'booking', type: 'returned_overdue',
        deadlineDays: -1,
      },
      {
        orderNo: 'PT202512006', memberName: '周敏', memberPhone: '13800001006',
        courseName: '瑜伽私教课程(10节)', totalSessions: 10, remainingSessions: 5,
        amount: 3000, status: 'reviewing' as const, consultant, supervisor, manager: null,
        currentNode: 'feedback', type: 'feedback_overdue',
        deadlineDays: -3,
      },
      {
        orderNo: 'PT202512007', memberName: '吴昊', memberPhone: '13800001007',
        courseName: '功能训练课程(18节)', totalSessions: 18, remainingSessions: 14,
        amount: 5400, status: 'reviewing' as const, consultant, supervisor, manager: null,
        currentNode: 'verification', type: 'handled_timeout',
        deadlineDays: -1,
      },
      {
        orderNo: 'PT202512008', memberName: '郑浩', memberPhone: '13800001008',
        courseName: '拉伸康复课程(12节)', totalSessions: 12, remainingSessions: 8,
        amount: 3600, status: 'pending_fix' as const, consultant, supervisor, manager: null,
        currentNode: 'verification', type: 'conflict_pending_verification',
        deadlineDays: -2,
      },
      {
        orderNo: 'PT202512009', memberName: '钱芳', memberPhone: '13800001009',
        courseName: '产后恢复课程(20节)', totalSessions: 20, remainingSessions: 15,
        amount: 8000, status: 'reviewing' as const, consultant, supervisor, manager: null,
        currentNode: 'booking', type: 'conflict_reviewing_booking',
        deadlineDays: 1,
      },
      {
        orderNo: 'PT202512010', memberName: '冯磊', memberPhone: '13800001010',
        courseName: '青少年体能课程(24节)', totalSessions: 24, remainingSessions: 18,
        amount: 7200, status: 'reviewing' as const, consultant, supervisor, manager: null,
        currentNode: 'feedback', type: 'conflict_missing_verification',
        deadlineDays: -1,
      },
    ];

    for (const data of ordersData) {
      const order = this.orderRepo.create({
        orderNo: data.orderNo,
        memberName: data.memberName,
        memberPhone: data.memberPhone,
        courseName: data.courseName,
        totalSessions: data.totalSessions,
        remainingSessions: data.remainingSessions,
        amount: data.amount,
        status: data.status,
        consultantId: data.consultant?.id,
        supervisorId: data.supervisor?.id,
        managerId: data.manager?.id,
        currentNode: data.currentNode,
        deadline: dayjs().add(data.deadlineDays, 'day').toDate(),
        responsiblePerson: this.getResponsiblePerson(data.type, data.consultant, data.supervisor, data.manager),
        auditRemark: this.getAuditRemark(data.type),
        fixRemark: this.getFixRemark(data.type),
        nodeTimeoutReason: this.getNodeTimeoutReason(data.type),
        statusConflict: this.getStatusConflict(data.type).hasConflict,
        statusConflictReason: this.getStatusConflict(data.type).reason,
      });
      const savedOrder = await this.orderRepo.save(order);

      await this.createBooking(savedOrder, data.type, data.consultant);
      await this.createVerification(savedOrder, data.type, data.supervisor, data.consultant);
      await this.createFeedback(savedOrder, data.type, data.supervisor, data.consultant);
      await this.createAuditLogs(savedOrder, data.type, data.consultant, data.supervisor, data.manager);
    }
  }

  private getResponsiblePerson(type: string, consultant: User, supervisor: User, manager: User): string {
    const map: Record<string, string> = {
      normal: manager?.name || '',
      warning: supervisor?.name || '',
      missing_materials: consultant?.name || '',
      verification_overdue: supervisor?.name || '',
      returned_overdue: consultant?.name || '',
      feedback_overdue: supervisor?.name || '',
      handled_timeout: supervisor?.name || '',
      conflict_pending_verification: supervisor?.name || '',
      conflict_reviewing_booking: consultant?.name || '',
      conflict_missing_verification: supervisor?.name || '',
    };
    return map[type] || '';
  }

  private getAuditRemark(type: string): string {
    const map: Record<string, string> = {
      normal: '',
      warning: '',
      missing_materials: '预约材料缺失：缺少健康声明书、身份证复印件',
      verification_overdue: '课时核销逾期2天，责任人：李主管',
      returned_overdue: '退回后再次逾期：预约材料补正超时，责任人：张会籍',
      feedback_overdue: '训练反馈逾期3天，缺少照片视频证据，责任人：李主管',
      handled_timeout: '已处置：已电话通知责任人，安排明日加班办理核销',
      conflict_pending_verification: '状态冲突：待补正但节点在核销阶段，需先处置',
      conflict_reviewing_booking: '状态冲突：复核中但节点仍在预约阶段，节点未推进',
      conflict_missing_verification: '状态冲突：已到反馈阶段但缺少核销记录，记录不完整',
    };
    return map[type] || '';
  }

  private getFixRemark(type: string): string {
    const map: Record<string, string> = {
      returned_overdue: '主管退回：预约时间冲突，教练安排不合理；退回后再次逾期未补正',
      missing_materials: '待补正健康声明书和身份证复印件',
      conflict_pending_verification: '状态异常：待补正阶段，但节点已推进到核销，需门店经理处置',
      conflict_reviewing_booking: '状态异常：已提交复核，但节点未正常推进到核销阶段',
    };
    return map[type] || '';
  }

  private getNodeTimeoutReason(type: string): string {
    const map: Record<string, string> = {
      warning: '核销阶段即将到期，请私教主管尽快办理核销',
      verification_overdue: '课时核销逾期，私教主管未在预约后3天内核销',
      returned_overdue: '退回补正后再次逾期，会籍顾问未按时补正材料',
      feedback_overdue: '训练反馈逾期，私教主管未在核销后及时提交反馈',
      handled_timeout: '核销阶段逾期，已处置跟进',
      conflict_pending_verification: '状态冲突导致逾期，核销阶段节点异常，需先处置状态冲突',
      conflict_missing_verification: '反馈阶段逾期且缺少核销记录，存在记录缺失',
    };
    return map[type] || '';
  }

  private getStatusConflict(type: string): { hasConflict: boolean; reason: string } {
    const map: Record<string, { hasConflict: boolean; reason: string }> = {
      normal: { hasConflict: false, reason: '' },
      warning: { hasConflict: false, reason: '' },
      missing_materials: { hasConflict: false, reason: '' },
      verification_overdue: { hasConflict: false, reason: '' },
      returned_overdue: { hasConflict: false, reason: '' },
      feedback_overdue: { hasConflict: false, reason: '' },
      handled_timeout: { hasConflict: false, reason: '' },
      conflict_pending_verification: { hasConflict: true, reason: '状态冲突：状态为【待补正】但节点为【课时核销】，状态与节点不一致，需先处置冲突才能继续办理' },
      conflict_reviewing_booking: { hasConflict: true, reason: '状态冲突：状态为【复核中】但节点为【私教预约】，节点未正常推进，存在流程异常' },
      conflict_missing_verification: { hasConflict: true, reason: '记录冲突：已进入【训练反馈】节点但缺少【课时核销】记录，三段记录不完整' },
    };
    return map[type] || { hasConflict: false, reason: '' };
  }

  private async createBooking(order: CourseOrder, type: string, consultant: User) {
    const isComplete = type !== 'missing_materials' && type !== 'returned_overdue';
    const booking = this.bookingRepo.create({
      orderId: order.id,
      bookingTime: dayjs().subtract(5, 'day').toDate(),
      coachName: '刘教练',
      venue: '一号私教室',
      hasContract: isComplete,
      hasIdCard: isComplete,
      hasHealthDeclaration: isComplete,
      materialRemark: isComplete ? '材料齐全' : '缺少健康声明书和身份证复印件',
      operatorId: consultant?.id,
      isComplete,
    });
    await this.bookingRepo.save(booking);
  }

  private async createVerification(order: CourseOrder, type: string, supervisor: User, consultant: User) {
    const noVerificationTypes = ['missing_materials', 'returned_overdue', 'warning', 'conflict_missing_verification'];
    if (noVerificationTypes.includes(type)) return;

    const isOverdue = type === 'verification_overdue' || type === 'feedback_overdue' || type === 'handled_timeout';
    const verification = this.verificationRepo.create({
      orderId: order.id,
      verificationTime: dayjs().subtract(isOverdue ? 5 : 2, 'day').toDate(),
      sessionsUsed: 4,
      coachName: '刘教练',
      signatureImage: isOverdue && type === 'verification_overdue' ? '' : 'signature_001.png',
      status: isOverdue ? 'overdue' : 'normal',
      remark: isOverdue ? '课时核销逾期提交' : '核销正常',
      operatorId: supervisor?.id,
    });
    await this.verificationRepo.save(verification);
  }

  private async createFeedback(order: CourseOrder, type: string, supervisor: User, consultant: User) {
    const noFeedbackTypes = ['missing_materials', 'returned_overdue', 'warning', 'verification_overdue', 'handled_timeout', 'conflict_pending_verification', 'conflict_reviewing_booking', 'conflict_missing_verification'];
    if (noFeedbackTypes.includes(type)) return;

    const hasIssue = type === 'feedback_overdue' || type === 'status_conflict';
    const feedback = this.feedbackRepo.create({
      orderId: order.id,
      trainingDate: dayjs().subtract(3, 'day').toDate(),
      trainingDuration: 60,
      trainingContent: hasIssue ? '' : '核心力量训练 + 有氧燃脂',
      satisfactionScore: hasIssue ? 0 : 5,
      memberComment: hasIssue ? '' : '训练效果很好，教练很专业',
      hasPhotoEvidence: !hasIssue,
      hasVideoEvidence: !hasIssue,
      evidenceRemark: hasIssue ? '缺少训练照片和视频证据' : '证据材料齐全',
      operatorId: supervisor?.id,
    });
    await this.feedbackRepo.save(feedback);
  }

  private async createAuditLogs(
    order: CourseOrder, type: string,
    consultant: User, supervisor: User, manager: User,
  ) {
    const logs: any[] = [
      {
        orderId: order.id, action: 'create', actionName: '创建课程单',
        description: `会籍顾问创建私教课程单 ${order.orderNo}`,
        operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
        fromStatus: '', toStatus: 'pending_fix', nodeName: '创建', isAbnormal: false,
      },
      {
        orderId: order.id, action: 'submit', actionName: '提交预约',
        description: '提交私教预约材料',
        operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
        fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: false,
      },
    ];

    if (type === 'normal') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '私教主管保存课时核销记录',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_feedback', actionName: '保存训练反馈',
          description: '保存训练反馈，证据材料齐全',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '训练反馈', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'complete', actionName: '确认办结',
          description: '门店经理确认办结，流程结束',
          operatorId: manager?.id, operatorName: manager?.name, operatorRole: 'manager',
          fromStatus: 'reviewing', toStatus: 'completed', nodeName: '办结', isAbnormal: false,
        },
      );
    }

    if (type === 'warning') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核（临期，剩余1天）',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
      );
    }

    if (type === 'missing_materials') {
      logs.push(
        {
          orderId: order.id, action: 'abnormal', actionName: '材料缺失异常',
          description: '复核时发现预约材料不完整',
          abnormalReason: '缺少健康声明书、身份证复印件，合同未签字',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: true,
        },
      );
    }

    if (type === 'verification_overdue') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '核销逾期拦截',
          description: '课时核销超过规定时限，异常已拦截进审计备注',
          abnormalReason: '课时核销逾期2天，责任人：李主管',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'pending_fix', nodeName: '课时核销', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '课时核销已保存（逾期状态），核销4节',
          abnormalReason: '课时核销逾期，已标记异常',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '课时核销', isAbnormal: true,
        },
      );
    }

    if (type === 'returned_overdue') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'return', actionName: '退回补正',
          description: '私教主管审核不通过，退回会籍顾问补正',
          abnormalReason: '预约时间冲突、教练安排不合理',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'pending_fix', nodeName: '退回补正', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'fix', actionName: '补正材料',
          description: '会籍顾问补正材料中（退回后逾期未完成）',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '再次逾期异常',
          description: '退回补正后再次逾期，会籍顾问未按时补正',
          abnormalReason: '退回后再次逾期：预约材料补正超时，责任人：张会籍',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: true,
        },
      );
    }

    if (type === 'feedback_overdue') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '私教主管保存课时核销记录',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_feedback', actionName: '保存训练反馈',
          description: '训练反馈已保存（存在证据缺失，逾期提交）',
          abnormalReason: '训练反馈证据不完整；反馈阶段逾期提交',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '训练反馈', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '反馈逾期拦截',
          description: '训练反馈逾期且证据不完整，异常已拦截进审计备注',
          abnormalReason: '训练反馈异常：反馈阶段逾期提交；缺少照片证据；缺少视频证据，责任人：李主管',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '训练反馈', isAbnormal: true,
        },
      );
    }

    if (type === 'handled_timeout') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '核销逾期拦截',
          description: '课时核销超过规定时限',
          abnormalReason: '课时核销逾期1天，责任人：李主管',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'timeout_disposal', actionName: '逾期处置',
          description: '私教主管执行逾期处置：已电话通知责任人，安排明日加班办理核销',
          abnormalReason: '核销阶段逾期，私教主管未在预约后3天内核销',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: true,
        },
      );
    }

    if (type === 'conflict_pending_verification') {
      logs.push(
        {
          orderId: order.id, action: 'create', actionName: '创建课程单',
          description: '创建私教课程单',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: '', toStatus: 'pending_fix', nodeName: '创建', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'submit', actionName: '提交预约',
          description: '提交私教预约材料',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核，节点推进到核销阶段',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '材料缺失异常',
          description: '复核时发现预约材料不完整，状态退回待补正但节点未回退',
          abnormalReason: '缺少健康声明书、身份证复印件；状态异常：待补正但节点在核销',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'pending_fix', nodeName: '课时核销', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '私教主管在异常状态下保存了核销记录',
          abnormalReason: '状态为待补正但节点异常停留在核销阶段',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '课时核销', isAbnormal: true,
        },
      );
    }

    if (type === 'conflict_reviewing_booking') {
      logs.push(
        {
          orderId: order.id, action: 'create', actionName: '创建课程单',
          description: '创建私教课程单',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: '', toStatus: 'pending_fix', nodeName: '创建', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'submit', actionName: '提交预约',
          description: '提交私教预约材料（材料完整）',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核，状态更新为复核中但节点未正常推进',
          abnormalReason: '系统异常：状态已更新为复核中，但节点未推进到核销阶段',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '私教预约', isAbnormal: true,
        },
      );
    }

    if (type === 'conflict_missing_verification') {
      logs.push(
        {
          orderId: order.id, action: 'create', actionName: '创建课程单',
          description: '创建私教课程单',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: '', toStatus: 'pending_fix', nodeName: '创建', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'submit', actionName: '提交预约',
          description: '提交私教预约材料',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '提交复核', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '记录丢失异常',
          description: '系统异常：核销记录丢失，已到反馈阶段但缺少核销记录',
          abnormalReason: '记录冲突：已进入训练反馈节点但缺少课时核销记录，三段记录不完整',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '训练反馈', isAbnormal: true,
        },
      );
    }

    for (const log of logs) {
      const auditLog = this.auditRepo.create(log);
      await this.auditRepo.save(auditLog);
    }
  }
}

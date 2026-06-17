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
        type: 'normal',
      },
      {
        orderNo: 'PT202512002', memberName: '李婷', memberPhone: '13800001002',
        courseName: '减脂塑形课程(12节)', totalSessions: 12, remainingSessions: 8,
        amount: 3600, status: 'reviewing' as const, consultant, supervisor, manager: null,
        type: 'reviewing',
      },
      {
        orderNo: 'PT202512003', memberName: '王强', memberPhone: '13800001003',
        courseName: '增肌训练课程(36节)', totalSessions: 36, remainingSessions: 30,
        amount: 10800, status: 'pending_fix' as const, consultant, supervisor: null, manager: null,
        type: 'missing_materials',
      },
      {
        orderNo: 'PT202512004', memberName: '赵丽', memberPhone: '13800001004',
        courseName: '康复训练课程(20节)', totalSessions: 20, remainingSessions: 15,
        amount: 6000, status: 'pending_fix' as const, consultant, supervisor, manager: null,
        type: 'overdue',
      },
      {
        orderNo: 'PT202512005', memberName: '孙浩', memberPhone: '13800001005',
        courseName: '拳击私教课程(16节)', totalSessions: 16, remainingSessions: 12,
        amount: 4800, status: 'pending_fix' as const, consultant, supervisor, manager: null,
        type: 'returned_fix',
      },
      {
        orderNo: 'PT202512006', memberName: '周敏', memberPhone: '13800001006',
        courseName: '瑜伽私教课程(10节)', totalSessions: 10, remainingSessions: 5,
        amount: 3000, status: 'reviewing' as const, consultant, supervisor, manager: null,
        type: 'status_conflict',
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
        currentNode: this.getCurrentNode(data.type),
        deadline: this.getDeadline(data.type),
        responsiblePerson: this.getResponsiblePerson(data.type),
        auditRemark: this.getAuditRemark(data.type),
        fixRemark: this.getFixRemark(data.type),
      });
      const savedOrder = await this.orderRepo.save(order);

      await this.createBooking(savedOrder, data.type, data.consultant);
      await this.createVerification(savedOrder, data.type, data.supervisor, data.consultant);
      await this.createFeedback(savedOrder, data.type, data.supervisor, data.consultant);
      await this.createAuditLogs(savedOrder, data.type, data.consultant, data.supervisor, data.manager);
    }
  }

  private getCurrentNode(type: string): string {
    const map: Record<string, string> = {
      normal: 'completed', reviewing: 'verification', missing_materials: 'booking',
      overdue: 'verification', returned_fix: 'booking', status_conflict: 'feedback',
    };
    return map[type] || 'booking';
  }

  private getDeadline(type: string): Date {
    const now = dayjs();
    const map: Record<string, number> = {
      normal: 30, reviewing: 2, missing_materials: 1, overdue: -2, returned_fix: 1, status_conflict: -1,
    };
    return now.add(map[type] || 7, 'day').toDate();
  }

  private getResponsiblePerson(type: string): string {
    const map: Record<string, string> = {
      normal: '', reviewing: '李主管', missing_materials: '张会籍',
      overdue: '李主管', returned_fix: '张会籍', status_conflict: '李主管',
    };
    return map[type] || '';
  }

  private getAuditRemark(type: string): string {
    const map: Record<string, string> = {
      normal: '', reviewing: '',
      missing_materials: '预约材料缺失：缺少健康声明书、身份证复印件',
      overdue: '课时核销逾期2天，超时未核销',
      returned_fix: '私教主管退回：预约时间冲突、教练安排不合理',
      status_conflict: '训练反馈证据缺失：缺少照片和视频证据，与已核销状态冲突',
    };
    return map[type] || '';
  }

  private getFixRemark(type: string): string {
    const map: Record<string, string> = {
      returned_fix: '已补正预约材料，重新提交中',
      missing_materials: '待补正健康声明书和身份证复印件',
    };
    return map[type] || '';
  }

  private async createBooking(order: CourseOrder, type: string, consultant: User) {
    const booking = this.bookingRepo.create({
      orderId: order.id,
      bookingTime: dayjs().subtract(5, 'day').toDate(),
      coachName: '刘教练',
      venue: '一号私教室',
      hasContract: type !== 'missing_materials',
      hasIdCard: type !== 'missing_materials',
      hasHealthDeclaration: type !== 'missing_materials',
      materialRemark: type === 'missing_materials' ? '缺少健康声明书和身份证复印件' : '材料齐全',
      operatorId: consultant?.id,
      isComplete: type !== 'missing_materials' && type !== 'returned_fix',
    });
    await this.bookingRepo.save(booking);
  }

  private async createVerification(order: CourseOrder, type: string, supervisor: User, consultant: User) {
    if (type === 'missing_materials' || type === 'returned_fix') return;

    const isOverdue = type === 'overdue';
    const verification = this.verificationRepo.create({
      orderId: order.id,
      verificationTime: dayjs().subtract(isOverdue ? 5 : 2, 'day').toDate(),
      sessionsUsed: 4,
      coachName: '刘教练',
      signatureImage: isOverdue ? '' : 'signature_001.png',
      status: isOverdue ? 'overdue' : 'normal',
      remark: isOverdue ? '课时核销逾期3天，未按时提交核销记录' : '核销正常',
      operatorId: supervisor?.id,
    });
    await this.verificationRepo.save(verification);
  }

  private async createFeedback(order: CourseOrder, type: string, supervisor: User, consultant: User) {
    if (type === 'missing_materials' || type === 'returned_fix') return;

    const isConflict = type === 'status_conflict';
    const feedback = this.feedbackRepo.create({
      orderId: order.id,
      trainingDate: dayjs().subtract(3, 'day').toDate(),
      trainingDuration: 60,
      trainingContent: isConflict ? '' : '核心力量训练 + 有氧燃脂',
      satisfactionScore: isConflict ? 0 : 5,
      memberComment: isConflict ? '' : '训练效果很好，教练很专业',
      hasPhotoEvidence: !isConflict,
      hasVideoEvidence: !isConflict,
      evidenceRemark: isConflict ? '缺少训练照片和视频证据' : '证据材料齐全',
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

    if (type === 'missing_materials') {
      logs.push({
        orderId: order.id, action: 'abnormal', actionName: '材料缺失异常',
        description: '复核时发现预约材料不完整',
        abnormalReason: '缺少健康声明书、身份证复印件，合同未签字',
        operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
        fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: true,
      });
    }

    if (type === 'overdue') {
      logs.push(
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '私教主管提交课时核销（已逾期）',
          abnormalReason: '课时核销超过3天时限',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '课时核销', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '核销逾期异常',
          description: '课时核销超过规定时限',
          abnormalReason: '课时核销逾期2天，未在预约后3天内核销',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '课时核销', isAbnormal: true,
        },
      );
    }

    if (type === 'returned_fix') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'return', actionName: '退回补正',
          description: '私教主管审核不通过，退回会籍顾问补正',
          abnormalReason: '预约时间冲突、教练安排不合理',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'fix', actionName: '补正材料',
          description: '会籍顾问补正材料中...',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'pending_fix', nodeName: '私教预约', isAbnormal: false,
        },
      );
    }

    if (type === 'reviewing') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '私教主管保存课时核销记录',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
      );
    }

    if (type === 'status_conflict') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_verification', actionName: '保存课时核销',
          description: '私教主管保存课时核销记录',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
        },
        {
          orderId: order.id, action: 'save_feedback', actionName: '保存训练反馈',
          description: '保存训练反馈（证据缺失）',
          abnormalReason: '缺少训练照片和视频证据',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '训练反馈', isAbnormal: true,
        },
        {
          orderId: order.id, action: 'abnormal', actionName: '状态冲突异常',
          description: '训练反馈与核销记录状态不一致',
          abnormalReason: '训练反馈缺少照片视频证据，与已核销状态冲突',
          operatorId: supervisor?.id, operatorName: supervisor?.name, operatorRole: 'supervisor',
          fromStatus: 'reviewing', toStatus: 'reviewing', nodeName: '训练反馈', isAbnormal: true,
        },
      );
    }

    if (type === 'normal') {
      logs.push(
        {
          orderId: order.id, action: 'review', actionName: '提交复核',
          description: '提交私教主管复核',
          operatorId: consultant?.id, operatorName: consultant?.name, operatorRole: 'consultant',
          fromStatus: 'pending_fix', toStatus: 'reviewing', nodeName: '课时核销', isAbnormal: false,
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
          orderId: order.id, action: 'complete', actionName: '门店经理确认办结',
          description: '门店经理确认办结，流程结束',
          operatorId: manager?.id, operatorName: manager?.name, operatorRole: 'manager',
          fromStatus: 'reviewing', toStatus: 'completed', nodeName: '办结', isAbnormal: false,
        },
      );
    }

    for (const log of logs) {
      const auditLog = this.auditRepo.create(log);
      await this.auditRepo.save(auditLog);
    }
  }
}

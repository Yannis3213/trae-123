import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThan, LessThan } from 'typeorm';
import {
  RentReturnApplication,
  ApplicationStatus,
  Priority,
  ExceptionType,
} from '../entities/rent-return-application.entity';
import { User, UserRole } from '../entities/user.entity';
import { LogsService } from '../logs/logs.service';

export interface CreateApplicationDto {
  tenantName: string;
  tenantPhone: string;
  roomNo: string;
  scheduledReturnDate: string;
  priority: Priority;
  deadline: string;
  depositAmount: number;
}

export interface UpdateApplicationDto {
  tenantName?: string;
  tenantPhone?: string;
  roomNo?: string;
  scheduledReturnDate?: string;
  actualReturnDate?: string;
  priority?: Priority;
  deadline?: string;
  depositAmount?: number;
  deductionAmount?: number;
  actualRefundAmount?: number;
  deductionItems?: string;
  roomInspectionNotes?: string;
  evidenceFiles?: string;
  correctionNotes?: string;
  exceptionReason?: string;
  exceptionType?: ExceptionType;
}

export interface QueryFilter {
  status?: ApplicationStatus;
  handlerId?: number;
  creatorId?: number;
  reviewerId?: number;
  priority?: Priority;
  deadlineFrom?: string;
  deadlineTo?: string;
  exceptionType?: ExceptionType;
  keyword?: string;
}

const VALID_STATUSES: ApplicationStatus[] = ['pending_dispatch', 'processing', 'closed'];
const VALID_EXCEPTIONS: ExceptionType[] = ['normal', 'missing_evidence', 'overdue', 'returned_for_correction', 'status_conflict'];
const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];

@Injectable()
export class ApplicationsService {
  constructor(
    @InjectRepository(RentReturnApplication)
    private appRepository: Repository<RentReturnApplication>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private logsService: LogsService,
  ) {}

  private generateAppNo(): string {
    const now = new Date();
    const ymd = now.getFullYear().toString() +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0');
    const rand = Math.floor(Math.random() * 9000 + 1000).toString();
    return `TZ${ymd}${rand}`;
  }

  async create(dto: CreateApplicationDto, userId: number): Promise<RentReturnApplication> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || user.role !== 'rental_staff') {
      throw new ForbiddenException('只有租务专员可以创建退租申请');
    }
    if (!VALID_PRIORITIES.includes(dto.priority)) {
      throw new BadRequestException('优先级无效');
    }
    const app = this.appRepository.create({
      ...dto,
      applicationNo: this.generateAppNo(),
      status: 'pending_dispatch' as ApplicationStatus,
      exceptionType: 'normal' as ExceptionType,
      creatorId: userId,
    });
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: '创建退租申请',
      description: `创建申请单 ${saved.applicationNo}，租客 ${saved.tenantName}，房间 ${saved.roomNo}`,
      newValue: saved,
      operatorId: userId,
      applicationId: saved.id,
    });
    return this.findOne(saved.id);
  }

  async findAll(filter: QueryFilter, user: User): Promise<RentReturnApplication[]> {
    const qb = this.appRepository.createQueryBuilder('app')
      .leftJoinAndSelect('app.creator', 'creator')
      .leftJoinAndSelect('app.handler', 'handler')
      .leftJoinAndSelect('app.reviewer', 'reviewer')
      .orderBy('app.priority', 'DESC')
      .addOrderBy('app.deadline', 'ASC')
      .addOrderBy('app.createdAt', 'DESC');

    if (filter.status) {
      if (!VALID_STATUSES.includes(filter.status)) {
        throw new BadRequestException('状态值无效');
      }
      qb.andWhere('app.status = :status', { status: filter.status });
    }
    if (filter.handlerId) qb.andWhere('app.handlerId = :handlerId', { handlerId: filter.handlerId });
    if (filter.creatorId) qb.andWhere('app.creatorId = :creatorId', { creatorId: filter.creatorId });
    if (filter.reviewerId) qb.andWhere('app.reviewerId = :reviewerId', { reviewerId: filter.reviewerId });
    if (filter.priority) {
      if (!VALID_PRIORITIES.includes(filter.priority)) throw new BadRequestException('优先级无效');
      qb.andWhere('app.priority = :priority', { priority: filter.priority });
    }
    if (filter.exceptionType) {
      if (!VALID_EXCEPTIONS.includes(filter.exceptionType)) throw new BadRequestException('异常类型无效');
      qb.andWhere('app.exceptionType = :exceptionType', { exceptionType: filter.exceptionType });
    }
    if (filter.deadlineFrom) qb.andWhere('app.deadline >= :deadlineFrom', { deadlineFrom: filter.deadlineFrom });
    if (filter.deadlineTo) qb.andWhere('app.deadline <= :deadlineTo', { deadlineTo: filter.deadlineTo });
    if (filter.keyword) {
      const kw = `%${filter.keyword}%`;
      qb.andWhere('(app.tenantName LIKE :kw OR app.tenantPhone LIKE :kw OR app.roomNo LIKE :kw OR app.applicationNo LIKE :kw)', { kw });
    }
    return qb.getMany();
  }

  async findOne(id: number): Promise<RentReturnApplication> {
    const app = await this.appRepository.findOne({
      where: { id },
      relations: ['creator', 'handler', 'reviewer'],
    });
    if (!app) throw new NotFoundException('退租申请不存在');
    return app;
  }

  async update(id: number, dto: UpdateApplicationDto, user: User): Promise<RentReturnApplication> {
    const app = await this.findOne(id);
    const oldValue = { ...app };

    if (user.role === 'rental_staff') {
      if (app.status === 'closed') throw new ForbiddenException('已关闭的申请不可修改');
      const allowed = ['tenantName', 'tenantPhone', 'roomNo', 'scheduledReturnDate', 'deadline', 'priority',
        'depositAmount', 'evidenceFiles', 'correctionNotes', 'exceptionReason'];
      for (const k of Object.keys(dto)) {
        if (!allowed.includes(k)) {
          throw new ForbiddenException(`租务专员不能修改字段: ${k}`);
        }
      }
    } else if (user.role === 'maintenance_staff') {
      if (app.status === 'closed') throw new ForbiddenException('已关闭的申请不可修改');
      if (app.handlerId && app.handlerId !== user.id) {
        throw new ForbiddenException('只能处理自己负责的申请');
      }
      const allowed = ['actualReturnDate', 'deductionAmount', 'deductionItems', 'roomInspectionNotes',
        'evidenceFiles', 'exceptionType', 'exceptionReason', 'correctionNotes'];
      for (const k of Object.keys(dto)) {
        if (!allowed.includes(k)) {
          throw new ForbiddenException(`维修协调员不能修改字段: ${k}`);
        }
      }
    } else if (user.role === 'store_manager') {
      const allowed = ['actualRefundAmount', 'exceptionType', 'exceptionReason'];
      for (const k of Object.keys(dto)) {
        if (!allowed.includes(k)) {
          throw new ForbiddenException(`门店经理不能修改字段: ${k}`);
        }
      }
    }

    if (dto.status !== undefined) {
      if (!VALID_STATUSES.includes(dto.status as any)) throw new BadRequestException('状态值无效');
    }
    if (dto.priority !== undefined && !VALID_PRIORITIES.includes(dto.priority)) {
      throw new BadRequestException('优先级无效');
    }
    if (dto.exceptionType !== undefined && !VALID_EXCEPTIONS.includes(dto.exceptionType)) {
      throw new BadRequestException('异常类型无效');
    }

    Object.assign(app, dto);
    const updated = await this.appRepository.save(app);

    const changes: string[] = [];
    for (const k of Object.keys(dto)) {
      if ((oldValue as any)[k] !== (dto as any)[k]) {
        changes.push(`${k}: ${JSON.stringify((oldValue as any)[k])} -> ${JSON.stringify((dto as any)[k])}`);
      }
    }
    if (changes.length > 0) {
      await this.logsService.create({
        action: '修改退租申请',
        description: changes.join('; '),
        oldValue,
        newValue: updated,
        operatorId: user.id,
        applicationId: id,
      });
    }
    return this.findOne(id);
  }

  async dispatch(id: number, handlerId: number, user: User): Promise<RentReturnApplication> {
    if (user.role !== 'rental_staff' && user.role !== 'store_manager') {
      throw new ForbiddenException('只有租务专员或门店经理可以派发任务');
    }
    const app = await this.findOne(id);
    if (app.status !== 'pending_dispatch') {
      throw new BadRequestException('当前状态不可派发，需为"待派发"状态');
    }
    const handler = await this.userRepository.findOne({ where: { id: handlerId, role: 'maintenance_staff' } });
    if (!handler) throw new NotFoundException('维修协调员不存在');

    const oldValue = { ...app };
    app.handlerId = handlerId;
    app.status = 'processing';
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: '派发任务',
      description: `派发给维修协调员 ${handler.realName}，状态变更为"处理中"`,
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
    });
    return this.findOne(id);
  }

  async returnForCorrection(id: number, reason: string, user: User): Promise<RentReturnApplication> {
    if (user.role !== 'store_manager' && user.role !== 'maintenance_staff') {
      throw new ForbiddenException('只有门店经理或维修协调员可以退回补正');
    }
    if (!reason || reason.trim().length === 0) {
      throw new BadRequestException('必须填写退回补正原因');
    }
    const app = await this.findOne(id);
    if (app.status === 'closed') throw new BadRequestException('已关闭的申请不可退回');
    const oldValue = { ...app };
    app.exceptionType = 'returned_for_correction';
    app.exceptionReason = reason;
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: '退回补正',
      description: `退回原因: ${reason}`,
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
    });
    return this.findOne(id);
  }

  async markOverdue(id: number, reason: string, user: User): Promise<RentReturnApplication> {
    const app = await this.findOne(id);
    if (app.status === 'closed') throw new BadRequestException('已关闭的申请不可标记逾期');
    const today = new Date().toISOString().split('T')[0];
    if (app.deadline >= today) {
      throw new BadRequestException('截止日期未到，不能标记逾期');
    }
    const oldValue = { ...app };
    app.exceptionType = 'overdue';
    if (reason) app.exceptionReason = reason;
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: '标记逾期',
      description: reason || '超过截止日期未处理完成',
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
    });
    return this.findOne(id);
  }

  async close(id: number, user: User): Promise<RentReturnApplication> {
    if (user.role !== 'store_manager') {
      throw new ForbiddenException('只有门店经理可以关闭申请');
    }
    const app = await this.findOne(id);
    if (app.exceptionType === 'overdue') {
      throw new BadRequestException('逾期单据不能直接关闭，需先处理异常并更新异常类型');
    }
    if (app.exceptionType === 'returned_for_correction') {
      throw new BadRequestException('申请处于退回补正状态，请租务专员补正后再复核关闭');
    }
    if (app.exceptionType === 'missing_evidence') {
      throw new BadRequestException('缺少证据，请先补充证据后再关闭');
    }
    if (app.exceptionType === 'status_conflict') {
      throw new BadRequestException('存在状态冲突，请先解决冲突后再关闭');
    }
    if (!app.actualReturnDate) {
      throw new BadRequestException('请先填写实际退租日期');
    }
    if (!app.deductionItems && app.deductionAmount > 0) {
      throw new BadRequestException('有扣款金额时请填写扣款明细');
    }
    const oldValue = { ...app };
    app.status = 'closed';
    app.reviewerId = user.id;
    if (app.actualRefundAmount === 0 && app.depositAmount >= 0) {
      app.actualRefundAmount = app.depositAmount - app.deductionAmount;
    }
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: '复核关闭',
      description: '门店经理复核通过，关闭申请',
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
    });
    return this.findOne(id);
  }

  async batchClose(ids: number[], user: User): Promise<{ success: number[]; failed: { id: number; reason: string }[] }> {
    if (user.role !== 'store_manager') {
      throw new ForbiddenException('只有门店经理可以批量关闭');
    }
    const success: number[] = [];
    const failed: { id: number; reason: string }[] = [];
    for (const id of ids) {
      try {
        await this.close(id, user);
        success.push(id);
      } catch (e: any) {
        failed.push({ id, reason: e.message });
      }
    }
    return { success, failed };
  }

  async getStats(user: User) {
    const all = await this.appRepository.find();
    const today = new Date().toISOString().split('T')[0];

    const byStatus = {
      pending_dispatch: all.filter(a => a.status === 'pending_dispatch').length,
      processing: all.filter(a => a.status === 'processing').length,
      closed: all.filter(a => a.status === 'closed').length,
    };
    const byException = {
      normal: all.filter(a => a.exceptionType === 'normal').length,
      missing_evidence: all.filter(a => a.exceptionType === 'missing_evidence').length,
      overdue: all.filter(a => a.exceptionType === 'overdue').length,
      returned_for_correction: all.filter(a => a.exceptionType === 'returned_for_correction').length,
      status_conflict: all.filter(a => a.exceptionType === 'status_conflict').length,
    };
    const overdueCount = all.filter(a => a.deadline < today && a.status !== 'closed').length;
    const myTasks = user.role === 'maintenance_staff'
      ? all.filter(a => a.handlerId === user.id && a.status !== 'closed').length
      : user.role === 'rental_staff'
      ? all.filter(a => a.creatorId === user.id && a.status !== 'closed').length
      : all.filter(a => a.status !== 'closed').length;

    const totalDeposit = all.reduce((s, a) => s + Number(a.depositAmount || 0), 0);
    const totalDeduction = all.reduce((s, a) => s + Number(a.deductionAmount || 0), 0);
    const totalRefund = all.reduce((s, a) => s + Number(a.actualRefundAmount || 0), 0);

    return {
      total: all.length,
      byStatus,
      byException,
      overdueCount,
      myTasks,
      totalDeposit,
      totalDeduction,
      totalRefund,
    };
  }
}

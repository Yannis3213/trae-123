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
import { BatchService, BatchItemInput } from '../batch/batch.service';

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

export interface DispatchDto {
  handlerId: number;
}

export interface ReturnForCorrectionDto {
  reason: string;
}

export interface MarkOverdueDto {
  reason?: string;
}

export interface SubmitCorrectionDto {
  correctionNotes?: string;
  exceptionType?: ExceptionType;
}

export interface VerifyCompleteDto {
  actualReturnDate?: string;
  deductionAmount?: number;
  deductionItems?: string;
  roomInspectionNotes?: string;
  evidenceFiles?: string;
  exceptionType?: ExceptionType;
  exceptionReason?: string;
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

const RENTAL_STAFF_ALLOWED_FIELDS = [
  'tenantName', 'tenantPhone', 'roomNo', 'scheduledReturnDate',
  'deadline', 'priority', 'depositAmount', 'evidenceFiles',
  'correctionNotes', 'exceptionReason'
];

const MAINTENANCE_STAFF_ALLOWED_FIELDS = [
  'actualReturnDate', 'deductionAmount', 'deductionItems',
  'roomInspectionNotes', 'evidenceFiles', 'exceptionType',
  'exceptionReason', 'correctionNotes'
];

const STORE_MANAGER_ALLOWED_FIELDS = [
  'actualRefundAmount', 'exceptionType', 'exceptionReason'
];

const VALID_STATUSES: ApplicationStatus[] = ['pending_dispatch', 'processing', 'closed'];
const VALID_EXCEPTIONS: ExceptionType[] = ['normal', 'missing_evidence', 'overdue', 'returned_for_correction', 'status_conflict'];
const VALID_PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];

function isOverdueByDeadline(app: { deadline: string; status: ApplicationStatus }, today?: string): boolean {
  const t = today || new Date().toISOString().split('T')[0];
  return app.deadline < t && app.status !== 'closed';
}

@Injectable()
export class ApplicationsService {
  constructor(
    @InjectRepository(RentReturnApplication)
    private appRepository: Repository<RentReturnApplication>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private logsService: LogsService,
    private batchService: BatchService,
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

    if ((dto as any).status !== undefined) {
      throw new ForbiddenException('不能通过通用更新接口修改状态，请使用专门的状态流转接口');
    }

    let allowedFields: string[] = [];
    if (user.role === 'rental_staff') {
      if (app.status === 'closed') throw new ForbiddenException('已关闭的申请不可修改');
      allowedFields = RENTAL_STAFF_ALLOWED_FIELDS;
    } else if (user.role === 'maintenance_staff') {
      if (app.status === 'closed') throw new ForbiddenException('已关闭的申请不可修改');
      if (app.handlerId && app.handlerId !== user.id) {
        throw new ForbiddenException('只能处理自己负责的申请');
      }
      allowedFields = MAINTENANCE_STAFF_ALLOWED_FIELDS;
    } else if (user.role === 'store_manager') {
      allowedFields = STORE_MANAGER_ALLOWED_FIELDS;
    }

    for (const k of Object.keys(dto)) {
      if (!allowedFields.includes(k)) {
        const roleLabel = user.role === 'rental_staff' ? '租务专员'
          : user.role === 'maintenance_staff' ? '维修协调员'
          : '门店经理';
        throw new ForbiddenException(`${roleLabel}不能修改字段: ${k}`);
      }
    }

    if (dto.priority !== undefined && !VALID_PRIORITIES.includes(dto.priority)) {
      throw new BadRequestException('优先级无效');
    }
    if (dto.exceptionType !== undefined && !VALID_EXCEPTIONS.includes(dto.exceptionType)) {
      throw new BadRequestException('异常类型无效');
    }
    if (dto.deductionAmount !== undefined && Number(dto.deductionAmount) < 0) {
      throw new BadRequestException('扣款金额不能为负数');
    }
    if (dto.depositAmount !== undefined && Number(dto.depositAmount) < 0) {
      throw new BadRequestException('押金金额不能为负数');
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

  async submitCorrection(id: number, dto: SubmitCorrectionDto, user: User): Promise<RentReturnApplication> {
    if (user.role !== 'rental_staff') {
      throw new ForbiddenException('只有租务专员可以提交补正');
    }
    const app = await this.findOne(id);
    if (app.status === 'closed') {
      throw new BadRequestException('已关闭的申请不可提交补正');
    }
    if (app.exceptionType !== 'returned_for_correction' && app.exceptionType !== 'missing_evidence') {
      throw new BadRequestException('当前状态不需要补正');
    }
    if (dto.exceptionType && !VALID_EXCEPTIONS.includes(dto.exceptionType)) {
      throw new BadRequestException('异常类型无效');
    }
    const oldValue = { ...app };
    if (dto.correctionNotes !== undefined) {
      app.correctionNotes = dto.correctionNotes;
    }
    if (dto.exceptionType) {
      app.exceptionType = dto.exceptionType;
    } else {
      app.exceptionType = 'normal';
    }
    if (!app.exceptionReason && dto.exceptionType === 'normal') {
      app.exceptionReason = null;
    }
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: '提交补正',
      description: `租务专员提交补正。补正说明：${dto.correctionNotes || '无'}，异常状态变更为：${app.exceptionType}`,
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
    });
    return this.findOne(id);
  }

  async verifyComplete(id: number, dto: VerifyCompleteDto, user: User): Promise<RentReturnApplication> {
    if (user.role !== 'maintenance_staff') {
      throw new ForbiddenException('只有维修协调员可以提交核验结果');
    }
    const app = await this.findOne(id);
    if (app.status === 'closed') {
      throw new BadRequestException('已关闭的申请不可核验');
    }
    if (app.status !== 'processing') {
      throw new BadRequestException('当前状态不可核验，需为"处理中"状态');
    }
    if (app.handlerId && app.handlerId !== user.id) {
      throw new ForbiddenException('只能处理自己负责的申请');
    }

    for (const k of Object.keys(dto)) {
      if (!MAINTENANCE_STAFF_ALLOWED_FIELDS.includes(k)) {
        throw new ForbiddenException(`维修协调员不能修改字段: ${k}`);
      }
    }
    if (dto.exceptionType && !VALID_EXCEPTIONS.includes(dto.exceptionType)) {
      throw new BadRequestException('异常类型无效');
    }
    if (dto.deductionAmount !== undefined && Number(dto.deductionAmount) < 0) {
      throw new BadRequestException('扣款金额不能为负数');
    }

    const oldValue = { ...app };
    Object.assign(app, dto);
    const saved = await this.appRepository.save(app);

    const changes: string[] = [];
    for (const k of Object.keys(dto)) {
      if ((oldValue as any)[k] !== (dto as any)[k]) {
        changes.push(`${k}`);
      }
    }
    await this.logsService.create({
      action: '查房核验完成',
      description: `维修协调员提交核验结果，更新字段：${changes.join(', ') || '无'}`,
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
    });
    return this.findOne(id);
  }

  async close(id: number, user: User, batchNo?: string): Promise<RentReturnApplication> {
    if (user.role !== 'store_manager') {
      throw new ForbiddenException('只有门店经理可以关闭申请');
    }
    const app = await this.findOne(id);
    const today = new Date().toISOString().split('T')[0];

    const failReasons: string[] = [];
    const overdueByDeadline = isOverdueByDeadline(app, today);

    if (app.status === 'closed') {
      failReasons.push('申请已处于关闭状态');
    }
    if (overdueByDeadline) {
      failReasons.push(`已逾期（截止日 ${app.deadline}，今日 ${today}），逾期单据不能直接关闭，需先处理异常并更新截止日期或异常类型`);
    }
    if (app.exceptionType === 'overdue' && !overdueByDeadline) {
      failReasons.push('异常类型标记为逾期，请先更新异常类型为「顺利」后再关闭');
    }
    if (app.exceptionType === 'returned_for_correction') {
      failReasons.push('申请处于退回补正状态，请租务专员补正后再复核关闭');
    }
    if (app.exceptionType === 'missing_evidence') {
      failReasons.push('缺少证据，请先补充证据后再关闭');
    }
    if (app.exceptionType === 'status_conflict') {
      failReasons.push('存在状态冲突，请先解决冲突后再关闭');
    }
    if (!app.actualReturnDate) {
      failReasons.push('请先填写实际退租日期');
    }
    if (!app.deductionItems && app.deductionAmount > 0) {
      failReasons.push('有扣款金额时请填写扣款明细');
    }

    if (failReasons.length > 0) {
      await this.logsService.create({
        action: batchNo ? '批量关闭失败' : '复核关闭失败',
        description: `关闭失败原因：${failReasons.join('；')}`,
        oldValue: {
          id: app.id,
          applicationNo: app.applicationNo,
          status: app.status,
          exceptionType: app.exceptionType,
          deadline: app.deadline,
          overdueByDeadline,
          today,
          batchNo,
        },
        newValue: null,
        operatorId: user.id,
        applicationId: id,
        batchNo,
      });
      throw new BadRequestException(failReasons.join('；'));
    }

    const oldValue = { ...app };
    app.status = 'closed';
    app.reviewerId = user.id;
    if (!app.actualRefundAmount || Number(app.actualRefundAmount) === 0) {
      app.actualRefundAmount = Number(app.depositAmount) - Number(app.deductionAmount);
    }
    const saved = await this.appRepository.save(app);
    await this.logsService.create({
      action: batchNo ? '批量复核关闭' : '复核关闭',
      description: batchNo
        ? `批次 ${batchNo} 关闭，实退押金：¥${saved.actualRefundAmount}`
        : `门店经理复核通过，关闭申请。实退押金：¥${saved.actualRefundAmount}`,
      oldValue,
      newValue: saved,
      operatorId: user.id,
      applicationId: id,
      batchNo,
    });
    return this.findOne(id);
  }

  async batchClose(ids: number[], user: User): Promise<{
    total: number;
    success: number[];
    failed: { id: number; applicationNo?: string; reason: string }[];
    skipped: { id: number; applicationNo?: string; reason: string }[];
    batchNo: string;
    batchId: number;
  }> {
    if (user.role !== 'store_manager') {
      throw new ForbiddenException('只有门店经理可以批量关闭');
    }
    const success: number[] = [];
    const failed: { id: number; applicationNo?: string; reason: string }[] = [];
    const skipped: { id: number; applicationNo?: string; reason: string }[] = [];
    const today = new Date().toISOString().split('T')[0];
    const batchNo = this.batchService.generateBatchNo('batch_close');
    const batchItems: BatchItemInput[] = [];

    const apps = await this.appRepository.findByIds(ids);
    const appMap = new Map(apps.map(a => [a.id, a]));

    for (const id of ids) {
      const app = appMap.get(id);
      if (!app) {
        const reason = '申请不存在';
        failed.push({ id, reason });
        batchItems.push({
          applicationId: id,
          applicationNo: '',
          result: 'failed',
          reason,
          statusBefore: 'unknown',
        });
        continue;
      }

      const overdueByDeadline = isOverdueByDeadline(app, today);

      if (overdueByDeadline) {
        const reason = `逾期（截止日 ${app.deadline}，今日 ${today}），已自动排除，不能批量关闭`;
        skipped.push({ id, applicationNo: app.applicationNo, reason });
        batchItems.push({
          applicationId: id,
          applicationNo: app.applicationNo,
          result: 'skipped',
          reason,
          deadline: app.deadline,
          exceptionType: app.exceptionType,
          statusBefore: app.status,
        });
        await this.logsService.create({
          action: '批量跳过-逾期',
          description: reason,
          oldValue: { applicationNo: app.applicationNo, deadline: app.deadline, status: app.status, today, batchNo },
          newValue: null,
          operatorId: user.id,
          applicationId: id,
          batchNo,
        });
        continue;
      }
      if (app.status === 'closed') {
        const reason = '已关闭的申请自动跳过';
        skipped.push({ id, applicationNo: app.applicationNo, reason });
        batchItems.push({
          applicationId: id,
          applicationNo: app.applicationNo,
          result: 'skipped',
          reason,
          deadline: app.deadline,
          exceptionType: app.exceptionType,
          statusBefore: app.status,
        });
        continue;
      }

      try {
        await this.close(id, user, batchNo);
        success.push(id);
        batchItems.push({
          applicationId: id,
          applicationNo: app.applicationNo,
          result: 'success',
          deadline: app.deadline,
          exceptionType: app.exceptionType,
          statusBefore: app.status,
        });
      } catch (e: any) {
        const reason = e.message || '未知错误';
        failed.push({ id, applicationNo: app.applicationNo, reason });
        batchItems.push({
          applicationId: id,
          applicationNo: app.applicationNo,
          result: 'failed',
          reason,
          deadline: app.deadline,
          exceptionType: app.exceptionType,
          statusBefore: app.status,
        });
      }
    }

    const batch = await this.batchService.createBatch({
      operationType: 'batch_close',
      operatorId: user.id,
      items: batchItems,
      ruleVersion: 'v1',
      ruleSnapshotDate: today,
      batchNo,
      summary: `共 ${ids.length} 笔，成功 ${success.length} 笔，失败 ${failed.length} 笔，跳过 ${skipped.length} 笔（其中逾期自动排除 ${skipped.filter(s => s.reason.includes('逾期')).length} 笔）`,
    });

    await this.logsService.create({
      action: '批量复核关闭',
      description: `批次 ${batchNo}：共 ${ids.length} 笔，成功 ${success.length} 笔，失败 ${failed.length} 笔，跳过 ${skipped.length} 笔`,
      oldValue: {
        ids,
        total: ids.length,
        today,
        batchNo,
        batchId: batch.id,
        ruleVersion: batch.ruleVersion,
        ruleSnapshotDate: batch.ruleSnapshotDate,
      },
      newValue: {
        success,
        failed: failed.map(f => ({ id: f.id, applicationNo: f.applicationNo, reason: f.reason })),
        skipped: skipped.map(s => ({ id: s.id, applicationNo: s.applicationNo, reason: s.reason })),
      },
      operatorId: user.id,
      batchNo,
    });

    return { total: ids.length, success, failed, skipped, batchNo, batchId: batch.id };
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
    const overdueCount = all.filter(a => isOverdueByDeadline(a, today)).length;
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

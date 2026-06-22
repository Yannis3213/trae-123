import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, Like, Raw } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { LeaseApplication } from '../entities/lease-application.entity';
import {
  LeaseStatus,
  ProcessStage,
  ExceptionType,
  UserRole,
} from '../constants/enums';
import { CreateLeaseDto } from '../dto/create-lease.dto';
import { LeaseFilterDto } from '../dto/lease-filter.dto';
import { ProcessStageDto } from '../dto/process-stage.dto';
import { BatchProcessDto } from '../dto/batch-process.dto';
import { ProcessTraceService } from '../process-trace/process-trace.service';
import { RoomService } from '../room/room.service';
import { UserService } from '../user/user.service';
import { AttachmentService } from '../attachment/attachment.service';

@Injectable()
export class LeaseApplicationService {
  private leaseCounter = 1;

  constructor(
    @InjectRepository(LeaseApplication)
    private leaseRepository: Repository<LeaseApplication>,
    private processTraceService: ProcessTraceService,
    private roomService: RoomService,
    private userService: UserService,
    private attachmentService: AttachmentService,
  ) {}

  private generateLeaseNo(): string {
    const now = new Date();
    const year = now.getFullYear();
    const seq = String(this.leaseCounter++).padStart(6, '0');
    return `LA${year}${seq}`;
  }

  async create(createLeaseDto: CreateLeaseDto, userId: string) {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new HttpException(
        { code: 1, message: '用户不存在', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.role !== UserRole.RENTAL_CLERK && user.role !== UserRole.ADMIN) {
      throw new HttpException(
        { code: 1, message: '当前角色无权创建租约申请', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.FORBIDDEN,
      );
    }

    const room = await this.roomService.findByRoomNo(createLeaseDto.roomNo);
    if (!room) {
      throw new HttpException(
        { code: 1, message: '房间不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.BAD_REQUEST,
      );
    }
    if (room.status !== '空房') {
      throw new HttpException(
        { code: 1, message: `房态冲突: 当前房间状态为${room.status}`, exceptionType: ExceptionType.STATUS },
        HttpStatus.BAD_REQUEST,
      );
    }

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const duplicate = await this.leaseRepository.findOne({
      where: {
        tenantName: createLeaseDto.tenantName,
        roomNo: createLeaseDto.roomNo,
        createdAt: Between(startOfMonth, endOfMonth),
      },
    });

    if (duplicate) {
      await this.processTraceService.create({
        leaseApplicationId: duplicate.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '重复补录拦截',
        fromStatus: duplicate.status,
        toStatus: duplicate.status,
        stage: duplicate.currentStage,
        failureReason: '重复补录: 该租客此房间本月已有申请',
        exceptionType: ExceptionType.STATUS,
      });
      throw new HttpException(
        {
          code: 1,
          message: '重复补录: 该租客此房间本月已有申请',
          exceptionType: ExceptionType.STATUS,
          data: { duplicateId: duplicate.id, duplicateLeaseNo: duplicate.leaseNo },
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const leaseNo = this.generateLeaseNo();
    const lease = this.leaseRepository.create({
      id: uuidv4(),
      leaseNo,
      tenantName: createLeaseDto.tenantName,
      idCardNo: createLeaseDto.idCardNo,
      phone: createLeaseDto.phone,
      roomNo: createLeaseDto.roomNo,
      roomType: createLeaseDto.roomType,
      monthlyRent: createLeaseDto.monthlyRent,
      leaseMonths: createLeaseDto.leaseMonths,
      startDate: createLeaseDto.startDate,
      endDate: createLeaseDto.endDate,
      status: LeaseStatus.PENDING,
      currentStage: ProcessStage.TENANT_SIGNING,
      createdBy: user,
      assignedTo: null,
      reviewedBy: null,
      isOverdue: false,
      overdueHours: 0,
      rejectionReason: null,
      hasMissingDocs: false,
      missingDocList: null,
      version: 1,
    });

    const saved = await this.leaseRepository.save(lease);

    await this.processTraceService.create({
      leaseApplicationId: saved.id,
      operatorId: userId,
      operatorName: user.realName || user.username,
      operatorRole: user.role,
      action: '创建租约申请',
      fromStatus: '-',
      toStatus: LeaseStatus.PENDING,
      stage: ProcessStage.TENANT_SIGNING,
      remark: createLeaseDto.remark || '',
    });

    if (createLeaseDto.attachments && createLeaseDto.attachments.length > 0) {
      await this.attachmentService.batchCreateForLease(
        saved.id,
        createLeaseDto.attachments,
        userId,
        user.realName || user.username,
        user.role,
      );
    }

    return saved;
  }

  async findAll(filter: LeaseFilterDto) {
    const {
      keyword,
      status,
      currentStage,
      createdBy,
      startDateFrom,
      startDateTo,
      isOverdue,
      page = 1,
      pageSize = 10,
    } = filter;

    const where: any = {};

    if (keyword) {
      where.tenantName = Like(`%${keyword}%`);
    }
    if (status) {
      where.status = status;
    }
    if (currentStage) {
      where.currentStage = currentStage;
    }
    if (typeof isOverdue === 'boolean') {
      where.isOverdue = isOverdue;
    }
    if (startDateFrom && startDateTo) {
      where.startDate = Between(startDateFrom, startDateTo);
    }

    const skip = (page - 1) * pageSize;
    const [list, total] = await this.leaseRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['attachments'],
    });

    return {
      list,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOne(id: string) {
    const lease = await this.leaseRepository.findOne({
      where: { id },
      relations: ['traces', 'attachments'],
    });
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }
    return lease;
  }

  async advanceStage(stageDto: ProcessStageDto, userId: string) {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new HttpException(
        { code: 1, message: '用户不存在', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.BAD_REQUEST,
      );
    }

    const lease = await this.leaseRepository.findOne({ where: { id: stageDto.leaseId } });
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    const { stage } = stageDto;
    const currentStage = lease.currentStage;

    if (currentStage === ProcessStage.TENANT_SIGNING && stage === ProcessStage.ROOM_STATUS_CONFIRM) {
      if (
        user.role !== UserRole.RENTAL_CLERK &&
        user.role !== UserRole.MAINTENANCE_COORDINATOR &&
        user.role !== UserRole.ADMIN
      ) {
        throw new HttpException(
          {
            code: 1,
            message: '越权推进: 阶段房态确认需角色租务专员或维修协调员',
            exceptionType: ExceptionType.PERMISSION,
          },
          HttpStatus.FORBIDDEN,
        );
      }
    } else if (
      currentStage === ProcessStage.ROOM_STATUS_CONFIRM &&
      stage === ProcessStage.CHECKIN_HANDOVER
    ) {
      if (
        user.role !== UserRole.MAINTENANCE_COORDINATOR &&
        user.role !== UserRole.ADMIN
      ) {
        throw new HttpException(
          {
            code: 1,
            message: '越权推进: 阶段入住交接需角色维修协调员',
            exceptionType: ExceptionType.PERMISSION,
          },
          HttpStatus.FORBIDDEN,
        );
      }
    } else {
      throw new HttpException(
        {
          code: 1,
          message: `状态冲突: 需从${currentStage}转为下一阶段`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (stageDto.version !== undefined && lease.version !== stageDto.version) {
      await this.processTraceService.create({
        leaseApplicationId: lease.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '覆盖写入拦截',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        failureReason: `版本冲突: 当前版本v${lease.version}，提交版本v${stageDto.version}`,
        exceptionType: ExceptionType.STATUS,
      });
      throw new HttpException(
        {
          code: 1,
          message: `覆盖写入拦截: 记录已被其他用户修改（当前版本v${lease.version}，提交版本v${stageDto.version}）`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.CONFLICT,
      );
    }

    lease.currentStage = stage;
    lease.assignedTo = user;

    try {
      const saved = await this.leaseRepository.save(lease);
      await this.processTraceService.create({
        leaseApplicationId: saved.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: `推进至${stage}`,
        fromStatus: currentStage,
        toStatus: stage,
        stage: stage,
        remark: stageDto.remark || JSON.stringify(stageDto.data),
      });
      return saved;
    } catch (e: any) {
      if (e.message && e.message.includes('version')) {
        throw new HttpException(
          {
            code: 1,
            message: '覆盖写入拦截:记录已被其他用户修改',
            exceptionType: ExceptionType.STATUS,
          },
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }
  }

  async approve(id: string, userId: string, remark?: string, version?: number) {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new HttpException(
        { code: 1, message: '用户不存在', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.role !== UserRole.STORE_MANAGER && user.role !== UserRole.ADMIN) {
      throw new HttpException(
        { code: 1, message: '当前角色无权审核通过', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.FORBIDDEN,
      );
    }

    const lease = await this.leaseRepository.findOne({ where: { id } });
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    if (lease.status !== LeaseStatus.PENDING) {
      throw new HttpException(
        {
          code: 1,
          message: `状态冲突: 需从待审核转为审核通过`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (lease.currentStage !== ProcessStage.CHECKIN_HANDOVER) {
      throw new HttpException(
        {
          code: 1,
          message: `阶段${lease.currentStage}资料不完整`,
          exceptionType: ExceptionType.MATERIAL,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (lease.hasMissingDocs || (lease.missingDocList && lease.missingDocList.length > 0)) {
      const missing = lease.missingDocList || '';
      throw new HttpException(
        {
          code: 1,
          message: `缺失材料:${missing}`,
          exceptionType: ExceptionType.MATERIAL,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (version !== undefined && lease.version !== version) {
      await this.processTraceService.create({
        leaseApplicationId: lease.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '覆盖写入拦截',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        failureReason: `版本冲突: 当前版本v${lease.version}，提交版本v${version}`,
        exceptionType: ExceptionType.STATUS,
      });
      throw new HttpException(
        {
          code: 1,
          message: `覆盖写入拦截: 记录已被其他用户修改（当前版本v${lease.version}，提交版本v${version}）`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.CONFLICT,
      );
    }

    lease.status = LeaseStatus.APPROVED;
    lease.reviewedBy = user;

    try {
      const saved = await this.leaseRepository.save(lease);
      await this.processTraceService.create({
        leaseApplicationId: saved.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '审核通过',
        fromStatus: LeaseStatus.PENDING,
        toStatus: LeaseStatus.APPROVED,
        stage: lease.currentStage,
        remark: remark || '',
      });
      return saved;
    } catch (e: any) {
      if (e.message && e.message.includes('version')) {
        throw new HttpException(
          {
            code: 1,
            message: '覆盖写入拦截:记录已被其他用户修改',
            exceptionType: ExceptionType.STATUS,
          },
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }
  }

  async reject(
    id: string,
    userId: string,
    reason: string,
    missingDocList?: string[],
    remark?: string,
    version?: number,
  ) {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new HttpException(
        { code: 1, message: '用户不存在', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.role !== UserRole.STORE_MANAGER && user.role !== UserRole.ADMIN) {
      throw new HttpException(
        { code: 1, message: '当前角色无权退回', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.FORBIDDEN,
      );
    }

    const lease = await this.leaseRepository.findOne({ where: { id } });
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    if (lease.status !== LeaseStatus.PENDING) {
      throw new HttpException(
        {
          code: 1,
          message: `状态冲突: 仅待审核状态可退回`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (version !== undefined && lease.version !== version) {
      await this.processTraceService.create({
        leaseApplicationId: lease.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '覆盖写入拦截',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        failureReason: `版本冲突: 当前版本v${lease.version}，提交版本v${version}`,
        exceptionType: ExceptionType.STATUS,
      });
      throw new HttpException(
        {
          code: 1,
          message: `覆盖写入拦截: 记录已被其他用户修改（当前版本v${lease.version}，提交版本v${version}）`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.CONFLICT,
      );
    }

    lease.rejectionReason = reason;
    if (missingDocList && missingDocList.length > 0) {
      lease.hasMissingDocs = true;
      lease.missingDocList = missingDocList.join(',');
    }

    try {
      const saved = await this.leaseRepository.save(lease);
      await this.processTraceService.create({
        leaseApplicationId: saved.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '退回补正',
        fromStatus: LeaseStatus.PENDING,
        toStatus: LeaseStatus.PENDING,
        stage: lease.currentStage,
        remark: remark || '',
        failureReason: reason + (missingDocList && missingDocList.length > 0 ? `；缺失材料:${missingDocList.join(',')}` : ''),
        exceptionType: ExceptionType.MATERIAL,
      });
      return saved;
    } catch (e: any) {
      if (e.message && e.message.includes('version')) {
        throw new HttpException(
          {
            code: 1,
            message: '覆盖写入拦截:记录已被其他用户修改',
            exceptionType: ExceptionType.STATUS,
          },
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }
  }

  async sync(id: string, userId: string, remark?: string, version?: number) {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new HttpException(
        { code: 1, message: '用户不存在', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.role !== UserRole.STORE_MANAGER && user.role !== UserRole.ADMIN) {
      throw new HttpException(
        { code: 1, message: '当前角色无权同步归档', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.FORBIDDEN,
      );
    }

    const lease = await this.leaseRepository.findOne({ where: { id } });
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    if (lease.status !== LeaseStatus.APPROVED) {
      throw new HttpException(
        {
          code: 1,
          message: `状态冲突: 需从审核通过转为已同步`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (version !== undefined && lease.version !== version) {
      await this.processTraceService.create({
        leaseApplicationId: lease.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '覆盖写入拦截',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        failureReason: `版本冲突: 当前版本v${lease.version}，提交版本v${version}`,
        exceptionType: ExceptionType.STATUS,
      });
      throw new HttpException(
        {
          code: 1,
          message: `覆盖写入拦截: 记录已被其他用户修改（当前版本v${lease.version}，提交版本v${version}）`,
          exceptionType: ExceptionType.STATUS,
        },
        HttpStatus.CONFLICT,
      );
    }

    lease.status = LeaseStatus.SYNCED;

    try {
      const saved = await this.leaseRepository.save(lease);
      await this.processTraceService.create({
        leaseApplicationId: saved.id,
        operatorId: userId,
        operatorName: user.realName || user.username,
        operatorRole: user.role,
        action: '同步归档',
        fromStatus: LeaseStatus.APPROVED,
        toStatus: LeaseStatus.SYNCED,
        stage: lease.currentStage,
        remark: remark || '',
      });
      return saved;
    } catch (e: any) {
      if (e.message && e.message.includes('version')) {
        throw new HttpException(
          {
            code: 1,
            message: '覆盖写入拦截:记录已被其他用户修改',
            exceptionType: ExceptionType.STATUS,
          },
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }
  }

  async batchProcess(batchDto: BatchProcessDto, userId: string) {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new HttpException(
        { code: 1, message: '用户不存在', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.BAD_REQUEST,
      );
    }

    const success: any[] = [];
    const failed: any[] = [];

    const { leaseIds, targetStatus, remark } = batchDto;

    for (const leaseId of leaseIds) {
      try {
        const lease = await this.leaseRepository.findOne({ where: { id: leaseId } });
        if (!lease) {
          failed.push({
            leaseId,
            leaseNo: '-',
            exceptionType: ExceptionType.STATUS,
            reason: '租约申请不存在',
          });
          continue;
        }

        const originalStatus = lease.status;

        if (lease.hasMissingDocs || (lease.missingDocList && lease.missingDocList.length > 0)) {
          await this.processTraceService.create({
            leaseApplicationId: lease.id,
            operatorId: userId,
            operatorName: user.realName || user.username,
            operatorRole: user.role,
            action: `批量处理失败→${targetStatus}`,
            fromStatus: lease.status,
            toStatus: lease.status,
            stage: lease.currentStage,
            failureReason: `缺失材料:${lease.missingDocList || '未填写'}`,
            exceptionType: ExceptionType.MATERIAL,
            remark: remark || '',
          });
          failed.push({
            leaseId,
            leaseNo: lease.leaseNo,
            exceptionType: ExceptionType.MATERIAL,
            reason: `缺失材料:${lease.missingDocList || '未填写'}`,
          });
          continue;
        }

        if (targetStatus === LeaseStatus.APPROVED) {
          if (lease.status !== LeaseStatus.PENDING) {
            await this.processTraceService.create({
              leaseApplicationId: lease.id,
              operatorId: userId,
              operatorName: user.realName || user.username,
              operatorRole: user.role,
              action: `批量处理失败→${targetStatus}`,
              fromStatus: lease.status,
              toStatus: lease.status,
              stage: lease.currentStage,
              failureReason: '状态冲突: 需从待审核转为审核通过',
              exceptionType: ExceptionType.STATUS,
              remark: remark || '',
            });
            failed.push({
              leaseId,
              leaseNo: lease.leaseNo,
              exceptionType: ExceptionType.STATUS,
              reason: `状态冲突: 需从待审核转为审核通过`,
            });
            continue;
          }
          if (lease.currentStage !== ProcessStage.CHECKIN_HANDOVER) {
            await this.processTraceService.create({
              leaseApplicationId: lease.id,
              operatorId: userId,
              operatorName: user.realName || user.username,
              operatorRole: user.role,
              action: `批量处理失败→${targetStatus}`,
              fromStatus: lease.status,
              toStatus: lease.status,
              stage: lease.currentStage,
              failureReason: `阶段${lease.currentStage}资料不完整`,
              exceptionType: ExceptionType.MATERIAL,
              remark: remark || '',
            });
            failed.push({
              leaseId,
              leaseNo: lease.leaseNo,
              exceptionType: ExceptionType.MATERIAL,
              reason: `阶段${lease.currentStage}资料不完整`,
            });
            continue;
          }
          if (user.role !== UserRole.STORE_MANAGER && user.role !== UserRole.ADMIN) {
            await this.processTraceService.create({
              leaseApplicationId: lease.id,
              operatorId: userId,
              operatorName: user.realName || user.username,
              operatorRole: user.role,
              action: `批量处理失败→${targetStatus}`,
              fromStatus: lease.status,
              toStatus: lease.status,
              stage: lease.currentStage,
              failureReason: '当前角色无权推进此操作',
              exceptionType: ExceptionType.PERMISSION,
              remark: remark || '',
            });
            failed.push({
              leaseId,
              leaseNo: lease.leaseNo,
              exceptionType: ExceptionType.PERMISSION,
              reason: '当前角色无权推进此操作',
            });
            continue;
          }
        } else if (targetStatus === LeaseStatus.SYNCED) {
          if (lease.status !== LeaseStatus.APPROVED) {
            await this.processTraceService.create({
              leaseApplicationId: lease.id,
              operatorId: userId,
              operatorName: user.realName || user.username,
              operatorRole: user.role,
              action: `批量处理失败→${targetStatus}`,
              fromStatus: lease.status,
              toStatus: lease.status,
              stage: lease.currentStage,
              failureReason: '状态冲突: 需从审核通过转为已同步',
              exceptionType: ExceptionType.STATUS,
              remark: remark || '',
            });
            failed.push({
              leaseId,
              leaseNo: lease.leaseNo,
              exceptionType: ExceptionType.STATUS,
              reason: `状态冲突: 需从审核通过转为已同步`,
            });
            continue;
          }
          if (user.role !== UserRole.STORE_MANAGER && user.role !== UserRole.ADMIN) {
            await this.processTraceService.create({
              leaseApplicationId: lease.id,
              operatorId: userId,
              operatorName: user.realName || user.username,
              operatorRole: user.role,
              action: `批量处理失败→${targetStatus}`,
              fromStatus: lease.status,
              toStatus: lease.status,
              stage: lease.currentStage,
              failureReason: '当前角色无权推进此操作',
              exceptionType: ExceptionType.PERMISSION,
              remark: remark || '',
            });
            failed.push({
              leaseId,
              leaseNo: lease.leaseNo,
              exceptionType: ExceptionType.PERMISSION,
              reason: '当前角色无权推进此操作',
            });
            continue;
          }
        }

        const now = new Date();
        const createdAt = new Date(lease.createdAt);
        const diffMs = now.getTime() - createdAt.getTime();
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

        if (lease.status !== LeaseStatus.SYNCED && diffHours > 72) {
          lease.isOverdue = true;
          lease.overdueHours = diffHours;
          await this.leaseRepository.save(lease);
          await this.processTraceService.create({
            leaseApplicationId: lease.id,
            operatorId: userId,
            operatorName: user.realName || user.username,
            operatorRole: user.role,
            action: `批量处理失败→${targetStatus}`,
            fromStatus: lease.status,
            toStatus: lease.status,
            stage: lease.currentStage,
            failureReason: `申请已超期未处理${diffHours}小时`,
            exceptionType: ExceptionType.TIMELIMIT,
            remark: remark || '',
          });
          failed.push({
            leaseId,
            leaseNo: lease.leaseNo,
            exceptionType: ExceptionType.TIMELIMIT,
            reason: `申请已超期未处理${diffHours}小时`,
          });
          continue;
        }

        if (targetStatus === LeaseStatus.APPROVED) {
          lease.status = LeaseStatus.APPROVED;
          lease.reviewedBy = user;
        } else if (targetStatus === LeaseStatus.SYNCED) {
          lease.status = LeaseStatus.SYNCED;
        }

        const saved = await this.leaseRepository.save(lease);
        await this.processTraceService.create({
          leaseApplicationId: saved.id,
          operatorId: userId,
          operatorName: user.realName || user.username,
          operatorRole: user.role,
          action: `批量处理至${targetStatus}`,
          fromStatus: originalStatus,
          toStatus: targetStatus,
          stage: lease.currentStage,
          remark: remark || '',
        });

        success.push({
          leaseId: saved.id,
          leaseNo: saved.leaseNo,
          status: saved.status,
        });
      } catch (e: any) {
        const lease = await this.leaseRepository.findOne({ where: { id: leaseId } });
        failed.push({
          leaseId,
          leaseNo: lease?.leaseNo || '-',
          exceptionType: ExceptionType.STATUS,
          reason: e.message || '处理失败',
        });
      }
    }

    return { success, failed };
  }

  async checkOverdue() {
    const leases = await this.leaseRepository.find({
      where: { status: Raw((alias) => `${alias} != :status`, { status: LeaseStatus.SYNCED }) },
    });

    const now = new Date();
    const updated: any[] = [];

    for (const lease of leases) {
      const createdAt = new Date(lease.createdAt);
      const diffMs = now.getTime() - createdAt.getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

      if (diffHours > 72) {
        const wasOverdue = lease.isOverdue;
        lease.isOverdue = true;
        lease.overdueHours = diffHours;
        const saved = await this.leaseRepository.save(lease);
        if (!wasOverdue) {
          updated.push({
            leaseId: saved.id,
            leaseNo: saved.leaseNo,
            overdueHours: diffHours,
          });
        }
      }
    }

    return { checked: leases.length, newlyOverdue: updated };
  }

  async getTraces(id: string) {
    const lease = await this.leaseRepository.findOne({ where: { id } });
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }
    return this.processTraceService.findByLeaseId(id);
  }
}

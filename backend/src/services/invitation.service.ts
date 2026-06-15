import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Like } from 'typeorm';
import {
  MediaInvitation,
  InvitationStage,
  InvitationStatus,
} from '../entities/media-invitation.entity';
import {
  ProcessingRecord,
  ProcessingAction,
} from '../entities/processing-record.entity';
import { AuditLog, AuditAction } from '../entities/audit-log.entity';
import { Attachment } from '../entities/attachment.entity';
import {
  ExceptionReason,
  ExceptionCategory,
} from '../entities/exception-reason.entity';
import { User, UserRole } from '../entities/user.entity';

export interface CreateInvitationDto {
  mediaName: string;
  mediaCategory?: string;
  reporterName?: string;
  reporterPhone?: string;
  reporterEmail?: string;
  interviewDate?: string;
  interviewLocation?: string;
  interviewTopic?: string;
  batchNo?: string;
  source?: string;
  originalData?: string;
}

export interface UpdateInvitationDto {
  mediaName?: string;
  mediaCategory?: string;
  reporterName?: string;
  reporterPhone?: string;
  reporterEmail?: string;
  interviewDate?: string;
  interviewLocation?: string;
  interviewTopic?: string;
  guestName?: string;
  guestTitle?: string;
  guestConfirmDate?: string;
  guestConfirmed?: boolean;
  registrationRemark?: string;
  registrationDate?: string;
  evidenceNote?: string;
  exceptionNote?: string;
  registrarNote?: string;
  supervisorNote?: string;
  reviewerNote?: string;
  deadline?: string;
}

export interface QueryInvitationDto {
  page?: number;
  pageSize?: number;
  keyword?: string;
  stage?: InvitationStage;
  status?: InvitationStatus;
  batchNo?: string;
  source?: string;
}

@Injectable()
export class InvitationService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(MediaInvitation)
    private invitationRepo: Repository<MediaInvitation>,
    @InjectRepository(ProcessingRecord)
    private processingRecordRepo: Repository<ProcessingRecord>,
    @InjectRepository(AuditLog)
    private auditLogRepo: Repository<AuditLog>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(ExceptionReason)
    private exceptionRepo: Repository<ExceptionReason>,
  ) {}

  generateInvitationNo(): string {
    const date = new Date();
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const random = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    return `MI${yyyy}${mm}${dd}${random}`;
  }

  async create(dto: CreateInvitationDto, operator: User) {
    if (
      operator.role !== UserRole.INVITATION_REGISTRAR &&
      operator.role !== UserRole.ACCOUNT_MANAGER
    ) {
      throw new ForbiddenException('只有媒体邀约登记员可以发起邀约单');
    }

    const invitationNo = this.generateInvitationNo();
    const invitation = this.invitationRepo.create({
      ...dto,
      invitationNo,
      currentStage: InvitationStage.MEDIA_INVITATION,
      currentStatus: InvitationStatus.DRAFT,
      createdById: operator.id,
      registrarId: operator.id,
    });

    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(ProcessingRecord, {
        action: ProcessingAction.CREATE,
        toStage: InvitationStage.MEDIA_INVITATION,
        toStatus: InvitationStatus.DRAFT,
        invitationId: invitation.id,
        operatorId: operator.id,
        remark: '创建邀约单草稿',
      });
      await manager.save(AuditLog, {
        action: AuditAction.CREATED,
        invitationId: invitation.id,
        userId: operator.id,
        detail: `创建媒体邀约单 ${invitationNo}`,
        newValue: JSON.stringify(dto),
      });
    });

    return this.findOne(invitation.id);
  }

  async findAll(query: QueryInvitationDto, operator: User) {
    const {
      page = 1,
      pageSize = 20,
      keyword,
      stage,
      status,
      batchNo,
      source,
    } = query;

    const qb = this.invitationRepo
      .createQueryBuilder('inv')
      .leftJoinAndSelect('inv.createdBy', 'createdBy')
      .orderBy('inv.createdAt', 'DESC');

    if (keyword) {
      qb.andWhere(
        '(inv.invitationNo LIKE :kw OR inv.mediaName LIKE :kw OR inv.reporterName LIKE :kw)',
        { kw: `%${keyword}%` },
      );
    }
    if (stage) qb.andWhere('inv.currentStage = :stage', { stage });
    if (status) qb.andWhere('inv.currentStatus = :status', { status });
    if (batchNo) qb.andWhere('inv.batchNo = :batchNo', { batchNo });
    if (source) qb.andWhere('inv.source = :source', { source });

    switch (operator.role) {
      case UserRole.ACCOUNT_MANAGER:
        qb.andWhere('inv.createdById = :mid OR inv.source LIKE :src', {
          mid: operator.id,
          src: '%客户经理%',
        });
        break;
      case UserRole.INVITATION_REGISTRAR:
        qb.andWhere('inv.registrarId = :rid OR inv.createdById = :rid', {
          rid: operator.id,
        });
        break;
      case UserRole.INVITATION_SUPERVISOR:
        qb.andWhere(
          '(inv.currentStatus IN (:...statuses) OR inv.supervisorId = :sid)',
          {
            statuses: [
              InvitationStatus.PENDING_REVIEW,
              InvitationStatus.IN_PROGRESS,
              InvitationStatus.MATERIALS_MISSING,
              InvitationStatus.TIMEOUT,
              InvitationStatus.STATUS_CONFLICT,
              InvitationStatus.PENDING_FINAL_REVIEW,
            ],
            sid: operator.id,
          },
        );
        break;
      case UserRole.REVIEW_LEADER:
        qb.andWhere(
          '(inv.currentStatus = :status OR inv.reviewerId = :rid)',
          {
            status: InvitationStatus.PENDING_FINAL_REVIEW,
            rid: operator.id,
          },
        );
        break;
    }

    const [items, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  private checkVisibility(inv: MediaInvitation, operator: User): boolean {
    switch (operator.role) {
      case UserRole.ACCOUNT_MANAGER:
        return (
          inv.createdById === operator.id ||
          (inv.source || '').includes('客户经理')
        );
      case UserRole.INVITATION_REGISTRAR:
        return (
          inv.registrarId === operator.id ||
          inv.createdById === operator.id
        );
      case UserRole.INVITATION_SUPERVISOR:
        const supervisorStatuses = [
          InvitationStatus.PENDING_REVIEW,
          InvitationStatus.IN_PROGRESS,
          InvitationStatus.MATERIALS_MISSING,
          InvitationStatus.TIMEOUT,
          InvitationStatus.STATUS_CONFLICT,
          InvitationStatus.PENDING_FINAL_REVIEW,
        ];
        return (
          inv.supervisorId === operator.id ||
          supervisorStatuses.includes(inv.currentStatus)
        );
      case UserRole.REVIEW_LEADER:
        return (
          inv.reviewerId === operator.id ||
          inv.currentStatus === InvitationStatus.PENDING_FINAL_REVIEW ||
          inv.currentStatus === InvitationStatus.ARCHIVED ||
          inv.currentStatus === InvitationStatus.REJECTED
        );
      default:
        return false;
    }
  }

  async findOne(id: string, operator?: User) {
    const invitation = await this.invitationRepo
      .createQueryBuilder('inv')
      .leftJoinAndSelect('inv.createdBy', 'createdBy')
      .leftJoinAndSelect('inv.attachments', 'attachments')
      .leftJoinAndSelect('inv.processingRecords', 'processingRecords')
      .leftJoinAndSelect('processingRecords.operator', 'operator')
      .leftJoinAndSelect('inv.exceptionReasons', 'exceptionReasons')
      .leftJoinAndSelect('inv.auditLogs', 'auditLogs')
      .leftJoinAndSelect('auditLogs.user', 'auditUser')
      .where('inv.id = :id', { id })
      .orderBy('processingRecords.createdAt', 'DESC')
      .addOrderBy('auditLogs.createdAt', 'DESC')
      .addOrderBy('exceptionReasons.createdAt', 'DESC')
      .getOne();

    if (!invitation) {
      throw new NotFoundException('邀约单不存在');
    }

    if (operator && !this.checkVisibility(invitation, operator)) {
      throw new ForbiddenException(
        `当前角色[${operator.role}]无权访问该邀约单详情`,
      );
    }
    return invitation;
  }

  async update(id: string, dto: UpdateInvitationDto, operator: User) {
    const invitation = await this.findOne(id, operator);
    const oldValue = JSON.stringify(invitation);

    const finalStatuses = [
      InvitationStatus.ARCHIVED,
      InvitationStatus.REJECTED,
    ];
    if (finalStatuses.includes(invitation.currentStatus)) {
      throw new ForbiddenException('已归档/已驳回的邀约单不可修改');
    }

    const registrarEditable = [
      InvitationStatus.DRAFT,
      InvitationStatus.PENDING_SUBMIT,
      InvitationStatus.RETURNED_FOR_CORRECTION,
      InvitationStatus.MATERIALS_MISSING,
    ];
    const supervisorEditable = [
      InvitationStatus.IN_PROGRESS,
      InvitationStatus.PENDING_REVIEW,
      InvitationStatus.PENDING_FINAL_REVIEW,
      InvitationStatus.TIMEOUT,
      InvitationStatus.STATUS_CONFLICT,
    ];
    const reviewerEditable = [InvitationStatus.PENDING_FINAL_REVIEW];

    let canEdit = false;
    if (operator.role === UserRole.INVITATION_REGISTRAR) {
      canEdit = registrarEditable.includes(invitation.currentStatus);
    } else if (operator.role === UserRole.INVITATION_SUPERVISOR) {
      canEdit = supervisorEditable.includes(invitation.currentStatus);
    } else if (operator.role === UserRole.REVIEW_LEADER) {
      canEdit = reviewerEditable.includes(invitation.currentStatus);
    } else if (operator.role === UserRole.ACCOUNT_MANAGER) {
      canEdit = invitation.currentStatus === InvitationStatus.DRAFT &&
        invitation.createdById === operator.id;
    }

    if (!canEdit) {
      throw new ForbiddenException(
        `当前角色[${operator.role}]在状态[${invitation.currentStatus}]下不可修改`,
      );
    }

    Object.assign(invitation, dto);
    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(AuditLog, {
        action: AuditAction.UPDATED,
        invitationId: id,
        userId: operator.id,
        detail: `[${operator.role}]更新邀约单信息`,
        oldValue,
        newValue: JSON.stringify(dto),
      });
    });

    return this.findOne(id);
  }

  async submitForReview(id: string, operator: User, remark?: string) {
    if (operator.role !== UserRole.INVITATION_REGISTRAR) {
      throw new ForbiddenException('只有媒体邀约登记员可以提交审核');
    }
    const invitation = await this.findOne(id, operator);
    const fromStatus = invitation.currentStatus;
    const fromStage = invitation.currentStage;

    const finalStatuses = [
      InvitationStatus.ARCHIVED,
      InvitationStatus.REJECTED,
    ];
    if (finalStatuses.includes(invitation.currentStatus)) {
      throw new BadRequestException('已归档/已驳回的邀约单不可提交审核');
    }

    if (
      invitation.currentStatus !== InvitationStatus.DRAFT &&
      invitation.currentStatus !== InvitationStatus.PENDING_SUBMIT &&
      invitation.currentStatus !== InvitationStatus.RETURNED_FOR_CORRECTION &&
      invitation.currentStatus !== InvitationStatus.MATERIALS_MISSING
    ) {
      throw new BadRequestException(
        `当前状态[${invitation.currentStatus}]无法提交审核`,
      );
    }

    if (
      invitation.registrarId !== operator.id &&
      invitation.createdById !== operator.id
    ) {
      throw new ForbiddenException('仅可提交自己负责的邀约单');
    }

    const requiredErrors: string[] = [];
    if (!invitation.mediaName || invitation.mediaName.trim() === '') {
      requiredErrors.push('媒体名称必填');
    }
    if (!invitation.reporterName || invitation.reporterName.trim() === '') {
      requiredErrors.push('记者姓名必填');
    }
    if (!invitation.interviewDate || invitation.interviewDate.trim() === '') {
      requiredErrors.push('采访日期必填');
    }
    if (requiredErrors.length > 0) {
      throw new BadRequestException(
        `提交审核前请补齐必填项: ${requiredErrors.join('、')}`,
      );
    }

    invitation.currentStatus = InvitationStatus.PENDING_REVIEW;
    invitation.registrarNote = remark || invitation.registrarNote;
    if (!invitation.registrarId) {
      invitation.registrarId = operator.id;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(ProcessingRecord, {
        action: ProcessingAction.SUBMIT,
        fromStage,
        toStage: fromStage,
        fromStatus,
        toStatus: InvitationStatus.PENDING_REVIEW,
        invitationId: id,
        operatorId: operator.id,
        remark: remark || '提交主管审核',
      } as any);
      await manager.save(AuditLog, {
        action: AuditAction.STATUS_CHANGED,
        invitationId: id,
        userId: operator.id,
        detail: `[登记员提交] 状态: ${fromStatus} -> PENDING_REVIEW`,
        oldValue: fromStatus,
        newValue: InvitationStatus.PENDING_REVIEW,
      } as any);

      const pendingExceptions = await manager.find(ExceptionReason, {
        where: { invitationId: id, resolved: false },
      });
      for (const pe of pendingExceptions) {
        if (
          pe.category === ExceptionCategory.MATERIAL_MISSING ||
          pe.category === ExceptionCategory.DATA_ERROR
        ) {
          pe.resolved = true;
          pe.resolvedAt = new Date().toISOString();
          pe.resolution = '登记员重新提交审核，视为已补正';
          await manager.save(pe);
        }
      }
    });

    return this.findOne(id);
  }

  async processInvitation(
    id: string,
    operator: User,
    action:
      | 'approve'
      | 'return'
      | 'progress'
      | 'finalize'
      | 'mark_missing'
      | 'mark_timeout'
      | 'mark_conflict',
    remark?: string,
  ) {
    if (operator.role !== UserRole.INVITATION_SUPERVISOR) {
      throw new ForbiddenException('只有媒体邀约审核主管可以办理');
    }
    const invitation = await this.findOne(id, operator);
    const fromStatus = invitation.currentStatus;
    const fromStage = invitation.currentStage;

    const finalStatuses = [
      InvitationStatus.ARCHIVED,
      InvitationStatus.REJECTED,
    ];
    if (finalStatuses.includes(invitation.currentStatus)) {
      throw new BadRequestException('已归档/已驳回的邀约单不可办理');
    }

    const allowedInitial = [
      InvitationStatus.PENDING_REVIEW,
      InvitationStatus.IN_PROGRESS,
      InvitationStatus.MATERIALS_MISSING,
      InvitationStatus.TIMEOUT,
      InvitationStatus.STATUS_CONFLICT,
      InvitationStatus.RETURNED_FOR_CORRECTION,
    ];
    if (!allowedInitial.includes(invitation.currentStatus)) {
      throw new BadRequestException('当前状态无法执行该操作');
    }

    let newStatus: InvitationStatus = invitation.currentStatus;
    let newStage: InvitationStage = invitation.currentStage;
    let procAction: ProcessingAction;
    let exceptionInfo: {
      category: ExceptionCategory;
      title: string;
      description: string;
    } | null = null;

    switch (action) {
      case 'approve':
        if (invitation.currentStage === InvitationStage.MEDIA_INVITATION) {
          newStage = InvitationStage.GUEST_CONFIRMATION;
          newStatus = InvitationStatus.IN_PROGRESS;
          procAction = ProcessingAction.REVIEW;
        } else if (
          invitation.currentStage === InvitationStage.GUEST_CONFIRMATION
        ) {
          newStage = InvitationStage.INVITATION_REGISTRATION;
          newStatus = InvitationStatus.IN_PROGRESS;
          procAction = ProcessingAction.REVIEW;
        } else {
          newStatus = InvitationStatus.PENDING_FINAL_REVIEW;
          procAction = ProcessingAction.SUBMIT_FINAL;
        }
        break;
      case 'return':
        newStatus = InvitationStatus.RETURNED_FOR_CORRECTION;
        procAction = ProcessingAction.RETURN;
        exceptionInfo = {
          category: ExceptionCategory.DATA_ERROR,
          title: '主管退回补正',
          description:
            remark ||
            '审核过程中发现登记信息有误，请登记员核对并补正后重新提交',
        };
        break;
      case 'progress':
        newStatus = InvitationStatus.IN_PROGRESS;
        procAction = ProcessingAction.PROCESS;
        break;
      case 'finalize':
        newStatus = InvitationStatus.PENDING_FINAL_REVIEW;
        procAction = ProcessingAction.SUBMIT_FINAL;
        break;
      case 'mark_missing':
        newStatus = InvitationStatus.MATERIALS_MISSING;
        procAction = ProcessingAction.SUPPLEMENT;
        exceptionInfo = {
          category: ExceptionCategory.MATERIAL_MISSING,
          title: '主管标记：材料缺失',
          description:
            remark ||
            '办理过程中发现材料不齐全，需要登记员补齐相关附件或字段',
        };
        break;
      case 'mark_timeout':
        newStatus = InvitationStatus.TIMEOUT;
        procAction = ProcessingAction.MARK_TIMEOUT;
        exceptionInfo = {
          category: ExceptionCategory.TIMEOUT,
          title: '主管标记：超时未完成',
          description:
            remark || '超过预约截止时间仍未完成办理，请登记员说明原因',
        };
        break;
      case 'mark_conflict':
        newStatus = InvitationStatus.STATUS_CONFLICT;
        procAction = ProcessingAction.MARK_CONFLICT;
        exceptionInfo = {
          category: ExceptionCategory.STATUS_CONFLICT,
          title: '主管标记：状态数据冲突',
          description:
            remark ||
            '线下台账与系统登记数据不一致，请三方核实并提供凭证',
        };
        break;
    }

    invitation.currentStage = newStage;
    invitation.currentStatus = newStatus;
    invitation.supervisorId = operator.id;
    invitation.supervisorNote = remark || invitation.supervisorNote;
    if (exceptionInfo && !invitation.exceptionNote) {
      invitation.exceptionNote = exceptionInfo.description;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(ProcessingRecord, {
        action: procAction,
        fromStage,
        toStage: newStage,
        fromStatus,
        toStatus: newStatus,
        invitationId: id,
        operatorId: operator.id,
        remark: remark || (action === 'return' ? '主管退回登记员补正' : `执行${action}操作`),
      } as any);
      await manager.save(AuditLog, {
        action: AuditAction.STATUS_CHANGED,
        invitationId: id,
        userId: operator.id,
        detail: action === 'return'
          ? `[主管退回补正] 状态变更: ${fromStatus} -> ${newStatus}，退回登记员补正`
          : `[主管办理] 状态变更: ${fromStatus} -> ${newStatus}, 阶段: ${fromStage} -> ${newStage}`,
        oldValue: `${fromStage}|${fromStatus}`,
        newValue: `${newStage}|${newStatus}`,
      } as any);

      if (exceptionInfo) {
        await manager.save(ExceptionReason, {
          category: exceptionInfo.category,
          title: exceptionInfo.title,
          description: exceptionInfo.description,
          invitationId: id,
          reportedById: operator.id,
          resolved: false,
        } as any);
        await manager.save(AuditLog, {
          action: AuditAction.EXCEPTION_REPORTED,
          invitationId: id,
          userId: operator.id,
          detail: `主管标记异常: ${exceptionInfo.title}`,
          newValue: JSON.stringify(exceptionInfo),
        } as any);
      }

      if (action === 'approve' || action === 'progress' || action === 'finalize') {
        const unresolved = await manager.find(ExceptionReason, {
          where: { invitationId: id, resolved: false },
        });
        for (const ue of unresolved) {
          if (
            ue.category === ExceptionCategory.MATERIAL_MISSING ||
            ue.category === ExceptionCategory.DATA_ERROR
          ) {
            ue.resolved = true;
            ue.resolvedAt = new Date().toISOString();
            ue.resolution = `主管执行[${action}]，异常视为已处理`;
            await manager.save(ue);
          }
        }
      }
    });

    return this.findOne(id);
  }

  async reviewArchive(
    id: string,
    operator: User,
    action: 'archive' | 'reject' | 'return',
    remark?: string,
  ) {
    if (operator.role !== UserRole.REVIEW_LEADER) {
      throw new ForbiddenException('只有复核负责人可以复核归档');
    }
    const invitation = await this.findOne(id, operator);
    const fromStatus = invitation.currentStatus;
    const fromStage = invitation.currentStage;

    const finalStatuses = [
      InvitationStatus.ARCHIVED,
      InvitationStatus.REJECTED,
    ];
    if (finalStatuses.includes(invitation.currentStatus)) {
      throw new BadRequestException('已归档/已驳回的邀约单不可再次复核');
    }

    if (invitation.currentStatus !== InvitationStatus.PENDING_FINAL_REVIEW) {
      throw new BadRequestException('仅待复核状态可执行复核归档操作');
    }

    let newStatus: InvitationStatus;
    let procAction: ProcessingAction;
    let resolveAll = false;
    let createException: { category: ExceptionCategory; title: string; description: string } | null = null;

    switch (action) {
      case 'archive':
        newStatus = InvitationStatus.ARCHIVED;
        procAction = ProcessingAction.ARCHIVE;
        resolveAll = true;
        break;
      case 'reject':
        newStatus = InvitationStatus.REJECTED;
        procAction = ProcessingAction.REJECT;
        resolveAll = true;
        createException = {
          category: ExceptionCategory.OTHER,
          title: '终审驳回',
          description: remark || '复核负责人驳回该邀约单（终态）',
        };
        break;
      case 'return':
        newStatus = InvitationStatus.RETURNED_FOR_CORRECTION;
        procAction = ProcessingAction.RETURN;
        createException = {
          category: ExceptionCategory.DATA_ERROR,
          title: '复核退回补正',
          description:
            remark ||
            '复核过程中发现登记信息有误，请主管核实后退回登记员补正',
        };
        break;
    }

    invitation.currentStatus = newStatus;
    invitation.reviewerId = operator.id;
    invitation.reviewerNote = remark || invitation.reviewerNote;

    const actionLabels: Record<string, string> = {
      archive: '复核通过并归档',
      reject: '终审驳回',
      return: '复核退回主管补正',
    };
    const actionLabel = actionLabels[action] || action;

    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(ProcessingRecord, {
        action: procAction,
        fromStage,
        toStage: fromStage,
        fromStatus,
        toStatus: newStatus,
        invitationId: id,
        operatorId: operator.id,
        remark: remark || actionLabel,
      } as any);
      await manager.save(AuditLog, {
        action: AuditAction.STATUS_CHANGED,
        invitationId: id,
        userId: operator.id,
        detail: `[${actionLabel}] 状态: ${fromStatus} -> ${newStatus}`,
        oldValue: fromStatus,
        newValue: newStatus,
      } as any);

      if (createException) {
        const isReturnAction = action === 'return';
        await manager.save(ExceptionReason, {
          category: createException.category,
          title: createException.title,
          description: createException.description,
          invitationId: id,
          reportedById: operator.id,
          resolved: isReturnAction ? false : true,
          resolvedAt: isReturnAction ? undefined : new Date().toISOString(),
          resolution: isReturnAction
            ? '退回补正中，待相关角色补正后重新提交'
            : action === 'reject'
            ? '复核驳回，终审处理'
            : '归档时终审处理',
        } as any);
        await manager.save(AuditLog, {
          action: AuditAction.EXCEPTION_REPORTED,
          invitationId: id,
          userId: operator.id,
          detail: `[${actionLabel}] 记录异常: ${createException.title}`,
          newValue: JSON.stringify(createException),
        } as any);
      }

      if (resolveAll) {
        const allUnresolved = await manager.find(ExceptionReason, {
          where: { invitationId: id, resolved: false },
        });
        for (const ue of allUnresolved) {
          ue.resolved = true;
          ue.resolvedAt = new Date().toISOString();
          ue.resolution = `复核${action === 'archive' ? '归档' : '驳回'}时终审处理，异常自动关闭`;
          await manager.save(ue);
        }
        if (allUnresolved.length > 0) {
          await manager.save(AuditLog, {
            action: AuditAction.EXCEPTION_RESOLVED,
            invitationId: id,
            userId: operator.id,
            detail: `[${actionLabel}] 批量解决 ${allUnresolved.length} 条未处理异常`,
            newValue: `resolved=${allUnresolved.map((e) => e.id).join(',')}`,
          } as any);
        }
      }
    });

    return this.findOne(id);
  }

  async supplementEvidence(
    id: string,
    operator: User,
    evidence: string,
    exception?: string,
  ) {
    const invitation = await this.findOne(id, operator);

    const finalStatuses = [
      InvitationStatus.ARCHIVED,
      InvitationStatus.REJECTED,
    ];
    if (finalStatuses.includes(invitation.currentStatus)) {
      throw new ForbiddenException('已归档/已驳回的邀约单不可补充证据');
    }

    const canEditRoles = [
      UserRole.INVITATION_REGISTRAR,
      UserRole.INVITATION_SUPERVISOR,
      UserRole.REVIEW_LEADER,
    ];
    if (!canEditRoles.includes(operator.role)) {
      throw new ForbiddenException(
        '客户经理不可编辑证据，请联系登记员/主管/复核负责人操作',
      );
    }

    if (
      operator.role === UserRole.INVITATION_REGISTRAR &&
      invitation.registrarId !== operator.id &&
      invitation.createdById !== operator.id
    ) {
      throw new ForbiddenException('仅可编辑自己负责的邀约单');
    }

    const oldEvidence = invitation.evidenceNote || '';
    const oldException = invitation.exceptionNote || '';

    invitation.evidenceNote = evidence;
    if (exception !== undefined) {
      invitation.exceptionNote = exception;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(ProcessingRecord, {
        action: ProcessingAction.UPDATE_EVIDENCE,
        fromStage: invitation.currentStage,
        toStage: invitation.currentStage,
        fromStatus: invitation.currentStatus,
        toStatus: invitation.currentStatus,
        invitationId: id,
        operatorId: operator.id,
        remark: `[${operator.role}]证据补齐: ${evidence.substring(0, 100)}`,
      } as any);
      await manager.save(AuditLog, {
        action: AuditAction.EVIDENCE_UPDATED,
        invitationId: id,
        userId: operator.id,
        detail: `[${operator.role}]更新证据或异常说明`,
        oldValue: JSON.stringify({ evidence: oldEvidence, exception: oldException }),
        newValue: JSON.stringify({ evidence, exception: exception || oldException }),
      } as any);
    });

    return this.findOne(id);
  }

  async getAuditTrail(id: string) {
    const records = await this.processingRecordRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.operator', 'operator')
      .where('r.invitationId = :id', { id })
      .orderBy('r.createdAt', 'DESC')
      .getMany();

    const audits = await this.auditLogRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.user', 'user')
      .where('a.invitationId = :id', { id })
      .orderBy('a.createdAt', 'DESC')
      .getMany();

    const exceptions = await this.exceptionRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.reportedBy', 'reportedBy')
      .where('e.invitationId = :id', { id })
      .orderBy('e.createdAt', 'DESC')
      .getMany();

    return {
      processingRecords: records,
      auditLogs: audits,
      exceptionReasons: exceptions,
    };
  }

  async findDuplicates(mediaName: string, reporterName?: string, interviewDate?: string) {
    const qb = this.invitationRepo.createQueryBuilder('inv');
    qb.where('inv.mediaName = :mediaName', { mediaName });
    if (reporterName) qb.andWhere('inv.reporterName = :reporterName', { reporterName });
    if (interviewDate) qb.andWhere('inv.interviewDate = :interviewDate', { interviewDate });
    return qb.getMany();
  }
}

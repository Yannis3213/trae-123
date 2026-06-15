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
import { ProcessingRecord, ProcessingAction } from '../entities/processing-record.entity';
import { AuditLog, AuditAction } from '../entities/audit-log.entity';
import { Attachment } from '../entities/attachment.entity';
import { ExceptionReason } from '../entities/exception-reason.entity';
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

    if (operator.role === UserRole.INVITATION_REGISTRAR) {
      qb.andWhere('inv.registrarId = :rid OR inv.createdById = :rid', {
        rid: operator.id,
      });
    }
    if (operator.role === UserRole.INVITATION_SUPERVISOR) {
      qb.andWhere(
        'inv.currentStatus IN (:...statuses) OR inv.supervisorId = :sid',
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
    }
    if (operator.role === UserRole.REVIEW_LEADER) {
      qb.andWhere(
        'inv.currentStatus = :status OR inv.reviewerId = :rid',
        {
          status: InvitationStatus.PENDING_FINAL_REVIEW,
          rid: operator.id,
        },
      );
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

  async findOne(id: string) {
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
    return invitation;
  }

  async update(id: string, dto: UpdateInvitationDto, operator: User) {
    const invitation = await this.findOne(id);
    const oldValue = JSON.stringify(invitation);

    const editableStatuses = [
      InvitationStatus.DRAFT,
      InvitationStatus.PENDING_SUBMIT,
      InvitationStatus.RETURNED_FOR_CORRECTION,
      InvitationStatus.MATERIALS_MISSING,
    ];

    if (
      operator.role === UserRole.INVITATION_REGISTRAR &&
      !editableStatuses.includes(invitation.currentStatus)
    ) {
      throw new ForbiddenException('当前状态下登记员无法修改邀约单');
    }

    Object.assign(invitation, dto);
    await this.dataSource.transaction(async (manager) => {
      await manager.save(invitation);
      await manager.save(AuditLog, {
        action: AuditAction.UPDATED,
        invitationId: id,
        userId: operator.id,
        detail: '更新邀约单信息',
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
    const invitation = await this.findOne(id);
    const fromStatus = invitation.currentStatus;
    const fromStage = invitation.currentStage;

    if (
      invitation.currentStatus !== InvitationStatus.DRAFT &&
      invitation.currentStatus !== InvitationStatus.PENDING_SUBMIT &&
      invitation.currentStatus !== InvitationStatus.RETURNED_FOR_CORRECTION
    ) {
      throw new BadRequestException('当前状态无法提交审核');
    }

    invitation.currentStatus = InvitationStatus.PENDING_REVIEW;
    invitation.registrarNote = remark || invitation.registrarNote;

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
      });
      await manager.save(AuditLog, {
        action: AuditAction.STATUS_CHANGED,
        invitationId: id,
        userId: operator.id,
        detail: `状态变更: ${fromStatus} -> PENDING_REVIEW`,
        oldValue: fromStatus,
        newValue: InvitationStatus.PENDING_REVIEW,
      });
    });

    return this.findOne(id);
  }

  async processInvitation(
    id: string,
    operator: User,
    action: 'approve' | 'return' | 'progress' | 'finalize' | 'mark_missing' | 'mark_timeout' | 'mark_conflict',
    remark?: string,
  ) {
    if (operator.role !== UserRole.INVITATION_SUPERVISOR) {
      throw new ForbiddenException('只有媒体邀约审核主管可以办理');
    }
    const invitation = await this.findOne(id);
    const fromStatus = invitation.currentStatus;
    const fromStage = invitation.currentStage;

    const allowedInitial = [
      InvitationStatus.PENDING_REVIEW,
      InvitationStatus.IN_PROGRESS,
      InvitationStatus.MATERIALS_MISSING,
      InvitationStatus.TIMEOUT,
      InvitationStatus.STATUS_CONFLICT,
    ];
    if (!allowedInitial.includes(invitation.currentStatus)) {
      throw new BadRequestException('当前状态无法执行该操作');
    }

    let newStatus: InvitationStatus = invitation.currentStatus;
    let newStage: InvitationStage = invitation.currentStage;
    let procAction: ProcessingAction;

    switch (action) {
      case 'approve':
        if (invitation.currentStage === InvitationStage.MEDIA_INVITATION) {
          newStage = InvitationStage.GUEST_CONFIRMATION;
          newStatus = InvitationStatus.IN_PROGRESS;
          procAction = ProcessingAction.REVIEW;
        } else if (invitation.currentStage === InvitationStage.GUEST_CONFIRMATION) {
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
        break;
      case 'mark_timeout':
        newStatus = InvitationStatus.TIMEOUT;
        procAction = ProcessingAction.MARK_TIMEOUT;
        break;
      case 'mark_conflict':
        newStatus = InvitationStatus.STATUS_CONFLICT;
        procAction = ProcessingAction.MARK_CONFLICT;
        break;
    }

    invitation.currentStage = newStage;
    invitation.currentStatus = newStatus;
    invitation.supervisorId = operator.id;
    invitation.supervisorNote = remark || invitation.supervisorNote;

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
        remark: remark || `执行${action}操作`,
      });
      await manager.save(AuditLog, {
        action: AuditAction.STATUS_CHANGED,
        invitationId: id,
        userId: operator.id,
        detail: `状态变更: ${fromStatus} -> ${newStatus}, 阶段: ${fromStage} -> ${newStage}`,
        oldValue: `${fromStage}|${fromStatus}`,
        newValue: `${newStage}|${newStatus}`,
      });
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
    const invitation = await this.findOne(id);
    const fromStatus = invitation.currentStatus;
    const fromStage = invitation.currentStage;

    if (
      invitation.currentStatus !== InvitationStatus.PENDING_FINAL_REVIEW &&
      invitation.currentStatus !== InvitationStatus.ARCHIVED &&
      invitation.currentStatus !== InvitationStatus.REJECTED
    ) {
      throw new BadRequestException('当前状态无法执行复核归档操作');
    }

    let newStatus: InvitationStatus;
    let procAction: ProcessingAction;

    switch (action) {
      case 'archive':
        newStatus = InvitationStatus.ARCHIVED;
        procAction = ProcessingAction.ARCHIVE;
        break;
      case 'reject':
        newStatus = InvitationStatus.REJECTED;
        procAction = ProcessingAction.REJECT;
        break;
      case 'return':
        newStatus = InvitationStatus.RETURNED_FOR_CORRECTION;
        procAction = ProcessingAction.RETURN;
        break;
    }

    invitation.currentStatus = newStatus;
    invitation.reviewerId = operator.id;
    invitation.reviewerNote = remark || invitation.reviewerNote;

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
        remark: remark || `执行${action}操作`,
      });
      await manager.save(AuditLog, {
        action: AuditAction.STATUS_CHANGED,
        invitationId: id,
        userId: operator.id,
        detail: `复核操作: ${fromStatus} -> ${newStatus}`,
        oldValue: fromStatus,
        newValue: newStatus,
      });
    });

    return this.findOne(id);
  }

  async supplementEvidence(
    id: string,
    operator: User,
    evidence: string,
    exception?: string,
  ) {
    const invitation = await this.findOne(id);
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
        remark: `证据补齐: ${evidence.substring(0, 100)}`,
      });
      await manager.save(AuditLog, {
        action: AuditAction.EVIDENCE_UPDATED,
        invitationId: id,
        userId: operator.id,
        detail: '更新证据或异常说明',
        oldValue: JSON.stringify({ evidence: oldEvidence, exception: oldException }),
        newValue: JSON.stringify({ evidence, exception: exception || oldException }),
      });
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

    return { processingRecords: records, auditLogs: audits };
  }

  async findDuplicates(mediaName: string, reporterName?: string, interviewDate?: string) {
    const qb = this.invitationRepo.createQueryBuilder('inv');
    qb.where('inv.mediaName = :mediaName', { mediaName });
    if (reporterName) qb.andWhere('inv.reporterName = :reporterName', { reporterName });
    if (interviewDate) qb.andWhere('inv.interviewDate = :interviewDate', { interviewDate });
    return qb.getMany();
  }
}

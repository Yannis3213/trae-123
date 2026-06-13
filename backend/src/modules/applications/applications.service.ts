import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Like, In, Between } from 'typeorm';
import {
  MakeUpApplication,
  ApplicationStatus,
  ApplicationPriority,
} from '../../database/entities/makeup-application.entity';
import { Attachment } from '../../database/entities/attachment.entity';
import { ProcessRecord } from '../../database/entities/process-record.entity';
import { AuditLog } from '../../database/entities/audit-log.entity';
import {
  ExceptionRecord,
  ExceptionCategory,
} from '../../database/entities/exception-record.entity';
import { User, UserRole } from '../../database/entities/user.entity';
import { CreateApplicationDto } from './dto/create-application.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';
import { QueryApplicationsDto } from './dto/query-applications.dto';
import { ChangeStatusDto } from './dto/change-status.dto';

export class BusinessValidationException extends HttpException {
  category: string;
  constructor(message: string, category: string) {
    super(
      { message, category, error: 'Business Validation Error' },
      HttpStatus.BAD_REQUEST,
    );
    this.category = category;
  }
}

const STATUS_FLOW_MAP: Record<ApplicationStatus, ApplicationStatus> = {
  [ApplicationStatus.PENDING_SUBMIT]: ApplicationStatus.PENDING_ACCEPT,
  [ApplicationStatus.PENDING_ACCEPT]: ApplicationStatus.ACCEPTED,
  [ApplicationStatus.ACCEPTED]: ApplicationStatus.VERIFIED,
  [ApplicationStatus.VERIFIED]: ApplicationStatus.ARCHIVED,
  [ApplicationStatus.ARCHIVED]: null,
  [ApplicationStatus.REJECTED]: null,
  [ApplicationStatus.RETURNED]: null,
};

const RETURN_BACK_MAP: Record<ApplicationStatus, ApplicationStatus> = {
  [ApplicationStatus.PENDING_ACCEPT]: ApplicationStatus.PENDING_SUBMIT,
  [ApplicationStatus.ACCEPTED]: ApplicationStatus.PENDING_ACCEPT,
  [ApplicationStatus.VERIFIED]: ApplicationStatus.ACCEPTED,
  [ApplicationStatus.ARCHIVED]: ApplicationStatus.VERIFIED,
  [ApplicationStatus.PENDING_SUBMIT]: null,
  [ApplicationStatus.REJECTED]: null,
  [ApplicationStatus.RETURNED]: null,
};

const RESUBMIT_FROM_RETURNED_MAP: Record<ApplicationStatus, ApplicationStatus> = {
  [ApplicationStatus.PENDING_SUBMIT]: ApplicationStatus.PENDING_ACCEPT,
  [ApplicationStatus.PENDING_ACCEPT]: ApplicationStatus.ACCEPTED,
  [ApplicationStatus.ACCEPTED]: ApplicationStatus.VERIFIED,
  [ApplicationStatus.VERIFIED]: ApplicationStatus.VERIFIED,
  [ApplicationStatus.ARCHIVED]: ApplicationStatus.ARCHIVED,
  [ApplicationStatus.REJECTED]: ApplicationStatus.REJECTED,
  [ApplicationStatus.RETURNED]: ApplicationStatus.RETURNED,
};

@Injectable()
export class ApplicationsService {
  constructor(
    @InjectRepository(MakeUpApplication)
    private applicationsRepository: Repository<MakeUpApplication>,
    @InjectRepository(Attachment)
    private attachmentsRepository: Repository<Attachment>,
    @InjectRepository(ProcessRecord)
    private processRecordsRepository: Repository<ProcessRecord>,
    @InjectRepository(AuditLog)
    private auditLogsRepository: Repository<AuditLog>,
    @InjectRepository(ExceptionRecord)
    private exceptionRecordsRepository: Repository<ExceptionRecord>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {}

  private generateCode(): string {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.floor(1000 + Math.random() * 9000);
    return `BK${dateStr}${random}`;
  }

  private async getUserRole(userId: number): Promise<UserRole> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new BusinessValidationException(
        `操作人不存在: ${userId}`,
        ExceptionCategory.PERMISSION,
      );
    }
    return user.role;
  }

  private isDeadlineOverdue(deadline: string): boolean {
    if (!deadline) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadlineDate = new Date(deadline);
    deadlineDate.setHours(0, 0, 0, 0);
    return deadlineDate < today;
  }

  private getDaysOverdue(deadline: string): number {
    if (!deadline) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadlineDate = new Date(deadline);
    deadlineDate.setHours(0, 0, 0, 0);
    const diffMs = today.getTime() - deadlineDate.getTime();
    return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  }

  private classifyReturnReason(reason: string): ExceptionCategory {
    const r = (reason || '').toLowerCase();
    if (r.includes('材料') || r.includes('证据') || r.includes('附件') || r.includes('凭证') || r.includes('证明')) {
      return ExceptionCategory.MATERIAL;
    }
    if (r.includes('权限') || r.includes('角色') || r.includes('无权')) {
      return ExceptionCategory.PERMISSION;
    }
    if (r.includes('时间') || r.includes('逾期') || r.includes('截止') || r.includes('期限')) {
      return ExceptionCategory.TIME;
    }
    if (r.includes('状态') || r.includes('流程') || r.includes('退回')) {
      return ExceptionCategory.STATUS;
    }
    return ExceptionCategory.STATUS;
  }

  async create(createApplicationDto: CreateApplicationDto) {
    const code = this.generateCode();

    const application = this.applicationsRepository.create({
      ...createApplicationDto,
      code,
      status: ApplicationStatus.PENDING_SUBMIT,
      version: 1,
    });

    const saved = await this.applicationsRepository.save(application);

    await this.processRecordsRepository.save({
      applicationId: saved.id,
      operatorId: createApplicationDto.creatorId || 0,
      action: 'CREATE',
      fromStatus: null,
      toStatus: ApplicationStatus.PENDING_SUBMIT,
      remark: '创建补课申请',
    });

    await this.auditLogsRepository.save({
      applicationId: saved.id,
      operatorId: createApplicationDto.creatorId || 0,
      action: 'CREATE_APPLICATION',
      detail: `创建补课申请: ${saved.code}`,
    });

    return saved;
  }

  async findAll(query: QueryApplicationsDto) {
    const where: FindOptionsWhere<MakeUpApplication> = {};

    if (query.status) {
      where.status = query.status;
    }
    if (query.priority) {
      where.priority = query.priority;
    }
    if (query.grade) {
      where.grade = Like(`%${query.grade}%`);
    }
    if (query.studentName) {
      where.studentName = Like(`%${query.studentName}%`);
    }
    if (query.courseType) {
      where.courseType = Like(`%${query.courseType}%`);
    }
    if (query.creatorId) {
      where.creatorId = query.creatorId;
    }
    if (query.assigneeId) {
      where.assigneeId = query.assigneeId;
    }
    if (query.verifierId) {
      where.verifierId = query.verifierId;
    }

    const page = query.page || 1;
    const pageSize = query.pageSize || 10;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.applicationsRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['creator', 'assignee', 'verifier', 'attachments'],
    });

    return {
      list,
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: number) {
    const application = await this.applicationsRepository.findOne({
      where: { id },
      relations: [
        'creator',
        'assignee',
        'verifier',
        'attachments',
        'processRecords',
        'processRecords.operator',
        'auditLogs',
        'auditLogs.operator',
        'exceptionRecords',
      ],
    });

    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    return application;
  }

  async update(id: number, updateApplicationDto: UpdateApplicationDto) {
    const application = await this.applicationsRepository.findOne({
      where: { id },
    });
    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    const updated = {
      ...application,
      ...updateApplicationDto,
      version: application.version + 1,
    };

    const saved = await this.applicationsRepository.save(updated);

    await this.auditLogsRepository.save({
      applicationId: id,
      operatorId: updateApplicationDto.creatorId || application.creatorId || 0,
      action: 'UPDATE_APPLICATION',
      detail: `更新补课申请: ${saved.code}`,
    });

    return saved;
  }

  async remove(id: number, operatorId: number) {
    const application = await this.applicationsRepository.findOne({
      where: { id },
    });
    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    await this.applicationsRepository.softDelete(id);

    await this.auditLogsRepository.save({
      applicationId: id,
      operatorId,
      action: 'DELETE_APPLICATION',
      detail: `删除补课申请: ${application.code}`,
    });

    return { message: '删除成功' };
  }

  async changeStatus(id: number, changeStatusDto: ChangeStatusDto) {
    const application = await this.applicationsRepository.findOne({
      where: { id },
    });
    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    const { operatorId, status: toStatus, version } = changeStatusDto;
    const fromStatus = application.status;

    if (application.version !== version) {
      throw new BusinessValidationException(
        '版本冲突，当前数据已被他人修改，请刷新后重试',
        ExceptionCategory.STATUS,
      );
    }

    if (fromStatus === ApplicationStatus.ARCHIVED) {
      throw new BusinessValidationException(
        '已归档状态不可变更',
        ExceptionCategory.STATUS,
      );
    }
    if (fromStatus === ApplicationStatus.REJECTED) {
      throw new BusinessValidationException(
        '已驳回状态不可变更',
        ExceptionCategory.STATUS,
      );
    }

    const operatorRole = await this.getUserRole(operatorId);

    if (toStatus === ApplicationStatus.RETURNED) {
      return this.handleReturn(application, changeStatusDto, operatorRole);
    }

    if (toStatus === ApplicationStatus.REJECTED) {
      return this.handleReject(application, changeStatusDto, operatorRole);
    }

    const expectedNext = STATUS_FLOW_MAP[fromStatus];
    if (toStatus !== expectedNext) {
      throw new BusinessValidationException(
        `非法状态流转：不允许从 ${fromStatus} 跳转到 ${toStatus}，正确的下一状态应为 ${expectedNext || '无'}`,
        ExceptionCategory.STATUS,
      );
    }

    switch (toStatus) {
      case ApplicationStatus.PENDING_ACCEPT:
        await this.validatePendingSubmitToPendingAccept(application, changeStatusDto, operatorRole);
        break;
      case ApplicationStatus.ACCEPTED:
        await this.validatePendingAcceptToAccepted(application, changeStatusDto, operatorRole);
        break;
      case ApplicationStatus.VERIFIED:
        await this.validateAcceptedToVerified(application, changeStatusDto, operatorRole);
        break;
      case ApplicationStatus.ARCHIVED:
        await this.validateVerifiedToArchived(application, changeStatusDto, operatorRole);
        break;
    }

    return this.executeStatusChange(application, changeStatusDto, fromStatus, toStatus);
  }

  private async validatePendingSubmitToPendingAccept(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.TEACHER_AFFAIRS) {
      throw new BusinessValidationException(
        `权限不足：提交申请需要 teacher_affairs 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
      );
    }
    if (application.creatorId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有创建者本人(Id=${application.creatorId})才能提交申请`,
        ExceptionCategory.PERMISSION,
      );
    }

    const materialOk = dto.materialComplete || (application.attachmentRequired && application.hasAttachment);
    const dtoMaterialOk = dto.materialComplete || (application.attachmentRequired && dto.hasAttachment);
    if (!(materialOk || dtoMaterialOk)) {
      throw new BusinessValidationException(
        '材料校验失败：需要材料齐全(materialComplete=true)，或需要附件时已上传附件(attachmentRequired=true 且 hasAttachment=true)',
        ExceptionCategory.MATERIAL,
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
      );
    }
  }

  private async validatePendingAcceptToAccepted(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.CLASS_TEACHER) {
      throw new BusinessValidationException(
        `权限不足：接单需要 class_teacher 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
      );
    }
    if (!application.assigneeId) {
      throw new BusinessValidationException(
        '权限校验失败：该申请尚未指派班主任(assigneeId为空)',
        ExceptionCategory.PERMISSION,
      );
    }
    if (application.assigneeId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有被指派的班主任(Id=${application.assigneeId})才能接单`,
        ExceptionCategory.PERMISSION,
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
      );
    }
  }

  private async validateAcceptedToVerified(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.CLASS_TEACHER) {
      throw new BusinessValidationException(
        `权限不足：核实需要 class_teacher 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
      );
    }
    if (application.assigneeId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有被指派的班主任(Id=${application.assigneeId})才能核实`,
        ExceptionCategory.PERMISSION,
      );
    }

    const hasProof = (dto.leaveProof && dto.leaveProof.trim() !== '') ||
      (dto.makeUpProof && dto.makeUpProof.trim() !== '');
    if (!hasProof) {
      throw new BusinessValidationException(
        '材料校验失败：必须提供请假证明(leaveProof)或补课完成凭证(makeUpProof)',
        ExceptionCategory.MATERIAL,
      );
    }

    if (!dto.parentConfirm) {
      throw new BusinessValidationException(
        '材料校验失败：家长确认(parentConfirm=true)为必填项',
        ExceptionCategory.MATERIAL,
      );
    }

    if (!dto.hoursUsed || dto.hoursUsed <= 0) {
      throw new BusinessValidationException(
        '材料校验失败：课时核销数量(hoursUsed>0)为必填项',
        ExceptionCategory.MATERIAL,
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
      );
    }
  }

  private async validateVerifiedToArchived(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.PRINCIPAL) {
      throw new BusinessValidationException(
        `权限不足：归档需要 principal 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
      );
    }
    if (!application.verifierId) {
      throw new BusinessValidationException(
        '权限校验失败：该申请尚未指派校长(verifierId为空)',
        ExceptionCategory.PERMISSION,
      );
    }
    if (application.verifierId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有被指派的校长(Id=${application.verifierId})才能归档`,
        ExceptionCategory.PERMISSION,
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
      );
    }
  }

  private async handleReturn(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    const fromStatus = application.status;
    const backTo = RETURN_BACK_MAP[fromStatus];

    if (!backTo) {
      throw new BusinessValidationException(
        `状态流转错误：当前状态 ${fromStatus} 无法退回`,
        ExceptionCategory.STATUS,
      );
    }

    if (fromStatus === ApplicationStatus.PENDING_ACCEPT) {
      if (operatorRole !== UserRole.CLASS_TEACHER) {
        throw new BusinessValidationException(
          `权限不足：退回待提交需要 class_teacher 角色，当前角色为 ${operatorRole}`,
          ExceptionCategory.PERMISSION,
        );
      }
    } else if (fromStatus === ApplicationStatus.ACCEPTED) {
      if (operatorRole !== UserRole.CLASS_TEACHER) {
        throw new BusinessValidationException(
          `权限不足：退回待接单需要 class_teacher 角色，当前角色为 ${operatorRole}`,
          ExceptionCategory.PERMISSION,
        );
      }
    } else if (fromStatus === ApplicationStatus.VERIFIED) {
      if (operatorRole !== UserRole.PRINCIPAL) {
        throw new BusinessValidationException(
          `权限不足：退回已接单需要 principal 角色，当前角色为 ${operatorRole}`,
          ExceptionCategory.PERMISSION,
        );
      }
    }

    if (!dto.remark || dto.remark.trim() === '') {
      throw new BusinessValidationException(
        '材料校验失败：退回原因(remark)为必填项',
        ExceptionCategory.MATERIAL,
      );
    }

    const category = this.classifyReturnReason(dto.remark);
    await this.exceptionRecordsRepository.save({
      applicationId: application.id,
      operatorId: dto.operatorId,
      category,
      reason: dto.remark,
      resolved: false,
      createdAt: new Date(),
    });

    return this.executeStatusChange(application, dto, fromStatus, ApplicationStatus.RETURNED, backTo);
  }

  private async handleReject(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.TEACHER_AFFAIRS && operatorRole !== UserRole.PRINCIPAL) {
      throw new BusinessValidationException(
        `权限不足：驳回需要 teacher_affairs 或 principal 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
      );
    }

    if (!dto.remark || dto.remark.trim() === '') {
      throw new BusinessValidationException(
        '材料校验失败：驳回原因(remark)为必填项',
        ExceptionCategory.MATERIAL,
      );
    }

    const category = this.classifyReturnReason(dto.remark);
    await this.exceptionRecordsRepository.save({
      applicationId: application.id,
      operatorId: dto.operatorId,
      category,
      reason: dto.remark,
      resolved: false,
      createdAt: new Date(),
    });

    return this.executeStatusChange(application, dto, application.status, ApplicationStatus.REJECTED);
  }

  private async executeStatusChange(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    fromStatus: ApplicationStatus,
    toStatus: ApplicationStatus,
    returnBackTo?: ApplicationStatus,
  ) {
    application.status = toStatus;
    application.version = application.version + 1;

    if (dto.assigneeId !== undefined) {
      application.assigneeId = dto.assigneeId;
    }
    if (dto.verifierId !== undefined) {
      application.verifierId = dto.verifierId;
    }
    if (dto.materialComplete !== undefined) {
      application.materialComplete = dto.materialComplete;
    }
    if (dto.hasAttachment !== undefined) {
      application.hasAttachment = dto.hasAttachment;
    }

    const saved = await this.applicationsRepository.save(application);

    const extraData: Record<string, any> = {};
    if (dto.hoursUsed !== undefined && dto.hoursUsed !== null) {
      extraData.hoursUsed = dto.hoursUsed;
      extraData.hoursDeducted = dto.hoursUsed;
    }
    if (dto.parentConfirm !== undefined) {
      extraData.parentConfirm = dto.parentConfirm;
    }
    if (dto.leaveProof) {
      extraData.leaveProof = dto.leaveProof;
    }
    if (dto.makeUpProof) {
      extraData.makeUpProof = dto.makeUpProof;
    }
    if (returnBackTo) {
      extraData.returnBackTo = returnBackTo;
    }

    let evidence = dto.evidence || '';
    const proofs = [];
    if (dto.leaveProof) proofs.push(`请假证明: ${dto.leaveProof}`);
    if (dto.makeUpProof) proofs.push(`补课凭证: ${dto.makeUpProof}`);
    if (proofs.length > 0 && !evidence) {
      evidence = proofs.join('; ');
    }

    await this.processRecordsRepository.save({
      applicationId: application.id,
      operatorId: dto.operatorId,
      action: dto.action || 'STATUS_CHANGE',
      fromStatus,
      toStatus,
      remark: dto.remark,
      evidence,
      extraData: Object.keys(extraData).length > 0 ? extraData : null,
    });

    await this.auditLogsRepository.save({
      applicationId: application.id,
      operatorId: dto.operatorId,
      action: 'STATUS_CHANGE',
      detail: `状态变更: ${fromStatus} -> ${toStatus}${dto.remark ? '，备注: ' + dto.remark : ''}${dto.hoursUsed ? `，课时核销: ${dto.hoursUsed}` : ''}`,
    });

    return saved;
  }

  async batchProcess(
    idList: number[],
    dto: ChangeStatusDto,
  ) {
    const success: Array<{ id: number; code: string; message: string }> = [];
    const failed: Array<{ id: number; code: string; errorCategory: string; errorMessage: string }> = [];

    for (const id of idList) {
      try {
        const result = await this.changeStatus(id, dto);
        success.push({
          id,
          code: 'SUCCESS',
          message: `申请 ${result.code} 状态变更成功`,
        });
      } catch (error) {
        let errorCategory = ExceptionCategory.STATUS;
        let errorMessage = '未知错误';

        if (error instanceof BusinessValidationException) {
          errorCategory = error.category as ExceptionCategory;
          errorMessage = error.message;
        } else if (error instanceof NotFoundException) {
          errorCategory = ExceptionCategory.STATUS;
          errorMessage = error.message;
        } else if (error instanceof ConflictException) {
          errorCategory = ExceptionCategory.STATUS;
          errorMessage = error.message;
        } else if (error instanceof ForbiddenException) {
          errorCategory = ExceptionCategory.PERMISSION;
          errorMessage = error.message;
        } else if (error instanceof HttpException) {
          const resp = error.getResponse() as any;
          if (typeof resp === 'object' && resp.category) {
            errorCategory = resp.category;
          }
          if (typeof resp === 'object' && resp.message) {
            errorMessage = Array.isArray(resp.message) ? resp.message.join(', ') : resp.message;
          } else if (typeof resp === 'string') {
            errorMessage = resp;
          }
        } else if (error instanceof Error) {
          errorMessage = error.message;
        }

        failed.push({
          id,
          code: 'FAILED',
          errorCategory,
          errorMessage,
        });
      }
    }

    return { success, failed };
  }

  async batchAdvanceOverdue(operatorId: number) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().slice(0, 10);

    const overdueApps = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.status IN (:...statuses)', {
        statuses: [ApplicationStatus.PENDING_ACCEPT, ApplicationStatus.ACCEPTED],
      })
      .andWhere('app.deadline IS NOT NULL')
      .andWhere('app.deadline < :today', { today: todayStr })
      .getMany();

    const result = overdueApps.map((app) => {
      const days = this.getDaysOverdue(app.deadline);
      return {
        id: app.id,
        code: 'BLOCKED',
        currentStatus: app.status,
        daysOverdue: days,
        blockedReason: `状态逾期拦截：该申请已逾期${days}天，请先处理时限问题再推进`,
      };
    });

    await this.auditLogsRepository.save({
      applicationId: null,
      operatorId,
      action: 'BATCH_ADVANCE_OVERDUE_SCAN',
      detail: `扫描逾期申请，共发现${result.length}条逾期记录`,
    });

    return result;
  }

  async getTodoCount(operatorId: number) {
    const user = await this.usersRepository.findOne({ where: { id: operatorId } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const counts: Record<string, number> = {};

    if (user.role === UserRole.TEACHER_AFFAIRS) {
      const pendingSubmit = await this.applicationsRepository.count({
        where: {
          status: ApplicationStatus.PENDING_SUBMIT,
          creatorId: operatorId,
        },
      });
      counts[ApplicationStatus.PENDING_SUBMIT] = pendingSubmit;
      counts['total'] = pendingSubmit;
    }

    if (user.role === UserRole.CLASS_TEACHER) {
      const pendingAccept = await this.applicationsRepository.count({
        where: {
          status: ApplicationStatus.PENDING_ACCEPT,
          assigneeId: operatorId,
        },
      });
      const accepted = await this.applicationsRepository.count({
        where: {
          status: ApplicationStatus.ACCEPTED,
          assigneeId: operatorId,
        },
      });
      counts[ApplicationStatus.PENDING_ACCEPT] = pendingAccept;
      counts[ApplicationStatus.ACCEPTED] = accepted;
      counts['total'] = pendingAccept + accepted;
    }

    if (user.role === UserRole.PRINCIPAL) {
      const verified = await this.applicationsRepository.count({
        where: {
          status: ApplicationStatus.VERIFIED,
          verifierId: operatorId,
        },
      });
      counts[ApplicationStatus.VERIFIED] = verified;
      counts['total'] = verified;
    }

    const returned = await this.applicationsRepository.count({
      where: {
        status: ApplicationStatus.RETURNED,
        creatorId: operatorId,
      },
    });
    if (returned > 0 || user.role === UserRole.TEACHER_AFFAIRS) {
      counts[ApplicationStatus.RETURNED] = returned;
      counts['total'] = (counts['total'] || 0) + returned;
    }

    return {
      operatorId,
      role: user.role,
      counts,
    };
  }

  async resubmit(id: number, dto: ChangeStatusDto) {
    const application = await this.applicationsRepository.findOne({
      where: { id },
    });
    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    if (application.version !== dto.version) {
      throw new BusinessValidationException(
        '版本冲突，当前数据已被他人修改，请刷新后重试',
        ExceptionCategory.STATUS,
      );
    }

    if (application.status !== ApplicationStatus.RETURNED) {
      throw new BusinessValidationException(
        `状态错误：只有退回状态(returned)才能重新提交，当前状态为 ${application.status}`,
        ExceptionCategory.STATUS,
      );
    }

    const operatorRole = await this.getUserRole(dto.operatorId);
    const lastReturnRecord = await this.processRecordsRepository.findOne({
      where: {
        applicationId: id,
        toStatus: ApplicationStatus.RETURNED,
      },
      order: { createdAt: 'DESC' },
    });

    let targetStatus: ApplicationStatus;
    if (lastReturnRecord && lastReturnRecord.extraData && (lastReturnRecord.extraData as any).returnBackTo) {
      targetStatus = (lastReturnRecord.extraData as any).returnBackTo;
    } else {
      targetStatus = ApplicationStatus.PENDING_ACCEPT;
    }

    if (targetStatus === ApplicationStatus.PENDING_ACCEPT) {
      await this.validatePendingSubmitToPendingAccept(application, dto, operatorRole);
    } else if (targetStatus === ApplicationStatus.ACCEPTED) {
      if (!application.assigneeId || application.assigneeId !== dto.operatorId) {
        throw new BusinessValidationException(
          '权限校验失败：重新提交到待接单状态需要原处理班主任操作',
          ExceptionCategory.PERMISSION,
        );
      }
      if (this.isDeadlineOverdue(application.deadline)) {
        throw new BusinessValidationException(
          `时间校验失败：截止日期 ${application.deadline} 已过期`,
          ExceptionCategory.TIME,
        );
      }
    } else if (targetStatus === ApplicationStatus.VERIFIED) {
      if (!application.verifierId || application.verifierId !== dto.operatorId) {
        throw new BusinessValidationException(
          '权限校验失败：重新提交到已接单状态需要原处理校长操作',
          ExceptionCategory.PERMISSION,
        );
      }
      if (this.isDeadlineOverdue(application.deadline)) {
        throw new BusinessValidationException(
          `时间校验失败：截止日期 ${application.deadline} 已过期`,
          ExceptionCategory.TIME,
        );
      }
    }

    return this.executeStatusChange(
      application,
      dto,
      ApplicationStatus.RETURNED,
      targetStatus,
    );
  }

  async addAttachment(
    applicationId: number,
    attachmentData: Partial<Attachment>,
  ) {
    const application = await this.applicationsRepository.findOne({
      where: { id: applicationId },
    });
    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    const attachment = this.attachmentsRepository.create({
      ...attachmentData,
      applicationId,
      uploadedAt: new Date(),
    });

    const saved = await this.attachmentsRepository.save(attachment);

    application.hasAttachment = true;
    await this.applicationsRepository.save(application);

    return saved;
  }

  async removeAttachment(id: number, attachmentId: number) {
    const attachment = await this.attachmentsRepository.findOne({
      where: { id: attachmentId, applicationId: id },
    });
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }

    await this.attachmentsRepository.delete(attachmentId);

    const remaining = await this.attachmentsRepository.count({
      where: { applicationId: id },
    });
    if (remaining === 0) {
      await this.applicationsRepository.update(id, { hasAttachment: false });
    }

    return { message: '附件删除成功' };
  }

  async getAttachments(applicationId: number) {
    return this.attachmentsRepository.find({
      where: { applicationId },
      order: { uploadedAt: 'DESC' },
    });
  }

  async addExceptionRecord(
    applicationId: number,
    data: Partial<ExceptionRecord>,
  ) {
    const application = await this.applicationsRepository.findOne({
      where: { id: applicationId },
    });
    if (!application) {
      throw new NotFoundException('申请不存在');
    }

    const validCategories = [
      ExceptionCategory.MATERIAL,
      ExceptionCategory.PERMISSION,
      ExceptionCategory.TIME,
      ExceptionCategory.STATUS,
    ];
    if (data.category && !validCategories.includes(data.category)) {
      throw new BusinessValidationException(
        `异常类别不合法：${data.category}，必须是 material/permission/time/status 之一`,
        ExceptionCategory.MATERIAL,
      );
    }
    if (!data.reason || data.reason.trim() === '') {
      throw new BusinessValidationException(
        '异常原因(reason)为必填项',
        ExceptionCategory.MATERIAL,
      );
    }

    const record = this.exceptionRecordsRepository.create({
      ...data,
      applicationId,
      createdAt: new Date(),
    });

    return this.exceptionRecordsRepository.save(record);
  }

  async resolveException(id: number, operatorId: number) {
    const record = await this.exceptionRecordsRepository.findOne({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException('异常记录不存在');
    }

    record.resolved = true;
    record.resolvedAt = new Date();

    await this.auditLogsRepository.save({
      applicationId: record.applicationId,
      operatorId,
      action: 'RESOLVE_EXCEPTION',
      detail: `解决异常记录 #${id}`,
    });

    return this.exceptionRecordsRepository.save(record);
  }

  async getExceptions(applicationId: number) {
    return this.exceptionRecordsRepository.find({
      where: { applicationId },
      order: { createdAt: 'DESC' },
      relations: ['operator'],
    });
  }
}

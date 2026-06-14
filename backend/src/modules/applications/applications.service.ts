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
import { Repository, FindOptionsWhere, Like, In, Between, DataSource } from 'typeorm';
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
  detail: any;
  constructor(
    message: string,
    category: string,
    detail?: { field?: string; expected?: any; actual?: any },
  ) {
    super(
      {
        category,
        message,
        code: 'VALIDATION_ERROR',
        detail: detail || null,
      },
      HttpStatus.BAD_REQUEST,
    );
    this.category = category;
    this.detail = detail;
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
    private dataSource: DataSource,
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

  private async getFullApplication(id: number): Promise<MakeUpApplication> {
    return this.applicationsRepository.findOne({
      where: { id },
      relations: [
        'creator',
        'assignee',
        'verifier',
        'processRecords',
        'processRecords.operator',
        'attachments',
        'exceptionRecords',
        'exceptionRecords.operator',
        'auditLogs',
        'auditLogs.operator',
      ],
    });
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
    const where: any = {};

    if (query.statusList && query.statusList.length > 0) {
      where.status = In(query.statusList);
    } else if (query.status) {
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

    if (query.deadlineStart && query.deadlineEnd) {
      where.deadline = Between(query.deadlineStart, query.deadlineEnd);
    } else if (query.deadlineStart) {
      where.deadline = Between(query.deadlineStart, '9999-12-31');
    } else if (query.deadlineEnd) {
      where.deadline = Between('1970-01-01', query.deadlineEnd);
    }

    const page = query.page || 1;
    const pageSize = query.pageSize || 10;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.applicationsRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['creator', 'assignee'],
    });

    return { list, total, page, pageSize };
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
        { field: 'version', expected: version, actual: application.version },
      );
    }

    if (fromStatus === ApplicationStatus.ARCHIVED) {
      throw new BusinessValidationException(
        '已归档状态不可变更',
        ExceptionCategory.STATUS,
        { field: 'status', expected: '非归档状态', actual: fromStatus },
      );
    }
    if (fromStatus === ApplicationStatus.REJECTED) {
      throw new BusinessValidationException(
        '已驳回状态不可变更',
        ExceptionCategory.STATUS,
        { field: 'status', expected: '非驳回状态', actual: fromStatus },
      );
    }

    const operatorRole = await this.getUserRole(operatorId);

    let returnBackTo: ApplicationStatus | undefined;
    let exceptionCategoryForRecord: ExceptionCategory | undefined;

    if (toStatus === ApplicationStatus.RETURNED) {
      returnBackTo = this.validateReturnPermission(application, changeStatusDto, operatorRole);
      exceptionCategoryForRecord = this.classifyReturnReason(changeStatusDto.remark);
    } else if (toStatus === ApplicationStatus.REJECTED) {
      this.validateRejectPermission(changeStatusDto, operatorRole);
      exceptionCategoryForRecord = this.classifyReturnReason(changeStatusDto.remark);
    } else {
      const expectedNext = STATUS_FLOW_MAP[fromStatus];
      if (toStatus !== expectedNext) {
        throw new BusinessValidationException(
          `非法状态流转：不允许从 ${fromStatus} 跳转到 ${toStatus}，正确的下一状态应为 ${expectedNext || '无'}`,
          ExceptionCategory.STATUS,
          { field: 'status', expected: expectedNext, actual: toStatus },
        );
      }

      switch (toStatus) {
        case ApplicationStatus.PENDING_ACCEPT:
          this.validatePendingSubmitToPendingAccept(application, changeStatusDto, operatorRole);
          break;
        case ApplicationStatus.ACCEPTED:
          this.validatePendingAcceptToAccepted(application, changeStatusDto, operatorRole);
          break;
        case ApplicationStatus.VERIFIED:
          this.validateAcceptedToVerified(application, changeStatusDto, operatorRole);
          break;
        case ApplicationStatus.ARCHIVED:
          this.validateVerifiedToArchived(application, changeStatusDto, operatorRole);
          break;
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      let effectiveDto = changeStatusDto;
      if ((toStatus === ApplicationStatus.RETURNED || toStatus === ApplicationStatus.REJECTED) && exceptionCategoryForRecord) {
        effectiveDto = {
          ...changeStatusDto,
          exceptionType: changeStatusDto.exceptionType || exceptionCategoryForRecord,
        };
      }

      await this.executeStatusChangeInTx(
        queryRunner,
        application,
        effectiveDto,
        fromStatus,
        toStatus,
        operatorRole,
        returnBackTo,
      );

      await queryRunner.commitTransaction();

      return this.getFullApplication(id);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private validatePendingSubmitToPendingAccept(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.TEACHER_AFFAIRS) {
      throw new BusinessValidationException(
        `权限不足：提交申请需要 teacher_affairs 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorRole', expected: UserRole.TEACHER_AFFAIRS, actual: operatorRole },
      );
    }
    if (application.creatorId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有创建者本人(Id=${application.creatorId})才能提交申请`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorId', expected: application.creatorId, actual: dto.operatorId },
      );
    }

    const materialOk = dto.materialComplete || (application.attachmentRequired && application.hasAttachment);
    const dtoMaterialOk = dto.materialComplete || (application.attachmentRequired && dto.hasAttachment);
    if (!(materialOk || dtoMaterialOk)) {
      throw new BusinessValidationException(
        '材料校验失败：需要材料齐全(materialComplete=true)，或需要附件时已上传附件(attachmentRequired=true 且 hasAttachment=true)',
        ExceptionCategory.MATERIAL,
        { field: 'materialComplete/hasAttachment', expected: true, actual: false },
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
        { field: 'deadline', expected: `>= ${new Date().toISOString().slice(0, 10)}`, actual: application.deadline },
      );
    }
  }

  private validatePendingAcceptToAccepted(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.CLASS_TEACHER) {
      throw new BusinessValidationException(
        `权限不足：接单需要 class_teacher 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorRole', expected: UserRole.CLASS_TEACHER, actual: operatorRole },
      );
    }
    if (!application.assigneeId) {
      throw new BusinessValidationException(
        '权限校验失败：该申请尚未指派班主任(assigneeId为空)',
        ExceptionCategory.PERMISSION,
        { field: 'assigneeId', expected: '非空', actual: application.assigneeId },
      );
    }
    if (application.assigneeId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有被指派的班主任(Id=${application.assigneeId})才能接单`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorId', expected: application.assigneeId, actual: dto.operatorId },
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
        { field: 'deadline', expected: `>= ${new Date().toISOString().slice(0, 10)}`, actual: application.deadline },
      );
    }
  }

  private validateAcceptedToVerified(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.CLASS_TEACHER) {
      throw new BusinessValidationException(
        `权限不足：核实需要 class_teacher 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorRole', expected: UserRole.CLASS_TEACHER, actual: operatorRole },
      );
    }
    if (application.assigneeId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有被指派的班主任(Id=${application.assigneeId})才能核实`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorId', expected: application.assigneeId, actual: dto.operatorId },
      );
    }

    const hasProof = (dto.leaveProof && dto.leaveProof.trim() !== '') ||
      (dto.makeUpProof && dto.makeUpProof.trim() !== '');
    if (!hasProof) {
      throw new BusinessValidationException(
        '材料校验失败：必须提供请假证明(leaveProof)或补课完成凭证(makeUpProof)',
        ExceptionCategory.MATERIAL,
        { field: 'leaveProof/makeUpProof', expected: '至少一个非空', actual: '均为空' },
      );
    }

    if (!dto.parentConfirm) {
      throw new BusinessValidationException(
        '材料校验失败：家长确认(parentConfirm=true)为必填项',
        ExceptionCategory.MATERIAL,
        { field: 'parentConfirm', expected: true, actual: dto.parentConfirm },
      );
    }

    if (!dto.hoursUsed || dto.hoursUsed <= 0) {
      throw new BusinessValidationException(
        '材料校验失败：课时核销数量(hoursUsed>0)为必填项',
        ExceptionCategory.MATERIAL,
        { field: 'hoursUsed', expected: '> 0', actual: dto.hoursUsed },
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
        { field: 'deadline', expected: `>= ${new Date().toISOString().slice(0, 10)}`, actual: application.deadline },
      );
    }
  }

  private validateVerifiedToArchived(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.PRINCIPAL) {
      throw new BusinessValidationException(
        `权限不足：归档需要 principal 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorRole', expected: UserRole.PRINCIPAL, actual: operatorRole },
      );
    }
    if (!application.verifierId) {
      throw new BusinessValidationException(
        '权限校验失败：该申请尚未指派校长(verifierId为空)',
        ExceptionCategory.PERMISSION,
        { field: 'verifierId', expected: '非空', actual: application.verifierId },
      );
    }
    if (application.verifierId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有被指派的校长(Id=${application.verifierId})才能归档`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorId', expected: application.verifierId, actual: dto.operatorId },
      );
    }

    if (this.isDeadlineOverdue(application.deadline)) {
      throw new BusinessValidationException(
        `时间校验失败：截止日期 ${application.deadline} 已过期`,
        ExceptionCategory.TIME,
        { field: 'deadline', expected: `>= ${new Date().toISOString().slice(0, 10)}`, actual: application.deadline },
      );
    }
  }

  private validateReturnPermission(
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ): ApplicationStatus {
    const fromStatus = application.status;
    const backTo = RETURN_BACK_MAP[fromStatus];

    if (!backTo) {
      throw new BusinessValidationException(
        `状态流转错误：当前状态 ${fromStatus} 无法退回`,
        ExceptionCategory.STATUS,
        { field: 'status', expected: '可退回状态', actual: fromStatus },
      );
    }

    if (fromStatus === ApplicationStatus.PENDING_ACCEPT) {
      if (operatorRole !== UserRole.CLASS_TEACHER) {
        throw new BusinessValidationException(
          `权限不足：退回待提交需要 class_teacher 角色，当前角色为 ${operatorRole}`,
          ExceptionCategory.PERMISSION,
          { field: 'operatorRole', expected: UserRole.CLASS_TEACHER, actual: operatorRole },
        );
      }
    } else if (fromStatus === ApplicationStatus.ACCEPTED) {
      if (operatorRole !== UserRole.CLASS_TEACHER) {
        throw new BusinessValidationException(
          `权限不足：退回待接单需要 class_teacher 角色，当前角色为 ${operatorRole}`,
          ExceptionCategory.PERMISSION,
          { field: 'operatorRole', expected: UserRole.CLASS_TEACHER, actual: operatorRole },
        );
      }
    } else if (fromStatus === ApplicationStatus.VERIFIED) {
      if (operatorRole !== UserRole.PRINCIPAL) {
        throw new BusinessValidationException(
          `权限不足：退回已接单需要 principal 角色，当前角色为 ${operatorRole}`,
          ExceptionCategory.PERMISSION,
          { field: 'operatorRole', expected: UserRole.PRINCIPAL, actual: operatorRole },
        );
      }
    }

    if (!dto.remark || dto.remark.trim() === '') {
      throw new BusinessValidationException(
        '材料校验失败：退回原因(remark)为必填项',
        ExceptionCategory.MATERIAL,
        { field: 'remark', expected: '非空字符串', actual: dto.remark },
      );
    }

    return backTo;
  }

  private validateRejectPermission(
    dto: ChangeStatusDto,
    operatorRole: UserRole,
  ) {
    if (operatorRole !== UserRole.TEACHER_AFFAIRS && operatorRole !== UserRole.PRINCIPAL) {
      throw new BusinessValidationException(
        `权限不足：驳回需要 teacher_affairs 或 principal 角色，当前角色为 ${operatorRole}`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorRole', expected: 'teacher_affairs | principal', actual: operatorRole },
      );
    }

    if (!dto.remark || dto.remark.trim() === '') {
      throw new BusinessValidationException(
        '材料校验失败：驳回原因(remark)为必填项',
        ExceptionCategory.MATERIAL,
        { field: 'remark', expected: '非空字符串', actual: dto.remark },
      );
    }
  }

  private async executeStatusChangeInTx(
    queryRunner: any,
    application: MakeUpApplication,
    dto: ChangeStatusDto,
    fromStatus: ApplicationStatus,
    toStatus: ApplicationStatus,
    operatorRole: UserRole,
    returnBackTo?: ApplicationStatus,
  ) {
    const beforeVersion = application.version;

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

    const evidenceObj: Record<string, any> = {};
    if (dto.leaveProof !== undefined) {
      application.leaveProof = dto.leaveProof;
      evidenceObj.leaveProof = dto.leaveProof;
    }
    if (dto.makeUpProof !== undefined) {
      application.makeUpProof = dto.makeUpProof;
      evidenceObj.makeUpProof = dto.makeUpProof;
    }
    if (dto.hoursUsed !== undefined && dto.hoursUsed !== null) {
      application.hoursUsed = dto.hoursUsed;
      evidenceObj.hoursUsed = dto.hoursUsed;
    }
    if (dto.parentConfirm !== undefined) {
      application.parentConfirm = dto.parentConfirm;
      evidenceObj.parentConfirm = dto.parentConfirm;
    }

    const savedApp = await queryRunner.manager.save(application);

    const extraData: Record<string, any> = {
      operatorRole,
      beforeVersion,
      afterVersion: savedApp.version,
      evidence: evidenceObj,
    };
    if (returnBackTo) {
      extraData.returnBackTo = returnBackTo;
    }

    let evidenceStr = dto.evidence || '';
    if (Object.keys(evidenceObj).length > 0) {
      evidenceStr = JSON.stringify(evidenceObj);
    }

    const processRecord = queryRunner.manager.create(ProcessRecord, {
      applicationId: application.id,
      operatorId: dto.operatorId,
      action: dto.action || 'STATUS_CHANGE',
      fromStatus,
      toStatus,
      remark: dto.remark,
      evidence: evidenceStr || null,
      extraData,
    });
    await queryRunner.manager.save(processRecord);

    if (dto.exceptionType) {
      const validCategories = [
        ExceptionCategory.MATERIAL,
        ExceptionCategory.PERMISSION,
        ExceptionCategory.TIME,
        ExceptionCategory.STATUS,
      ];
      const category = validCategories.includes(dto.exceptionType as any)
        ? (dto.exceptionType as ExceptionCategory)
        : ExceptionCategory.STATUS;
      const exceptionRecord = queryRunner.manager.create(ExceptionRecord, {
        applicationId: application.id,
        operatorId: dto.operatorId,
        category,
        reason: dto.remark || dto.exceptionType,
        resolved: false,
        createdAt: new Date(),
      });
      await queryRunner.manager.save(exceptionRecord);
    }

    const auditLog = queryRunner.manager.create(AuditLog, {
      applicationId: application.id,
      operatorId: dto.operatorId,
      action: 'STATUS_CHANGE',
      detail: `状态变更: ${fromStatus} -> ${toStatus}${dto.remark ? '，备注: ' + dto.remark : ''}${dto.hoursUsed ? `，课时核销: ${dto.hoursUsed}` : ''}`,
    });
    await queryRunner.manager.save(auditLog);

    return savedApp;
  }

  async batchProcess(
    idList: number[],
    dto: ChangeStatusDto,
    items?: any[],
  ) {
    const success: Array<{
      id: number; code?: string; message: string; status?: string; version?: number;
    }> = [];
    const failed: Array<{
      id: number; code?: string; errorCategory: string; errorMessage: string; detail?: any;
    }> = [];

    const itemsMap = new Map<number, any>();
    if (items && items.length > 0) {
      for (const item of items) itemsMap.set(item.id, item);
    }
    if ((!idList || idList.length === 0) && items && items.length > 0) {
      idList = items.map(i => i.id);
    }

    for (const id of idList) {
      try {
        const perItem = itemsMap.get(id);
        const mergedDto: ChangeStatusDto = { ...dto };

        if (perItem) {
          if (perItem.status) mergedDto.status = perItem.status as any;
          if (perItem.version) mergedDto.version = perItem.version;
          if (perItem.leaveProof) mergedDto.leaveProof = perItem.leaveProof;
          if (perItem.makeUpProof) mergedDto.makeUpProof = perItem.makeUpProof;
          if (perItem.parentConfirm !== undefined) mergedDto.parentConfirm = perItem.parentConfirm;
          if (perItem.hoursUsed !== undefined) mergedDto.hoursUsed = perItem.hoursUsed;
          if (perItem.remark) mergedDto.remark = perItem.remark;
          if (perItem.exceptionType) mergedDto.exceptionType = perItem.exceptionType;
          if (perItem.evidence && typeof perItem.evidence === 'object') {
            mergedDto.evidence = JSON.stringify(perItem.evidence);
          } else if (perItem.evidence && typeof perItem.evidence === 'string') {
            mergedDto.evidence = perItem.evidence;
          }
          if (!mergedDto.operatorId && dto.operatorId) mergedDto.operatorId = dto.operatorId;
        }
        if (!mergedDto.version) mergedDto.version = 1;
        if (!mergedDto.operatorId && dto.operatorId) mergedDto.operatorId = dto.operatorId;

        const result = await this.changeStatus(id, mergedDto);

        success.push({
          id,
          code: result.code,
          message: `申请 ${result.code} 状态变更为 ${result.status}`,
          status: result.status,
          version: result.version,
        });
      } catch (error: any) {
        let errorCategory = 'status';
        let errorMessage = error?.message || '未知错误';
        let detail: any = null;
        let appCode: string | undefined;

        try {
          const app = await this.applicationsRepository.findOne({ where: { id } });
          if (app) appCode = app.code;
        } catch { /* ignore */ }

        const body = error?.response;
        if (body && typeof body === 'object') {
          if (body.category) errorCategory = body.category;
          if (body.message) errorMessage = body.message;
          if (body.detail) detail = body.detail;
        } else if (error instanceof Error) {
          errorMessage = error.message;
        }

        failed.push({
          id,
          code: appCode,
          errorCategory,
          errorMessage,
          detail,
        });
      }
    }

    return { success, failed, total: idList.length };
  }

  async batchAdvanceOverdue(operatorId: number) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().slice(0, 10);

    const operator = await this.usersRepository.findOne({ where: { id: operatorId } });
    const operatorName = operator ? operator.name : '未知用户';

    const overdueApps = await this.applicationsRepository
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.assignee', 'assignee')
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
        code: app.code,
        status: app.status,
        assigneeName: app.assignee ? app.assignee.name : '未指派',
        daysOverdue: days,
        deadline: app.deadline,
        blockedReason: `状态逾期拦截：已逾期${days}天，请先处理时限问题再推进`,
        operatorId,
        operatorName,
      };
    });

    for (const item of result) {
      await this.auditLogsRepository.save({
        applicationId: item.id,
        operatorId,
        action: '逾期扫描拦截',
        detail: item.blockedReason,
      });
    }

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

  async resubmitApplication(id: number, dto: ChangeStatusDto & { [key: string]: any }) {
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
        { field: 'version', expected: dto.version, actual: application.version },
      );
    }

    if (application.status !== ApplicationStatus.RETURNED) {
      throw new BusinessValidationException(
        `状态错误：只有退回状态(returned)才能重新提交，当前状态为 ${application.status}`,
        ExceptionCategory.STATUS,
        { field: 'status', expected: ApplicationStatus.RETURNED, actual: application.status },
      );
    }

    if (application.creatorId !== dto.operatorId) {
      throw new BusinessValidationException(
        `权限不足：只有创建者本人(Id=${application.creatorId})才能重新提交`,
        ExceptionCategory.PERMISSION,
        { field: 'operatorId', expected: application.creatorId, actual: dto.operatorId },
      );
    }

    const operatorRole = await this.getUserRole(dto.operatorId);
    const targetStatus = ApplicationStatus.PENDING_ACCEPT;

    this.validatePendingSubmitToPendingAccept(application, dto, operatorRole);

    const updatableFields = [
      'studentName', 'grade', 'courseType', 'originalDate', 'makeUpDate',
      'startTime', 'endTime', 'reason', 'priority', 'deadline',
      'leaveProof', 'makeUpProof', 'hoursUsed', 'parentConfirm',
      'materialComplete', 'hasAttachment',
    ];
    for (const field of updatableFields) {
      if (dto[field] !== undefined) {
        (application as any)[field] = dto[field];
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const resubmitDto: ChangeStatusDto = {
        ...dto,
        action: 'RESUBMIT',
        status: targetStatus,
      };

      await this.executeStatusChangeInTx(
        queryRunner,
        application,
        resubmitDto,
        ApplicationStatus.RETURNED,
        targetStatus,
        operatorRole,
      );

      if (dto.remark && dto.remark.trim() !== '') {
        const unresolvedExceptions = await queryRunner.manager.find(ExceptionRecord, {
          where: { applicationId: id, resolved: false },
        });
        for (const ex of unresolvedExceptions) {
          ex.resolved = true;
          ex.resolvedAt = new Date();
          await queryRunner.manager.save(ex);
        }
      }

      await queryRunner.commitTransaction();

      return this.getFullApplication(id);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async resubmit(id: number, dto: ChangeStatusDto & { [key: string]: any }) {
    return this.resubmitApplication(id, dto);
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

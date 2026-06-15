import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import { CertReceipt } from '../../entities/cert-receipt.entity';
import { ProcessRecord } from '../../entities/process-record.entity';
import { AuditNote } from '../../entities/audit-note.entity';
import { Attachment } from '../../entities/attachment.entity';
import { ExceptionReason } from '../../entities/exception-reason.entity';
import { User } from '../../entities/user.entity';
import { ImportBatch } from '../../entities/import-batch.entity';
import { CertStatus } from '../../common/enums/cert-status.enum';
import { Priority } from '../../common/enums/priority.enum';
import { UserRole } from '../../common/enums/role.enum';
import { ActionType } from '../../common/enums/action-type.enum';
import {
  QueryCertReceiptsDto,
  CreateCertReceiptDto,
  UpdateStatusDto,
  BatchStatusDto,
  CreateAuditNoteDto,
} from './cert-receipts.dto';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';

const STATUS_TRANSITIONS: Record<CertStatus, CertStatus[]> = {
  [CertStatus.DRAFT]: [CertStatus.PENDING_SIGN],
  [CertStatus.PENDING_SIGN]: [CertStatus.EXCEPTION_RETURN, CertStatus.SIGN_COMPLETED],
  [CertStatus.EXCEPTION_RETURN]: [CertStatus.PENDING_SIGN],
  [CertStatus.SIGN_COMPLETED]: [CertStatus.ARCHIVED],
  [CertStatus.ARCHIVED]: [],
};

@Injectable()
export class CertReceiptsService {
  constructor(
    @InjectRepository(CertReceipt)
    private certReceiptRepository: Repository<CertReceipt>,
    @InjectRepository(ProcessRecord)
    private processRecordRepository: Repository<ProcessRecord>,
    @InjectRepository(AuditNote)
    private auditNoteRepository: Repository<AuditNote>,
    @InjectRepository(Attachment)
    private attachmentRepository: Repository<Attachment>,
    @InjectRepository(ExceptionReason)
    private exceptionReasonRepository: Repository<ExceptionReason>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(ImportBatch)
    private importBatchRepository: Repository<ImportBatch>,
  ) {}

  async findAll(query: QueryCertReceiptsDto, user: CurrentUserPayload) {
    const {
      status,
      priority,
      responsiblePersonId,
      currentHandlerId,
      exceptionTags,
      deadlineStart,
      deadlineEnd,
      keyword,
      importBatchId,
      page = 1,
      pageSize = 10,
    } = query;

    const qb = this.certReceiptRepository
      .createQueryBuilder('cr')
      .leftJoinAndSelect(User, 'u_rp', 'u_rp.id = cr.responsiblePersonId')
      .leftJoinAndSelect(User, 'u_ch', 'u_ch.id = cr.currentHandlerId')
      .leftJoinAndSelect(ImportBatch, 'ib', 'ib.id = cr.importBatchId');

    if (user.role === UserRole.WINDOW_CLERK) {
      qb.where('cr.id IN (SELECT certReceiptId FROM process_records WHERE operatorId = :uid AND actionType = :act)', {
        uid: user.id,
        act: ActionType.CREATE,
      });
    }

    if (status) {
      qb.andWhere('cr.status = :status', { status });
    }
    if (priority) {
      qb.andWhere('cr.priority = :priority', { priority });
    }
    if (responsiblePersonId) {
      qb.andWhere('cr.responsiblePersonId = :rpId', { rpId: responsiblePersonId });
    }
    if (currentHandlerId) {
      qb.andWhere('cr.currentHandlerId = :chId', { chId: currentHandlerId });
    }
    if (exceptionTags) {
      qb.andWhere('cr.exceptionTags LIKE :et', { et: `%${exceptionTags}%` });
    }
    if (deadlineStart) {
      qb.andWhere('cr.deadline >= :ds', { ds: deadlineStart });
    }
    if (deadlineEnd) {
      qb.andWhere('cr.deadline <= :de', { de: deadlineEnd });
    }
    if (importBatchId) {
      qb.andWhere('cr.importBatchId = :ibId', { ibId: importBatchId });
    }
    if (keyword) {
      qb.andWhere(
        new Brackets((qb2) => {
          qb2
            .where('cr.receiptNo LIKE :kw', { kw: `%${keyword}%` })
            .orWhere('cr.certName LIKE :kw', { kw: `%${keyword}%` })
            .orWhere('cr.certNo LIKE :kw', { kw: `%${keyword}%` })
            .orWhere('cr.recipientName LIKE :kw', { kw: `%${keyword}%` });
        }),
      );
    }

    const total = await qb.getCount();

    const rawList = await qb
      .orderBy('cr.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getRawMany();

    const list = rawList.map((raw) => ({
      id: raw.cr_id,
      receiptNo: raw.cr_receiptNo,
      certType: raw.cr_certType,
      certName: raw.cr_certName,
      certNo: raw.cr_certNo,
      recipientName: raw.cr_recipientName,
      recipientIdCard: raw.cr_recipientIdCard,
      recipientPhone: raw.cr_recipientPhone,
      receiveAddress: raw.cr_receiveAddress,
      status: raw.cr_status,
      priority: raw.cr_priority,
      deadline: raw.cr_deadline,
      responsiblePersonId: raw.cr_responsiblePersonId,
      responsiblePersonName: raw.u_rp_realName || null,
      currentHandlerId: raw.cr_currentHandlerId,
      currentHandlerName: raw.u_ch_realName || null,
      exceptionTags: this.parseJsonSafe(raw.cr_exceptionTags, []),
      importBatchId: raw.cr_importBatchId,
      importBatchNo: raw.ib_batchNo || null,
      source: raw.cr_source,
      version: raw.cr_version,
      createdAt: raw.cr_createdAt,
      updatedAt: raw.cr_updatedAt,
    }));

    return {
      list,
      total,
      page,
      pageSize,
    };
  }

  async getStats(user: CurrentUserPayload) {
    const qb = this.certReceiptRepository.createQueryBuilder('cr');
    if (user.role === UserRole.WINDOW_CLERK) {
      qb.where('cr.id IN (SELECT certReceiptId FROM process_records WHERE operatorId = :uid AND actionType = :act)', {
        uid: user.id,
        act: ActionType.CREATE,
      });
    }
    const all = await qb.getMany();

    const statusCounts: Record<string, number> = {};
    const priorityCounts: Record<string, number> = {};
    let exceptionCount = 0;

    for (const cr of all) {
      statusCounts[cr.status] = (statusCounts[cr.status] || 0) + 1;
      priorityCounts[cr.priority] = (priorityCounts[cr.priority] || 0) + 1;
      const tags = cr.getExceptionTagsList();
      if (tags.length > 0) exceptionCount++;
    }

    return {
      total: all.length,
      statusCounts,
      priorityCounts,
      exceptionCount,
      pending: statusCounts[CertStatus.PENDING_SIGN] || 0,
      returned: statusCounts[CertStatus.EXCEPTION_RETURN] || 0,
      completed: statusCounts[CertStatus.SIGN_COMPLETED] || 0,
      archived: statusCounts[CertStatus.ARCHIVED] || 0,
      draft: statusCounts[CertStatus.DRAFT] || 0,
      priorityStats: {
        low: priorityCounts[Priority.LOW] || 0,
        medium: priorityCounts[Priority.MEDIUM] || 0,
        high: priorityCounts[Priority.HIGH] || 0,
        urgent: priorityCounts[Priority.URGENT] || 0,
      },
    };
  }

  async findOne(id: number, user: CurrentUserPayload) {
    const cr = await this.certReceiptRepository.findOne({ where: { id } });
    if (!cr) {
      throw new NotFoundException('证照领取单不存在');
    }

    if (user.role === UserRole.WINDOW_CLERK) {
      const createRecord = await this.processRecordRepository.findOne({
        where: { certReceiptId: id, actionType: ActionType.CREATE, operatorId: user.id },
      });
      if (!createRecord) {
        throw new ForbiddenException('无权查看此单据');
      }
    }

    const attachments = await this.attachmentRepository.find({ where: { certReceiptId: id } });
    const processRecordsRaw = await this.processRecordRepository.find({
      where: { certReceiptId: id },
      order: { processedAt: 'ASC' },
    });
    const auditNotes = await this.auditNoteRepository.find({
      where: { certReceiptId: id },
      order: { createdAt: 'ASC' },
    });
    const exceptionReasons = await this.exceptionReasonRepository.find({
      where: { certReceiptId: id },
    });

    const processRecords = processRecordsRaw.map((pr) => ({
      ...pr,
      evidenceFiles: pr.getEvidenceFilesList(),
    }));

    const rpUser = cr.responsiblePersonId
      ? await this.userRepository.findOne({ where: { id: cr.responsiblePersonId } })
      : null;
    const chUser = cr.currentHandlerId
      ? await this.userRepository.findOne({ where: { id: cr.currentHandlerId } })
      : null;

    let importBatchNo = null;
    if (cr.importBatchId) {
      const batch = await this.importBatchRepository.findOne({ where: { id: cr.importBatchId } });
      importBatchNo = batch?.batchNo || null;
    }

    const exceptionReasonsWithNames = await Promise.all(exceptionReasons.map(async (er) => {
      const reporter = er.reportedBy ? await this.userRepository.findOne({ where: { id: er.reportedBy } }) : null;
      const resolver = er.resolverId ? await this.userRepository.findOne({ where: { id: er.resolverId } }) : null;
      return {
        ...er,
        reportedByName: reporter?.realName || null,
        resolverName: resolver?.realName || null,
      };
    }));

    return {
      ...cr,
      exceptionTags: cr.getExceptionTagsList(),
      attachments,
      processRecords,
      auditNotes,
      exceptionReasons: exceptionReasonsWithNames,
      responsiblePersonName: rpUser?.realName || null,
      currentHandlerName: chUser?.realName || null,
      importBatchNo,
    };
  }

  async create(dto: CreateCertReceiptDto, user: CurrentUserPayload) {
    if (user.role !== UserRole.WINDOW_CLERK && user.role !== UserRole.HALL_MANAGER) {
      throw new ForbiddenException('仅窗口受理员或大厅负责人可创建单据');
    }

    const existing = await this.certReceiptRepository.findOne({
      where: { receiptNo: dto.receiptNo },
    });
    if (existing) {
      throw new ConflictException(`单据编号 ${dto.receiptNo} 已存在`);
    }

    const cr = new CertReceipt();
    cr.receiptNo = dto.receiptNo;
    cr.certType = dto.certType;
    cr.certName = dto.certName;
    cr.certNo = dto.certNo;
    cr.recipientName = dto.recipientName;
    cr.recipientIdCard = dto.recipientIdCard;
    cr.recipientPhone = dto.recipientPhone || null;
    cr.receiveAddress = dto.receiveAddress || null;
    cr.status = CertStatus.DRAFT;
    cr.priority = dto.priority || 'MEDIUM';
    cr.deadline = dto.deadline ? new Date(dto.deadline) : null;
    cr.responsiblePersonId = dto.responsiblePersonId || null;
    cr.currentHandlerId = dto.currentHandlerId || null;
    cr.setExceptionTagsList(dto.exceptionTags || []);
    cr.source = dto.source || 'ONLINE';
    cr.importBatchId = dto.importBatchId || null;
    cr.version = 1;

    const saved = await this.certReceiptRepository.save(cr);

    const pr = new ProcessRecord();
    pr.certReceiptId = saved.id;
    pr.actionType = ActionType.CREATE;
    pr.fromStatus = null;
    pr.toStatus = CertStatus.DRAFT;
    pr.operatorId = user.id;
    pr.operatorName = user.realName;
    pr.processResult = '创建单据';
    pr.version = 1;
    await this.processRecordRepository.save(pr);

    return {
      id: saved.id,
      receiptNo: saved.receiptNo,
      status: saved.status,
      version: saved.version,
    };
  }

  async updateStatus(id: number, dto: UpdateStatusDto, user: CurrentUserPayload) {
    const cr = await this.certReceiptRepository.findOne({ where: { id } });
    if (!cr) {
      throw new NotFoundException('证照领取单不存在');
    }

    const result = this.validateAndTransition(cr, dto, user);

    if (result.needsSave) {
      await this.certReceiptRepository.save(cr);
    }
    if (result.processRecord) {
      await this.processRecordRepository.save(result.processRecord);
    }

    return {
      id: cr.id,
      status: cr.status,
      version: cr.version,
      success: true,
    };
  }

  async batchUpdateStatus(dto: BatchStatusDto, user: CurrentUserPayload) {
    const results = [];

    for (const item of dto.items) {
      try {
        const cr = await this.certReceiptRepository.findOne({ where: { id: item.id } });
        if (!cr) {
          results.push({
            id: item.id,
            success: false,
            error: '证照领取单不存在',
          });
          continue;
        }

        const result = this.validateAndTransition(cr, item, user);

        if (result.needsSave) {
          await this.certReceiptRepository.save(cr);
        }
        if (result.processRecord) {
          await this.processRecordRepository.save(result.processRecord);
        }

        results.push({
          id: cr.id,
          success: true,
          status: cr.status,
          version: cr.version,
        });
      } catch (e: any) {
        results.push({
          id: item.id,
          success: false,
          error: e.message || '处理失败',
        });
        if (!dto.continueOnError && dto.continueOnError !== undefined) {
          break;
        }
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.length - successCount;

    return {
      total: results.length,
      successCount,
      failCount,
      results,
    };
  }

  private validateAndTransition(
    cr: CertReceipt,
    dto: UpdateStatusDto | any,
    user: CurrentUserPayload,
  ): { needsSave: boolean; processRecord?: ProcessRecord } {
    const fromStatus = cr.status;
    const toStatus = dto.targetStatus;

    if (dto.version !== cr.version) {
      throw new ConflictException(
        `版本冲突：当前版本${cr.version}，请求版本${dto.version}，请刷新后重试`,
      );
    }

    const allowed = STATUS_TRANSITIONS[fromStatus] || [];
    if (!allowed.includes(toStatus)) {
      throw new BadRequestException(
        `非法状态流转：${fromStatus} → ${toStatus}，允许流转至：${allowed.join(', ')}`,
      );
    }

    const transition = `${fromStatus}→${toStatus}`;
    let actionType: ActionType = ActionType.SUBMIT;
    let needsSave = false;
    let processRecord: ProcessRecord | null = null;

    switch (transition) {
      case `${CertStatus.DRAFT}→${CertStatus.PENDING_SIGN}`: {
        if (user.role !== UserRole.WINDOW_CLERK && user.role !== UserRole.HALL_MANAGER) {
          throw new ForbiddenException('仅窗口受理员可提交待签收');
        }
        actionType = ActionType.SUBMIT;
        break;
      }
      case `${CertStatus.PENDING_SIGN}→${CertStatus.EXCEPTION_RETURN}`: {
        if (user.role !== UserRole.APPROVAL_OFFICER && user.role !== UserRole.HALL_MANAGER) {
          throw new ForbiddenException('仅审批科员或大厅负责人可退回');
        }
        if (user.role === UserRole.APPROVAL_OFFICER && cr.currentHandlerId !== user.id) {
          throw new ForbiddenException('仅当前处理人可执行退回操作');
        }
        if (!dto.rejectReason || dto.rejectReason.trim() === '') {
          throw new BadRequestException('退回必须填写退回原因(rejectReason)');
        }
        actionType = ActionType.REJECT;
        break;
      }
      case `${CertStatus.PENDING_SIGN}→${CertStatus.SIGN_COMPLETED}`: {
        if (user.role !== UserRole.APPROVAL_OFFICER && user.role !== UserRole.HALL_MANAGER) {
          throw new ForbiddenException('仅审批科员或大厅负责人可完成签收');
        }
        if (user.role === UserRole.APPROVAL_OFFICER && cr.currentHandlerId !== user.id) {
          throw new ForbiddenException('仅当前处理人可执行签收操作');
        }
        if (!dto.evidenceFiles || dto.evidenceFiles.length === 0) {
          throw new BadRequestException('签收完成必须上传至少一个证据文件(evidenceFiles)');
        }
        actionType = ActionType.APPROVE;
        break;
      }
      case `${CertStatus.EXCEPTION_RETURN}→${CertStatus.PENDING_SIGN}`: {
        if (user.role !== UserRole.WINDOW_CLERK && user.role !== UserRole.HALL_MANAGER) {
          throw new ForbiddenException('仅窗口受理员可补正后重新提交');
        }
        actionType = ActionType.RESUBMIT;
        break;
      }
      case `${CertStatus.SIGN_COMPLETED}→${CertStatus.ARCHIVED}`: {
        if (user.role !== UserRole.HALL_MANAGER) {
          throw new ForbiddenException('仅大厅负责人可归档');
        }
        actionType = ActionType.ARCHIVE;
        break;
      }
    }

    cr.status = toStatus;
    cr.version = cr.version + 1;
    if (dto.currentHandlerId !== undefined) {
      cr.currentHandlerId = dto.currentHandlerId;
    }
    needsSave = true;

    processRecord = new ProcessRecord();
    processRecord.certReceiptId = cr.id;
    processRecord.actionType = actionType;
    processRecord.fromStatus = fromStatus;
    processRecord.toStatus = toStatus;
    processRecord.operatorId = user.id;
    processRecord.operatorName = user.realName;
    processRecord.processResult = `${fromStatus} → ${toStatus}`;
    processRecord.rejectReason = dto.rejectReason || null;
    processRecord.setEvidenceFilesList(dto.evidenceFiles || []);
    processRecord.remark = dto.remark || null;
    processRecord.version = cr.version;

    return { needsSave, processRecord };
  }

  async addAuditNote(id: number, dto: CreateAuditNoteDto, user: CurrentUserPayload) {
    const cr = await this.certReceiptRepository.findOne({ where: { id } });
    if (!cr) {
      throw new NotFoundException('证照领取单不存在');
    }

    const note = new AuditNote();
    note.certReceiptId = id;
    note.operatorId = user.id;
    note.operatorName = user.realName;
    note.action = dto.action;
    note.content = dto.content;

    const saved = await this.auditNoteRepository.save(note);

    return {
      id: saved.id,
      certReceiptId: saved.certReceiptId,
      operatorId: saved.operatorId,
      operatorName: saved.operatorName,
      action: saved.action,
      content: saved.content,
      createdAt: saved.createdAt,
    };
  }

  private parseJsonSafe(str: string, defaultValue: any): any {
    if (!str) return defaultValue;
    try {
      return JSON.parse(str);
    } catch {
      return defaultValue;
    }
  }
}

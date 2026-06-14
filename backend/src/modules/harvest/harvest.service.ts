import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Like, Brackets } from 'typeorm';
import {
  HarvestRecord,
  HarvestStatus,
  User,
  UserRole,
  Attachment,
  AttachmentCategory,
  ProcessingLog,
  AuditNote,
  ExceptionReason,
  ExceptionType,
} from '../../entities';
import { CreateHarvestDto } from './dto/create-harvest.dto';
import { UpdateHarvestDto } from './dto/update-harvest.dto';
import { QueryHarvestDto } from './dto/query-harvest.dto';
import { PassHarvestDto } from './dto/pass-harvest.dto';
import { RejectHarvestDto } from './dto/reject-harvest.dto';
import { ResubmitHarvestDto } from './dto/resubmit-harvest.dto';
import { ReviewHarvestDto } from './dto/review-harvest.dto';
import { CreateAuditNoteDto } from './dto/create-audit-note.dto';

@Injectable()
export class HarvestService {
  constructor(
    @InjectRepository(HarvestRecord)
    private harvestRepository: Repository<HarvestRecord>,
    @InjectRepository(Attachment)
    private attachmentRepository: Repository<Attachment>,
    @InjectRepository(ProcessingLog)
    private processingLogRepository: Repository<ProcessingLog>,
    @InjectRepository(AuditNote)
    private auditNoteRepository: Repository<AuditNote>,
    @InjectRepository(ExceptionReason)
    private exceptionReasonRepository: Repository<ExceptionReason>,
    private dataSource: DataSource,
  ) {}

  async findAll(query: QueryHarvestDto, user: User) {
    const { status, keyword, page = 1, pageSize = 10 } = query;
    const skip = (page - 1) * pageSize;

    const qb = this.harvestRepository.createQueryBuilder('record');

    if (status) {
      qb.andWhere('record.status = :status', { status });
    }

    if (keyword) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('record.recordNo LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('record.title LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('record.cropType LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('record.fieldLocation LIKE :keyword', { keyword: `%${keyword}%` });
        }),
      );
    }

    if (user.role === UserRole.FIELD_ADMIN) {
      qb.andWhere('record.createdBy = :createdBy', { createdBy: user.name });
    }

    qb.orderBy('record.createdAt', 'DESC');
    qb.skip(skip).take(pageSize);

    const [list, total] = await qb.getManyAndCount();

    return {
      list,
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: number) {
    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    const attachments = await this.attachmentRepository.find({
      where: { recordId: id },
      order: { createdAt: 'DESC' },
    });

    return {
      ...record,
      attachments,
    };
  }

  async create(dto: CreateHarvestDto, user: User) {
    if (user.role !== UserRole.FIELD_ADMIN) {
      throw new ForbiddenException('只有田间管理员可以创建采收记录');
    }

    const recordNo = await this.generateRecordNo();

    const record = this.harvestRepository.create({
      ...dto,
      recordNo,
      status: HarvestStatus.PENDING,
      currentHandler: '',
      version: 1,
      createdBy: user.name,
    });

    const saved = await this.harvestRepository.save(record);

    await this.createLog(saved.id, '创建', null, saved.status, user.id, user.name, '创建采收记录');

    return saved;
  }

  async update(id: number, dto: UpdateHarvestDto, user: User) {
    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.version !== dto.version) {
      throw new BadRequestException('版本号不匹配，请刷新后重试');
    }

    if (user.role !== UserRole.FIELD_ADMIN || record.createdBy !== user.name) {
      throw new ForbiddenException('只有创建者可以更新采收记录');
    }

    if (record.status !== HarvestStatus.PENDING && record.status !== HarvestStatus.RETURNED) {
      throw new BadRequestException('当前状态不允许修改');
    }

    const { version, ...updateData } = dto;
    const updated = await this.harvestRepository.save({
      ...record,
      ...updateData,
      version: record.version + 1,
    });

    await this.createLog(id, '更新', record.status, updated.status, user.id, user.name, '更新采收记录信息');

    return updated;
  }

  async accept(id: number, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以接单');
    }

    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.PENDING) {
      throw new BadRequestException('当前状态不允许接单');
    }

    const fromStatus = record.status;
    record.status = HarvestStatus.ACCEPTED;
    record.currentHandler = user.name;
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    await this.createLog(id, '接单', fromStatus, updated.status, user.id, user.name, '农技员接单');

    return updated;
  }

  async pass(id: number, dto: PassHarvestDto, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以验收');
    }

    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.ACCEPTED) {
      throw new BadRequestException('当前状态不允许验收通过');
    }

    if (!dto.evidenceIds || dto.evidenceIds.length === 0) {
      throw new BadRequestException('验收通过必须上传至少一个证据附件');
    }

    const evidenceAttachments = await this.attachmentRepository.findByIds(dto.evidenceIds);
    const validEvidenceIds = evidenceAttachments
      .filter((a) => a.recordId === id && a.category === AttachmentCategory.EVIDENCE)
      .map((a) => a.id);

    if (validEvidenceIds.length === 0) {
      throw new BadRequestException('请提供有效的证据附件');
    }

    const fromStatus = record.status;
    record.status = HarvestStatus.PASSED;
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    await this.createLog(
      id,
      '验收通过',
      fromStatus,
      updated.status,
      user.id,
      user.name,
      dto.remark || '验收通过',
      validEvidenceIds,
    );

    return updated;
  }

  async reject(id: number, dto: RejectHarvestDto, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以退回');
    }

    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.ACCEPTED && record.status !== HarvestStatus.PASSED) {
      throw new BadRequestException('当前状态不允许退回');
    }

    const fromStatus = record.status;
    record.status = HarvestStatus.RETURNED;
    record.currentHandler = record.createdBy;
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    const exceptionReason = this.exceptionReasonRepository.create({
      recordId: id,
      type: dto.exceptionType,
      reason: dto.reason,
      operatorId: user.id,
    });
    await this.exceptionReasonRepository.save(exceptionReason);

    await this.createLog(
      id,
      '退回',
      fromStatus,
      updated.status,
      user.id,
      user.name,
      dto.remark || `${this.getExceptionTypeLabel(dto.exceptionType)}: ${dto.reason}`,
    );

    return updated;
  }

  async review(id: number, dto: ReviewHarvestDto, user: User) {
    if (user.role !== UserRole.DIRECTOR) {
      throw new ForbiddenException('只有合作社主任可以复核');
    }

    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.PASSED) {
      throw new BadRequestException('当前状态不允许复核');
    }

    const fromStatus = record.status;
    record.status = HarvestStatus.REVIEWED;
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    await this.createLog(id, '复核通过', fromStatus, updated.status, user.id, user.name, dto.remark || '主任复核通过');

    return updated;
  }

  async resubmit(id: number, dto: ResubmitHarvestDto, user: User) {
    if (user.role !== UserRole.FIELD_ADMIN) {
      throw new ForbiddenException('只有田间管理员可以重新提交');
    }

    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.RETURNED) {
      throw new BadRequestException('只有退回状态可以重新提交');
    }

    if (record.createdBy !== user.name) {
      throw new ForbiddenException('只有创建者可以重新提交');
    }

    const fromStatus = record.status;
    record.status = HarvestStatus.PENDING;
    record.currentHandler = '';
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    await this.createLog(id, '重新提交', fromStatus, updated.status, user.id, user.name, dto.remark || '重新提交审核');

    return updated;
  }

  async getLogs(id: number) {
    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    return this.processingLogRepository.find({
      where: { recordId: id },
      order: { createdAt: 'ASC' },
    });
  }

  async getAuditNotes(id: number) {
    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    return this.auditNoteRepository.find({
      where: { recordId: id },
      order: { createdAt: 'DESC' },
    });
  }

  async addAuditNote(id: number, dto: CreateAuditNoteDto, user: User) {
    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    const auditNote = this.auditNoteRepository.create({
      recordId: id,
      note: dto.note,
      authorId: user.id,
      authorName: user.name,
    });

    return this.auditNoteRepository.save(auditNote);
  }

  async getStatistics(user: User) {
    const qb = this.harvestRepository.createQueryBuilder('record');

    if (user.role === UserRole.FIELD_ADMIN) {
      qb.andWhere('record.createdBy = :createdBy', { createdBy: user.name });
    }

    const allRecords = await qb.getMany();

    const stats = {
      total: allRecords.length,
      pending: allRecords.filter((r) => r.status === HarvestStatus.PENDING).length,
      accepted: allRecords.filter((r) => r.status === HarvestStatus.ACCEPTED).length,
      passed: allRecords.filter((r) => r.status === HarvestStatus.PASSED).length,
      reviewed: allRecords.filter((r) => r.status === HarvestStatus.REVIEWED).length,
      archived: allRecords.filter((r) => r.status === HarvestStatus.ARCHIVED).length,
      lackOfMaterial: allRecords.filter((r) => r.status === HarvestStatus.LACK_OF_MATERIAL).length,
      overdue: allRecords.filter((r) => r.status === HarvestStatus.OVERDUE).length,
      returned: allRecords.filter((r) => r.status === HarvestStatus.RETURNED).length,
      abnormal: allRecords.filter((r) =>
        [HarvestStatus.LACK_OF_MATERIAL, HarvestStatus.OVERDUE, HarvestStatus.RETURNED].includes(r.status),
      ).length,
    };

    const roleStats = [
      {
        role: UserRole.FIELD_ADMIN,
        roleName: '田间管理员',
        count: allRecords.filter((r) => r.createdBy && r.status === HarvestStatus.PENDING).length,
      },
      {
        role: UserRole.AGRONOMIST,
        roleName: '农技员',
        count: allRecords.filter((r) =>
          [HarvestStatus.ACCEPTED, HarvestStatus.LACK_OF_MATERIAL, HarvestStatus.OVERDUE].includes(r.status),
        ).length,
      },
      {
        role: UserRole.DIRECTOR,
        roleName: '合作社主任',
        count: allRecords.filter((r) => r.status === HarvestStatus.PASSED).length,
      },
    ];

    return {
      statusStats: stats,
      roleStats,
    };
  }

  private async generateRecordNo(): Promise<string> {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');

    const lastRecord = await this.harvestRepository.findOne({
      where: { recordNo: Like(`HS${dateStr}%`) },
      order: { recordNo: 'DESC' },
    });

    let sequence = 1;
    if (lastRecord) {
      const lastSeq = parseInt(lastRecord.recordNo.slice(-4), 10);
      sequence = lastSeq + 1;
    }

    return `HS${dateStr}${sequence.toString().padStart(4, '0')}`;
  }

  private async createLog(
    recordId: number,
    action: string,
    fromStatus: string | null,
    toStatus: string,
    operatorId: number,
    operatorName: string,
    remark?: string,
    evidenceIds?: number[],
  ) {
    const log = this.processingLogRepository.create({
      recordId,
      action,
      fromStatus,
      toStatus,
      operatorId,
      operatorName,
      remark,
      evidenceIds,
    });
    return this.processingLogRepository.save(log);
  }

  private getExceptionTypeLabel(type: ExceptionType): string {
    const labels: Record<ExceptionType, string> = {
      [ExceptionType.MATERIAL]: '材料问题',
      [ExceptionType.TIME]: '时间问题',
      [ExceptionType.QUALITY]: '质量问题',
      [ExceptionType.OTHER]: '其他问题',
    };
    return labels[type] || type;
  }
}

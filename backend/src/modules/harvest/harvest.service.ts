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
  ExceptionTypeLabel,
  ExceptionTypeStatusMap,
} from '../../entities';
import { CreateHarvestDto } from './dto/create-harvest.dto';
import { UpdateHarvestDto } from './dto/update-harvest.dto';
import { QueryHarvestDto } from './dto/query-harvest.dto';
import { AcceptHarvestDto } from './dto/accept-harvest.dto';
import { PassHarvestDto } from './dto/pass-harvest.dto';
import { RejectHarvestDto } from './dto/reject-harvest.dto';
import { ResubmitHarvestDto } from './dto/resubmit-harvest.dto';
import { ReviewHarvestDto } from './dto/review-harvest.dto';
import { CreateAuditNoteDto } from './dto/create-audit-note.dto';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { MarkAbnormalDto } from './dto/mark-abnormal.dto';
import { BatchAcceptDto } from './dto/batch-accept.dto';
import { BatchPassDto } from './dto/batch-pass.dto';
import { BatchRejectDto } from './dto/batch-reject.dto';
import { BatchReviewDto } from './dto/batch-review.dto';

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

    const exceptionReasons = await this.exceptionReasonRepository.find({
      where: { recordId: id },
      order: { createdAt: 'DESC' },
    });

    return {
      ...record,
      attachments,
      exceptionReasons,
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

  async accept(id: number, dto: AcceptHarvestDto, user: User) {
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

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
    }
    if (record.status === HarvestStatus.PENDING && record.currentHandler && record.currentHandler !== '' && record.currentHandler !== user.name) {
      throw new BadRequestException(`该记录已被「${record.currentHandler}」接单，请刷新列表后重试`);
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

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
    }
    if (record.currentHandler && record.currentHandler !== user.name) {
      throw new BadRequestException(`该记录由「${record.currentHandler}」承接，只有承接人可以验收`);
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

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
    }
    if (record.status === HarvestStatus.ACCEPTED && record.currentHandler && record.currentHandler !== user.name) {
      throw new BadRequestException(`该记录由「${record.currentHandler}」承接，只有承接人可以退回`);
    }
    if (record.status === HarvestStatus.PASSED) {
      throw new BadRequestException('该记录已验收通过，只有合作社主任在复核环节可退回');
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
      operatorName: user.name,
      remark: dto.remark,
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

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
    }

    const fromStatus = record.status;
    record.status = HarvestStatus.REVIEWED;
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    await this.createLog(id, '复核通过', fromStatus, updated.status, user.id, user.name, dto.remark || '主任复核通过');

    return updated;
  }

  async reviewReject(id: number, dto: RejectHarvestDto, user: User) {
    if (user.role !== UserRole.DIRECTOR) {
      throw new ForbiddenException('只有合作社主任可以退回');
    }

    const record = await this.harvestRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.PASSED) {
      throw new BadRequestException('当前状态不允许复核退回');
    }

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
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
      operatorName: user.name,
      remark: dto.remark,
    });
    await this.exceptionReasonRepository.save(exceptionReason);

    await this.createLog(
      id,
      '复核退回',
      fromStatus,
      updated.status,
      user.id,
      user.name,
      dto.remark || `${ExceptionTypeLabel[dto.exceptionType]}: ${dto.reason}`,
    );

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

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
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

  getExceptionTypes() {
    return Object.values(ExceptionType).map((value) => ({
      value,
      label: ExceptionTypeLabel[value] || value,
    }));
  }

  async getAttachments(recordId: number) {
    const record = await this.harvestRepository.findOne({ where: { id: recordId } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    return this.attachmentRepository.find({
      where: { recordId },
      order: { createdAt: 'DESC' },
    });
  }

  async addAttachment(recordId: number, dto: CreateAttachmentDto, user: User) {
    const record = await this.harvestRepository.findOne({ where: { id: recordId } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    const attachment = this.attachmentRepository.create({
      recordId,
      fileName: dto.fileName,
      fileType: dto.fileType,
      fileSize: dto.fileSize,
      fileUrl: dto.fileUrl,
      category: dto.category || AttachmentCategory.OTHER,
      uploadedBy: user.name,
    });

    const saved = await this.attachmentRepository.save(attachment);

    await this.createLog(
      recordId,
      '上传附件',
      record.status,
      record.status,
      user.id,
      user.name,
      `上传附件: ${dto.fileName}`,
    );

    return saved;
  }

  async deleteAttachment(recordId: number, attachmentId: number, user: User) {
    const record = await this.harvestRepository.findOne({ where: { id: recordId } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    const attachment = await this.attachmentRepository.findOne({ where: { id: attachmentId, recordId } });
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }

    if (attachment.uploadedBy !== user.name) {
      throw new ForbiddenException('只有上传者可以删除附件');
    }

    await this.attachmentRepository.remove(attachment);

    await this.createLog(
      recordId,
      '删除附件',
      record.status,
      record.status,
      user.id,
      user.name,
      `删除附件: ${attachment.fileName}`,
    );

    return { success: true };
  }

  async getExceptionReasons(recordId: number) {
    const record = await this.harvestRepository.findOne({ where: { id: recordId } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    return this.exceptionReasonRepository.find({
      where: { recordId },
      order: { createdAt: 'DESC' },
    });
  }

  async markAbnormal(recordId: number, dto: MarkAbnormalDto, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以标记异常');
    }

    const record = await this.harvestRepository.findOne({ where: { id: recordId } });
    if (!record) {
      throw new NotFoundException('采收记录不存在');
    }

    if (record.status !== HarvestStatus.ACCEPTED) {
      throw new BadRequestException('当前状态不允许标记异常');
    }

    if (dto.version !== undefined && record.version !== dto.version) {
      throw new BadRequestException(`版本冲突：当前页面版本(${dto.version})已过期，最新版本(${record.version})，请刷新后重试`);
    }
    if (record.currentHandler && record.currentHandler !== user.name) {
      throw new BadRequestException(`该记录由「${record.currentHandler}」承接，只有承接人可以标记异常`);
    }

    const targetStatus = ExceptionTypeStatusMap[dto.exceptionType];
    if (!targetStatus) {
      throw new BadRequestException('该异常类型不能用于标记异常状态');
    }

    const fromStatus = record.status;
    record.status = targetStatus as HarvestStatus;
    record.version += 1;

    const updated = await this.harvestRepository.save(record);

    const exceptionReason = this.exceptionReasonRepository.create({
      recordId,
      type: dto.exceptionType,
      reason: dto.reason,
      operatorId: user.id,
      operatorName: user.name,
      remark: dto.remark,
    });
    await this.exceptionReasonRepository.save(exceptionReason);

    await this.createLog(
      recordId,
      '标记异常',
      fromStatus,
      updated.status,
      user.id,
      user.name,
      dto.remark || `${ExceptionTypeLabel[dto.exceptionType]}: ${dto.reason}`,
    );

    return updated;
  }

  async batchAccept(dto: BatchAcceptDto, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以批量接单');
    }

    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const recordId of dto.recordIds) {
      let record: HarvestRecord | null = null;
      let originalStatus = '';
      try {
        record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          failCount++;
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: '采收记录不存在' });
          continue;
        }

        originalStatus = record.status;

        if (record.status !== HarvestStatus.PENDING) {
          failCount++;
          const failMessage = '当前状态不允许接单';
          await this.createLog(
            recordId,
            '批量接单失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量接单失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量接单失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        if (record.currentHandler && record.currentHandler !== '' && record.currentHandler !== user.name) {
          failCount++;
          const failMessage = `该记录已被「${record.currentHandler}」接单`;
          await this.createLog(
            recordId,
            '批量接单失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量接单失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量接单失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        const fromStatus = record.status;
        record.status = HarvestStatus.ACCEPTED;
        record.currentHandler = user.name;
        record.version += 1;

        const updated = await this.harvestRepository.save(record);

        await this.createLog(
          recordId,
          '批量接单',
          fromStatus,
          updated.status,
          user.id,
          user.name,
          '农技员批量接单',
        );

        successCount++;
        results.push({ recordId, recordNo: record.recordNo, success: true, fromStatus, toStatus: updated.status, message: '批量接单成功' });
      } catch (e) {
        failCount++;
        if (record) {
          await this.createLog(
            recordId,
            '批量接单失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量接单失败: ${e.message || '处理失败'}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量接单失败: ${e.message || '处理失败'}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: e.message || '处理失败' });
        } else {
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: e.message || '处理失败' });
        }
      }
    }

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
    };
  }

  async batchPass(dto: BatchPassDto, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以批量验收');
    }

    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const recordId of dto.recordIds) {
      let record: HarvestRecord | null = null;
      let originalStatus = '';
      try {
        record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          failCount++;
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: '采收记录不存在' });
          continue;
        }

        originalStatus = record.status;

        if (record.status !== HarvestStatus.ACCEPTED) {
          failCount++;
          const failMessage = '当前状态不允许验收';
          await this.createLog(
            recordId,
            '批量验收失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量验收失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量验收失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        if (record.currentHandler && record.currentHandler !== user.name) {
          failCount++;
          const failMessage = `该记录由「${record.currentHandler}」承接，只有承接人可以验收`;
          await this.createLog(
            recordId,
            '批量验收失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量验收失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量验收失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        const evidenceAttachments = await this.attachmentRepository.find({
          where: { recordId, category: AttachmentCategory.EVIDENCE },
        });

        if (evidenceAttachments.length === 0) {
          failCount++;
          const failMessage = '该记录下没有证据附件，请先上传';
          await this.createLog(
            recordId,
            '批量验收失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量验收失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量验收失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        const validEvidenceIds = evidenceAttachments.map((a) => a.id);

        const fromStatus = record.status;
        record.status = HarvestStatus.PASSED;
        record.version += 1;

        const updated = await this.harvestRepository.save(record);

        await this.createLog(
          recordId,
          '批量验收通过',
          fromStatus,
          updated.status,
          user.id,
          user.name,
          dto.remark || '批量验收通过',
          validEvidenceIds,
        );

        successCount++;
        results.push({ recordId, recordNo: record.recordNo, success: true, fromStatus, toStatus: updated.status, message: '批量验收通过' });
      } catch (e) {
        failCount++;
        if (record) {
          await this.createLog(
            recordId,
            '批量验收失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量验收失败: ${e.message || '处理失败'}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量验收失败: ${e.message || '处理失败'}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: e.message || '处理失败' });
        } else {
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: e.message || '处理失败' });
        }
      }
    }

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
    };
  }

  async batchReject(dto: BatchRejectDto, user: User) {
    if (user.role !== UserRole.AGRONOMIST) {
      throw new ForbiddenException('只有农技员可以批量退回');
    }

    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const recordId of dto.recordIds) {
      let record: HarvestRecord | null = null;
      let originalStatus = '';
      try {
        record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          failCount++;
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: '采收记录不存在' });
          continue;
        }

        originalStatus = record.status;

        if (record.status !== HarvestStatus.ACCEPTED && record.status !== HarvestStatus.PASSED) {
          failCount++;
          const failMessage = '当前状态不允许退回';
          await this.createLog(
            recordId,
            '批量退回失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量退回失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量退回失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        if (record.status === HarvestStatus.ACCEPTED && record.currentHandler && record.currentHandler !== user.name) {
          failCount++;
          const failMessage = `该记录由「${record.currentHandler}」承接，只有承接人可以退回`;
          await this.createLog(
            recordId,
            '批量退回失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量退回失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量退回失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        if (record.status === HarvestStatus.PASSED) {
          failCount++;
          const failMessage = '该记录已验收通过，只有合作社主任在复核环节可退回';
          await this.createLog(
            recordId,
            '批量退回失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量退回失败: ${failMessage}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量退回失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        const fromStatus = record.status;
        record.status = HarvestStatus.RETURNED;
        record.currentHandler = record.createdBy;
        record.version += 1;

        const updated = await this.harvestRepository.save(record);

        const exceptionReason = this.exceptionReasonRepository.create({
          recordId,
          type: dto.exceptionType,
          reason: dto.reason,
          operatorId: user.id,
          operatorName: user.name,
          remark: dto.remark,
        });
        await this.exceptionReasonRepository.save(exceptionReason);

        await this.createLog(
          recordId,
          '批量退回',
          fromStatus,
          updated.status,
          user.id,
          user.name,
          dto.remark || `${ExceptionTypeLabel[dto.exceptionType]}: ${dto.reason}`,
        );

        successCount++;
        results.push({ recordId, recordNo: record.recordNo, success: true, fromStatus, toStatus: updated.status, message: '批量退回成功' });
      } catch (e) {
        failCount++;
        if (record) {
          await this.createLog(
            recordId,
            '批量退回失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量退回失败: ${e.message || '处理失败'}`,
          );
          const auditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量退回失败: ${e.message || '处理失败'}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(auditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: e.message || '处理失败' });
        } else {
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: e.message || '处理失败' });
        }
      }
    }

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
    };
  }

  async batchReview(dto: BatchReviewDto, user: User) {
    if (user.role !== UserRole.DIRECTOR) {
      throw new ForbiddenException('只有合作社主任可以批量复核');
    }

    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const recordId of dto.recordIds) {
      let record: HarvestRecord | null = null;
      let originalStatus = '';
      try {
        record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          failCount++;
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: '采收记录不存在' });
          continue;
        }

        originalStatus = record.status;

        if (record.status !== HarvestStatus.PASSED) {
          failCount++;
          const failMessage = '当前状态不允许复核';
          await this.createLog(
            recordId,
            '批量复核失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量复核失败: ${failMessage}`,
          );
          const failAuditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量复核失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(failAuditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        const fromStatus = record.status;
        record.status = HarvestStatus.REVIEWED;
        record.version += 1;

        const updated = await this.harvestRepository.save(record);

        await this.createLog(
          recordId,
          '批量复核通过',
          fromStatus,
          updated.status,
          user.id,
          user.name,
          dto.remark || '批量复核通过',
        );

        const auditNote = this.auditNoteRepository.create({
          recordId,
          note: `批量复核通过${dto.remark ? '，备注：' + dto.remark : ''}`,
          authorId: user.id,
          authorName: user.name,
        });
        await this.auditNoteRepository.save(auditNote);

        successCount++;
        results.push({ recordId, recordNo: record.recordNo, success: true, fromStatus, toStatus: updated.status, message: '批量复核通过' });
      } catch (e) {
        failCount++;
        if (record) {
          await this.createLog(
            recordId,
            '批量复核失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量复核失败: ${e.message || '处理失败'}`,
          );
          const failAuditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量复核失败: ${e.message || '处理失败'}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(failAuditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: e.message || '处理失败' });
        } else {
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: e.message || '处理失败' });
        }
      }
    }

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
    };
  }

  async batchReviewReject(dto: BatchRejectDto, user: User) {
    if (user.role !== UserRole.DIRECTOR) {
      throw new ForbiddenException('只有合作社主任可以批量复核退回');
    }

    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const recordId of dto.recordIds) {
      let record: HarvestRecord | null = null;
      let originalStatus = '';
      try {
        record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          failCount++;
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: '采收记录不存在' });
          continue;
        }

        originalStatus = record.status;

        if (record.status !== HarvestStatus.PASSED) {
          failCount++;
          const failMessage = '当前状态不允许复核退回';
          await this.createLog(
            recordId,
            '批量复核退回失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量复核退回失败: ${failMessage}`,
          );
          const failAuditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量复核退回失败: ${failMessage}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(failAuditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: failMessage });
          continue;
        }

        const fromStatus = record.status;
        record.status = HarvestStatus.RETURNED;
        record.currentHandler = record.createdBy;
        record.version += 1;

        const updated = await this.harvestRepository.save(record);

        const exceptionReason = this.exceptionReasonRepository.create({
          recordId,
          type: dto.exceptionType,
          reason: dto.reason,
          operatorId: user.id,
          operatorName: user.name,
          remark: dto.remark,
        });
        await this.exceptionReasonRepository.save(exceptionReason);

        await this.createLog(
          recordId,
          '批量复核退回',
          fromStatus,
          updated.status,
          user.id,
          user.name,
          dto.remark || `${ExceptionTypeLabel[dto.exceptionType]}: ${dto.reason}`,
        );

        const auditNote = this.auditNoteRepository.create({
          recordId,
          note: `批量复核退回，原因：${ExceptionTypeLabel[dto.exceptionType]}: ${dto.reason}${dto.remark ? '，备注：' + dto.remark : ''}`,
          authorId: user.id,
          authorName: user.name,
        });
        await this.auditNoteRepository.save(auditNote);

        successCount++;
        results.push({ recordId, recordNo: record.recordNo, success: true, fromStatus, toStatus: updated.status, message: '批量复核退回成功' });
      } catch (e) {
        failCount++;
        if (record) {
          await this.createLog(
            recordId,
            '批量复核退回失败',
            originalStatus,
            originalStatus,
            user.id,
            user.name,
            `批量复核退回失败: ${e.message || '处理失败'}`,
          );
          const failAuditNote = this.auditNoteRepository.create({
            recordId,
            note: `批量复核退回失败: ${e.message || '处理失败'}`,
            authorId: user.id,
            authorName: user.name,
          });
          await this.auditNoteRepository.save(failAuditNote);
          results.push({ recordId, recordNo: record.recordNo, success: false, fromStatus: originalStatus, toStatus: originalStatus, message: e.message || '处理失败' });
        } else {
          results.push({ recordId, recordNo: '-', success: false, fromStatus: '', toStatus: '', message: e.message || '处理失败' });
        }
      }
    }

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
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

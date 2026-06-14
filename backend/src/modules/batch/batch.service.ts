import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Like } from 'typeorm';
import {
  ImportBatch,
  BatchStatus,
  ImportRecord,
  ImportRecordStatus,
  HarvestRecord,
  HarvestStatus,
  User,
  UserRole,
  AuditNote,
  ProcessingLog,
} from '../../entities';
import { BatchImportDto } from './dto/batch-import.dto';
import { BatchChangeStatusDto } from './dto/batch-change-status.dto';
import { BatchAuditDto } from './dto/batch-audit.dto';
import { QueryBatchDto } from './dto/query-batch.dto';

@Injectable()
export class BatchService {
  constructor(
    @InjectRepository(ImportBatch)
    private batchRepository: Repository<ImportBatch>,
    @InjectRepository(ImportRecord)
    private importRecordRepository: Repository<ImportRecord>,
    @InjectRepository(HarvestRecord)
    private harvestRepository: Repository<HarvestRecord>,
    @InjectRepository(AuditNote)
    private auditNoteRepository: Repository<AuditNote>,
    @InjectRepository(ProcessingLog)
    private processingLogRepository: Repository<ProcessingLog>,
    private dataSource: DataSource,
  ) {}

  async import(dto: BatchImportDto, user: User) {
    if (user.role !== UserRole.FIELD_ADMIN) {
      throw new ForbiddenException('只有田间管理员可以批量导入');
    }

    const batchNo = await this.generateBatchNo();

    const batch = this.batchRepository.create({
      batchNo,
      source: dto.source,
      totalCount: dto.items.length,
      successCount: 0,
      failCount: 0,
      status: BatchStatus.PROCESSING,
      importedBy: user.name,
      remark: dto.remark,
    });

    const savedBatch = await this.batchRepository.save(batch);

    const results: Array<{ rowNo: number; recordNo?: string; success: boolean; errorMessage?: string; recordId?: number }> = [];

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < dto.items.length; i++) {
      const item = dto.items[i];
      const rowNo = i + 1;

      try {
        const quantity = parseFloat(item.quantity);
        if (isNaN(quantity)) {
          throw new Error('数量格式错误');
        }

        if (!item.title || !item.cropType || !item.unit || !item.harvestDate || !item.fieldLocation) {
          throw new Error('必填字段缺失');
        }

        let recordNo = item.recordNo;
        if (!recordNo) {
          recordNo = await this.generateRecordNo();
        }

        const existingRecord = await this.harvestRepository.findOne({ where: { recordNo } });
        if (existingRecord) {
          throw new Error('记录编号已存在');
        }

        const harvestRecord = this.harvestRepository.create({
          recordNo,
          title: item.title,
          cropType: item.cropType,
          quantity,
          unit: item.unit,
          harvestDate: item.harvestDate,
          fieldLocation: item.fieldLocation,
          status: HarvestStatus.PENDING,
          currentHandler: '',
          version: 1,
          createdBy: user.name,
          remark: item.remark,
        });

        const savedRecord = await this.harvestRepository.save(harvestRecord);

        const importRecord = this.importRecordRepository.create({
          batchId: savedBatch.id,
          rowNo,
          recordNo,
          rawData: JSON.stringify(item),
          status: ImportRecordStatus.SUCCESS,
          recordId: savedRecord.id,
        });
        await this.importRecordRepository.save(importRecord);

        const log = this.processingLogRepository.create({
          recordId: savedRecord.id,
          action: '批量导入',
          fromStatus: null,
          toStatus: HarvestStatus.PENDING,
          operatorId: user.id,
          operatorName: user.name,
          remark: `通过批次 ${batchNo} 批量导入`,
        });
        await this.processingLogRepository.save(log);

        successCount++;
        results.push({ rowNo, recordNo, success: true, recordId: savedRecord.id });
      } catch (e) {
        failCount++;
        const errorMessage = e.message || '导入失败';

        const importRecord = this.importRecordRepository.create({
          batchId: savedBatch.id,
          rowNo,
          recordNo: item.recordNo || '',
          rawData: JSON.stringify(item),
          status: ImportRecordStatus.FAILED,
          errorMessage,
        });
        await this.importRecordRepository.save(importRecord);

        results.push({ rowNo, recordNo: item.recordNo, success: false, errorMessage });
      }
    }

    savedBatch.successCount = successCount;
    savedBatch.failCount = failCount;
    savedBatch.status = failCount === 0 ? BatchStatus.COMPLETED : BatchStatus.FAILED;
    await this.batchRepository.save(savedBatch);

    return {
      batchId: savedBatch.id,
      batchNo: savedBatch.batchNo,
      totalCount: savedBatch.totalCount,
      successCount,
      failCount,
      results,
    };
  }

  async findAll(query: QueryBatchDto) {
    const { page = 1, pageSize = 10 } = query;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.batchRepository.findAndCount({
      order: { importedAt: 'DESC' },
      skip,
      take: pageSize,
    });

    return {
      list,
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: number) {
    const batch = await this.batchRepository.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('批次不存在');
    }

    const records = await this.importRecordRepository.find({
      where: { batchId: id },
      order: { rowNo: 'ASC' },
    });

    return {
      ...batch,
      records,
    };
  }

  async getDiff(id: number) {
    const batch = await this.batchRepository.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('批次不存在');
    }

    const importRecords = await this.importRecordRepository.find({
      where: { batchId: id, status: ImportRecordStatus.SUCCESS },
    });

    const recordIds = importRecords.filter((r) => r.recordId).map((r) => r.recordId);
    const harvestRecords = await this.harvestRepository.findByIds(recordIds);

    const diffs = [];
    for (const importRecord of importRecords) {
      const harvestRecord = harvestRecords.find((h) => h.id === importRecord.recordId);
      const rawData = JSON.parse(importRecord.rawData);

      diffs.push({
        importRecordId: importRecord.id,
        recordId: importRecord.recordId,
        recordNo: importRecord.recordNo,
        rawData,
        currentData: harvestRecord
          ? {
              title: harvestRecord.title,
              cropType: harvestRecord.cropType,
              quantity: harvestRecord.quantity,
              unit: harvestRecord.unit,
              harvestDate: harvestRecord.harvestDate,
              fieldLocation: harvestRecord.fieldLocation,
              status: harvestRecord.status,
              version: harvestRecord.version,
            }
          : null,
        hasChanges: harvestRecord ? harvestRecord.version > 1 : false,
      });
    }

    return {
      batchId: batch.id,
      batchNo: batch.batchNo,
      diffs,
    };
  }

  async retry(id: number, user: User) {
    if (user.role !== UserRole.FIELD_ADMIN) {
      throw new ForbiddenException('只有田间管理员可以重试失败的导入');
    }

    const batch = await this.batchRepository.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('批次不存在');
    }

    const failedRecords = await this.importRecordRepository.find({
      where: { batchId: id, status: ImportRecordStatus.FAILED },
      order: { rowNo: 'ASC' },
    });

    if (failedRecords.length === 0) {
      throw new BadRequestException('没有失败的记录可以重试');
    }

    const results = [];
    let newSuccessCount = 0;

    for (const failedRecord of failedRecords) {
      try {
        const rawData = JSON.parse(failedRecord.rawData);
        const quantity = parseFloat(rawData.quantity);

        if (isNaN(quantity)) {
          throw new Error('数量格式错误');
        }

        let recordNo = rawData.recordNo;
        if (!recordNo) {
          recordNo = await this.generateRecordNo();
        }

        const existingRecord = await this.harvestRepository.findOne({ where: { recordNo } });
        if (existingRecord) {
          throw new Error('记录编号已存在');
        }

        const harvestRecord = this.harvestRepository.create({
          recordNo,
          title: rawData.title,
          cropType: rawData.cropType,
          quantity,
          unit: rawData.unit,
          harvestDate: rawData.harvestDate,
          fieldLocation: rawData.fieldLocation,
          status: HarvestStatus.PENDING,
          currentHandler: '',
          version: 1,
          createdBy: user.name,
          remark: rawData.remark,
        });

        const savedRecord = await this.harvestRepository.save(harvestRecord);

        failedRecord.status = ImportRecordStatus.SUCCESS;
        failedRecord.recordId = savedRecord.id;
        failedRecord.errorMessage = null;
        await this.importRecordRepository.save(failedRecord);

        const log = this.processingLogRepository.create({
          recordId: savedRecord.id,
          action: '批量导入重试',
          fromStatus: null,
          toStatus: HarvestStatus.PENDING,
          operatorId: user.id,
          operatorName: user.name,
          remark: `批次 ${batch.batchNo} 重试导入成功`,
        });
        await this.processingLogRepository.save(log);

        newSuccessCount++;
        results.push({
          rowNo: failedRecord.rowNo,
          recordNo,
          success: true,
          recordId: savedRecord.id,
        });
      } catch (e) {
        failedRecord.errorMessage = e.message || '重试失败';
        await this.importRecordRepository.save(failedRecord);

        results.push({
          rowNo: failedRecord.rowNo,
          recordNo: failedRecord.recordNo,
          success: false,
          errorMessage: e.message || '重试失败',
        });
      }
    }

    batch.successCount += newSuccessCount;
    batch.failCount -= newSuccessCount;
    if (batch.failCount === 0) {
      batch.status = BatchStatus.COMPLETED;
    }
    await this.batchRepository.save(batch);

    return {
      batchId: batch.id,
      batchNo: batch.batchNo,
      retryCount: failedRecords.length,
      successCount: newSuccessCount,
      failCount: failedRecords.length - newSuccessCount,
      results,
    };
  }

  async batchAudit(dto: BatchAuditDto, user: User) {
    if (user.role !== UserRole.DIRECTOR) {
      throw new ForbiddenException('只有合作社主任可以批量审计');
    }

    const results = [];

    for (const recordId of dto.recordIds) {
      try {
        const record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          results.push({ recordId, success: false, message: '记录不存在' });
          continue;
        }

        if (record.status !== HarvestStatus.PASSED) {
          results.push({ recordId, success: false, message: '当前状态不允许复核' });
          continue;
        }

        const fromStatus = record.status;
        record.status = HarvestStatus.REVIEWED;
        record.version += 1;
        await this.harvestRepository.save(record);

        const auditNote = this.auditNoteRepository.create({
          recordId,
          note: dto.note || '批量复核通过',
          authorId: user.id,
          authorName: user.name,
        });
        await this.auditNoteRepository.save(auditNote);

        const log = this.processingLogRepository.create({
          recordId,
          action: '批量复核',
          fromStatus,
          toStatus: HarvestStatus.REVIEWED,
          operatorId: user.id,
          operatorName: user.name,
          remark: dto.note || '批量复核通过',
        });
        await this.processingLogRepository.save(log);

        results.push({ recordId, success: true, message: '复核通过' });
      } catch (e) {
        results.push({ recordId, success: false, message: e.message });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
    };
  }

  async batchChangeStatus(dto: BatchChangeStatusDto, user: User) {
    if (user.role !== UserRole.DIRECTOR) {
      throw new ForbiddenException('只有合作社主任可以批量变更状态');
    }

    const results = [];

    for (const recordId of dto.recordIds) {
      try {
        const record = await this.harvestRepository.findOne({ where: { id: recordId } });
        if (!record) {
          results.push({ recordId, success: false, message: '记录不存在' });
          continue;
        }

        const fromStatus = record.status;
        record.status = dto.targetStatus;
        record.version += 1;
        await this.harvestRepository.save(record);

        const log = this.processingLogRepository.create({
          recordId,
          action: '批量状态变更',
          fromStatus,
          toStatus: dto.targetStatus,
          operatorId: user.id,
          operatorName: user.name,
          remark: dto.remark || '批量变更状态',
        });
        await this.processingLogRepository.save(log);

        results.push({ recordId, success: true, fromStatus, toStatus: dto.targetStatus });
      } catch (e) {
        results.push({ recordId, success: false, message: e.message });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    return {
      total: dto.recordIds.length,
      successCount,
      failCount,
      results,
    };
  }

  private async generateBatchNo(): Promise<string> {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');

    const lastBatch = await this.batchRepository.findOne({
      where: { batchNo: Like(`BATCH${dateStr}%`) },
      order: { batchNo: 'DESC' },
    });

    let sequence = 1;
    if (lastBatch) {
      const lastSeq = parseInt(lastBatch.batchNo.slice(-4), 10);
      sequence = lastSeq + 1;
    }

    return `BATCH${dateStr}${sequence.toString().padStart(4, '0')}`;
  }

  private async generateRecordNo(): Promise<string> {
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');

    const lastRecord = await this.harvestRepository
      .createQueryBuilder('record')
      .where('record.recordNo LIKE :pattern', { pattern: `HS${dateStr}%` })
      .orderBy('record.recordNo', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastRecord) {
      const lastSeq = parseInt(lastRecord.recordNo.slice(-4), 10);
      sequence = lastSeq + 1;
    }

    return `HS${dateStr}${sequence.toString().padStart(4, '0')}`;
  }
}

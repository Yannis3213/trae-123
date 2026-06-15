import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ImportBatch } from '../../entities/import-batch.entity';
import { ImportBatchItem } from '../../entities/import-batch-item.entity';
import { CertReceipt } from '../../entities/cert-receipt.entity';
import { ProcessRecord } from '../../entities/process-record.entity';
import { User } from '../../entities/user.entity';
import { CertStatus } from '../../common/enums/cert-status.enum';
import { Source } from '../../common/enums/source.enum';
import { ImportBatchSource } from '../../common/enums/import-batch-source.enum';
import { ImportBatchStatus } from '../../common/enums/import-batch-status.enum';
import { ActionType } from '../../common/enums/action-type.enum';
import { UserRole } from '../../common/enums/role.enum';
import { CreateImportBatchDto, ConfirmImportDto, ImportDataItemDto } from './import.dto';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';

@Injectable()
export class ImportService {
  constructor(
    @InjectRepository(ImportBatch)
    private importBatchRepository: Repository<ImportBatch>,
    @InjectRepository(ImportBatchItem)
    private importBatchItemRepository: Repository<ImportBatchItem>,
    @InjectRepository(CertReceipt)
    private certReceiptRepository: Repository<CertReceipt>,
    @InjectRepository(ProcessRecord)
    private processRecordRepository: Repository<ProcessRecord>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private dataSource: DataSource,
  ) {}

  async createBatch(dto: CreateImportBatchDto, user: CurrentUserPayload) {
    if (user.role === UserRole.APPROVAL_OFFICER) {
      throw new ForbiddenException('审批科员无导入权限');
    }

    const existingBatch = await this.importBatchRepository.findOne({
      where: { batchNo: dto.batchNo },
    });
    if (existingBatch) {
      throw new ConflictException(`批次号 ${dto.batchNo} 已存在`);
    }

    const batch = new ImportBatch();
    batch.batchNo = dto.batchNo;
    batch.source = dto.source || ImportBatchSource.OFFLINE_LEDGER;
    batch.fileName = dto.fileName || null;
    batch.totalCount = dto.items.length;
    batch.successCount = 0;
    batch.failCount = 0;
    batch.importedBy = user.id;
    batch.remark = dto.remark || null;
    batch.status = ImportBatchStatus.PROCESSING;

    const savedBatch = await this.importBatchRepository.save(batch);

    const duplicates = [];
    const conflicts = [];
    let successCount = 0;
    let failCount = 0;
    const batchItems = [];

    for (let i = 0; i < dto.items.length; i++) {
      const itemData = dto.items[i];
      const batchItem = new ImportBatchItem();
      batchItem.batchId = savedBatch.id;
      batchItem.rowIndex = i + 1;
      batchItem.setOriginalDataObj(itemData);

      const existingReceipt = await this.certReceiptRepository.findOne({
        where: { receiptNo: itemData.receiptNo },
      });

      if (existingReceipt) {
        if (existingReceipt.importBatchId === savedBatch.id) {
          duplicates.push({
            rowIndex: i + 1,
            receiptNo: itemData.receiptNo,
            type: 'DUPLICATE_IN_BATCH',
            message: '同一批次内重复单据号',
          });
          batchItem.success = false;
          batchItem.errorMessage = '批次内重复回填：同一批次出现重复单据号';
          failCount++;
        } else if (!dto.confirmOverride) {
          const hasStatusConflict = existingReceipt.status !== CertStatus.DRAFT;
          if (hasStatusConflict) {
            conflicts.push({
              rowIndex: i + 1,
              receiptNo: itemData.receiptNo,
              type: 'STATUS_CONFLICT',
              existingStatus: existingReceipt.status,
              offlineData: itemData,
              message: `线上线下状态冲突（线上:${existingReceipt.status}），需带 confirmOverride=true 确认覆盖`,
            });
          } else {
            duplicates.push({
              rowIndex: i + 1,
              receiptNo: itemData.receiptNo,
              type: 'DUPLICATE_RECEIPT_NO',
              message: '单据号已存在，需带 confirmOverride=true 确认覆盖',
            });
          }
          batchItem.success = false;
          batchItem.errorMessage = hasStatusConflict
            ? `线上线下状态冲突（线上:${existingReceipt.status}），需确认覆盖`
            : '单据号已存在，需确认覆盖';
          failCount++;
        } else {
          try {
            const updated = await this.updateExistingReceipt(existingReceipt, itemData, user);
            batchItem.certReceiptId = updated.id;
            batchItem.success = true;
            successCount++;
          } catch (e: any) {
            batchItem.success = false;
            batchItem.errorMessage = e.message || '更新失败';
            failCount++;
          }
        }
      } else {
        try {
          const created = await this.createReceiptFromImport(itemData, savedBatch.id, user);
          batchItem.certReceiptId = created.id;
          batchItem.success = true;
          successCount++;
        } catch (e: any) {
          batchItem.success = false;
          batchItem.errorMessage = e.message || '创建失败';
          failCount++;
        }
      }

      const savedItem = await this.importBatchItemRepository.save(batchItem);
      batchItems.push(savedItem);
    }

    if (successCount > 0 && failCount === 0) {
      savedBatch.status = ImportBatchStatus.COMPLETED;
    } else if (successCount > 0 && failCount > 0) {
      savedBatch.status = ImportBatchStatus.PARTIAL_SUCCESS;
    } else if (successCount === 0 && failCount > 0) {
      savedBatch.status = ImportBatchStatus.PROCESSING;
    }
    savedBatch.successCount = successCount;
    savedBatch.failCount = failCount;
    await this.importBatchRepository.save(savedBatch);

    const receiptItems = await Promise.all(batchItems.map(async (savedItem) => {
      let receiptNo = null;
      if (savedItem.certReceiptId) {
        const receipt = await this.certReceiptRepository.findOne({ where: { id: savedItem.certReceiptId } });
        receiptNo = receipt?.receiptNo || null;
      }
      return {
        id: savedItem.id,
        rowIndex: savedItem.rowIndex,
        certReceiptId: savedItem.certReceiptId,
        receiptNo,
        success: savedItem.success,
        errorMessage: savedItem.errorMessage,
      };
    }));

    return {
      id: savedBatch.id,
      batchNo: savedBatch.batchNo,
      source: savedBatch.source,
      totalCount: savedBatch.totalCount,
      successCount,
      failCount,
      status: savedBatch.status,
      duplicates,
      conflicts,
      items: receiptItems,
      importedAt: savedBatch.importedAt,
    };
  }

  private async createReceiptFromImport(
    itemData: ImportDataItemDto,
    batchId: number,
    user: CurrentUserPayload,
  ): Promise<CertReceipt> {
    return this.dataSource.transaction(async (manager) => {
      const cr = new CertReceipt();
      cr.receiptNo = itemData.receiptNo;
      cr.certType = itemData.certType;
      cr.certName = itemData.certName;
      cr.certNo = itemData.certNo;
      cr.recipientName = itemData.recipientName;
      cr.recipientIdCard = itemData.recipientIdCard;
      cr.recipientPhone = itemData.recipientPhone || null;
      cr.receiveAddress = itemData.receiveAddress || null;
      cr.status = CertStatus.DRAFT;
      cr.priority = itemData.priority || 'MEDIUM';
      cr.deadline = itemData.deadline ? new Date(itemData.deadline) : null;
      cr.responsiblePersonId = itemData.responsiblePersonId || null;
      cr.currentHandlerId = itemData.currentHandlerId || null;
      cr.setExceptionTagsList(itemData.exceptionTags || []);
      cr.source = Source.IMPORT_OFFLINE;
      cr.importBatchId = batchId;
      cr.version = 1;

      const saved = await manager.save(CertReceipt, cr);

      const pr = new ProcessRecord();
      pr.certReceiptId = saved.id;
      pr.actionType = ActionType.IMPORT_CREATE;
      pr.fromStatus = null;
      pr.toStatus = CertStatus.DRAFT;
      pr.operatorId = user.id;
      pr.operatorName = user.realName;
      pr.processResult = `离线导入创建（批次:${batchId}）`;
      pr.version = 1;
      pr.processedAt = new Date();
      pr.evidenceFiles = '[]';
      await manager.save(ProcessRecord, pr);

      return saved;
    });
  }

  private async updateExistingReceipt(
    existing: CertReceipt,
    itemData: ImportDataItemDto,
    user: CurrentUserPayload,
  ): Promise<CertReceipt> {
    return this.dataSource.transaction(async (manager) => {
      existing.certType = itemData.certType;
      existing.certName = itemData.certName;
      existing.certNo = itemData.certNo;
      existing.recipientName = itemData.recipientName;
      existing.recipientIdCard = itemData.recipientIdCard;
      existing.recipientPhone = itemData.recipientPhone || existing.recipientPhone;
      existing.receiveAddress = itemData.receiveAddress || existing.receiveAddress;
      if (itemData.priority) existing.priority = itemData.priority;
      if (itemData.deadline) existing.deadline = new Date(itemData.deadline);
      if (itemData.responsiblePersonId !== undefined) {
        existing.responsiblePersonId = itemData.responsiblePersonId;
      }
      if (itemData.currentHandlerId !== undefined) {
        existing.currentHandlerId = itemData.currentHandlerId;
      }
      if (itemData.exceptionTags) {
        existing.setExceptionTagsList(itemData.exceptionTags);
      }
      existing.source = Source.IMPORT_OFFLINE;
      existing.version = existing.version + 1;

      const saved = await manager.save(CertReceipt, existing);

      const pr = new ProcessRecord();
      pr.certReceiptId = saved.id;
      pr.actionType = ActionType.IMPORT_OVERRIDE;
      pr.fromStatus = existing.status;
      pr.toStatus = existing.status;
      pr.operatorId = user.id;
      pr.operatorName = user.realName;
      pr.processResult = `离线导入覆盖更新`;
      pr.version = existing.version;
      pr.processedAt = new Date();
      pr.evidenceFiles = '[]';
      await manager.save(ProcessRecord, pr);

      return saved;
    });
  }

  async findAll() {
    const batches = await this.importBatchRepository.find({
      order: { importedAt: 'DESC' },
    });

    const results = [];
    for (const b of batches) {
      const importer = await this.userRepository.findOne({
        where: { id: b.importedBy },
      });
      results.push({
        ...b,
        importedByName: importer?.realName || null,
      });
    }
    return results;
  }

  async findOne(id: number) {
    const batch = await this.importBatchRepository.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('导入批次不存在');
    }

    const items = await this.importBatchItemRepository.find({
      where: { batchId: id },
      order: { rowIndex: 'ASC' },
    });

    const importer = await this.userRepository.findOne({
      where: { id: batch.importedBy },
    });

    const itemsWithReceiptNo = await Promise.all(items.map(async (item) => {
      let receiptNo = null;
      if (item.certReceiptId) {
        const receipt = await this.certReceiptRepository.findOne({ where: { id: item.certReceiptId } });
        receiptNo = receipt?.receiptNo || null;
      }
      return {
        ...item,
        originalData: item.getOriginalDataObj(),
        receiptNo,
      };
    }));

    const duplicateList = [];
    const conflictList = [];
    for (const item of items) {
      if (!item.success && !item.skipped && item.errorMessage) {
        if (item.errorMessage.includes('重复')) {
          const originalData = item.getOriginalDataObj();
          duplicateList.push({
            id: item.id,
            rowIndex: item.rowIndex,
            receiptNo: originalData?.receiptNo || null,
            errorMessage: item.errorMessage,
            originalData,
            failReason: item.errorMessage,
          });
        } else if (item.errorMessage.includes('冲突')) {
          const originalData = item.getOriginalDataObj();
          conflictList.push({
            id: item.id,
            rowIndex: item.rowIndex,
            receiptNo: originalData?.receiptNo || null,
            errorMessage: item.errorMessage,
            originalData,
            failReason: item.errorMessage,
          });
        }
      }
    }

    return {
      ...batch,
      importedByName: importer?.realName || null,
      items: itemsWithReceiptNo,
      duplicateList,
      conflictList,
    };
  }

  async retry(id: number, user: CurrentUserPayload, itemIds?: number[]) {
    if (user.role === UserRole.APPROVAL_OFFICER) {
      throw new ForbiddenException('审批科员无重试权限');
    }

    const batch = await this.importBatchRepository.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('导入批次不存在');
    }

    let failedItems = await this.importBatchItemRepository.find({
      where: { batchId: id, success: false },
    });

    if (itemIds && itemIds.length > 0) {
      failedItems = failedItems.filter((item) => itemIds.includes(item.id));
    }

    let retrySuccess = 0;
    let retryFail = 0;
    let retrySkipped = 0;
    const results = [];

    for (const batchItem of failedItems) {
      const itemData = batchItem.getOriginalDataObj();
      if (!itemData || !itemData.receiptNo) {
        results.push({
          rowIndex: batchItem.rowIndex,
          success: false,
          skipped: false,
          error: '原始数据无效',
        });
        retryFail++;
        continue;
      }

      if (batchItem.skipped) {
        retrySkipped++;
        results.push({
          rowIndex: batchItem.rowIndex,
          receiptNo: itemData.receiptNo,
          success: false,
          skipped: true,
          reason: batchItem.skipReason || '已跳过，无法重试',
        });
        continue;
      }

      try {
        const existingReceipt = await this.certReceiptRepository.findOne({
          where: { receiptNo: itemData.receiptNo },
        });

        if (existingReceipt) {
          const updated = await this.updateExistingReceipt(existingReceipt, itemData, user);
          if (!updated.importBatchId) {
            updated.importBatchId = id;
            await this.certReceiptRepository.save(updated);
          }
          batchItem.certReceiptId = updated.id;
          batchItem.success = true;
          batchItem.skipped = false;
          batchItem.errorMessage = null;
          batchItem.skipReason = null;
          batchItem.processedAt = new Date();
          await this.importBatchItemRepository.save(batchItem);
          retrySuccess++;
          results.push({
            rowIndex: batchItem.rowIndex,
            receiptNo: itemData.receiptNo,
            success: true,
            skipped: false,
            type: 'IMPORT_RETRY_OVERRIDE',
            certReceiptId: updated.id,
          });
        } else {
          const created = await this.createReceiptFromImport(itemData, id, user);
          batchItem.certReceiptId = created.id;
          batchItem.success = true;
          batchItem.skipped = false;
          batchItem.errorMessage = null;
          batchItem.skipReason = null;
          batchItem.processedAt = new Date();
          await this.importBatchItemRepository.save(batchItem);
          retrySuccess++;
          results.push({
            rowIndex: batchItem.rowIndex,
            receiptNo: itemData.receiptNo,
            success: true,
            skipped: false,
            type: 'IMPORT_RETRY_CREATE',
            certReceiptId: created.id,
          });
        }
      } catch (e: any) {
        batchItem.success = false;
        batchItem.skipped = false;
        batchItem.errorMessage = e.message || '重试失败';
        batchItem.processedAt = new Date();
        await this.importBatchItemRepository.save(batchItem);
        retryFail++;
        results.push({
          rowIndex: batchItem.rowIndex,
          receiptNo: itemData.receiptNo,
          success: false,
          skipped: false,
          error: e.message || '重试失败',
        });
      }
    }

    batch.successCount += retrySuccess;
    batch.failCount = Math.max(0, batch.failCount - retrySuccess - retrySkipped);
    if (batch.failCount === 0 && batch.successCount > 0) {
      batch.status = ImportBatchStatus.COMPLETED;
    } else if (batch.successCount > 0 && batch.failCount > 0) {
      batch.status = ImportBatchStatus.PARTIAL_SUCCESS;
    }
    await this.importBatchRepository.save(batch);

    return {
      batchId: id,
      totalRetried: failedItems.length,
      retrySuccess,
      retryFail,
      results,
      currentStatus: batch.status,
      successCount: batch.successCount,
      failCount: batch.failCount,
    };
  }

  async confirmImport(id: number, dto: ConfirmImportDto, user: CurrentUserPayload) {
    if (user.role === UserRole.APPROVAL_OFFICER) {
      throw new ForbiddenException('审批科员无确认导入权限');
    }

    const batch = await this.importBatchRepository.findOne({ where: { id } });
    if (!batch) {
      throw new NotFoundException('导入批次不存在');
    }

    const failedItems = await this.importBatchItemRepository.find({
      where: { batchId: id, success: false },
    });

    let processedCount = 0;
    let successCount = 0;
    let failCount = 0;
    let skippedCount = 0;
    const results = [];

    for (const batchItem of failedItems) {
      const inSkipList = dto.skipIds && dto.skipIds.length > 0 && dto.skipIds.includes(batchItem.id);
      const inOverrideList = dto.overrideIds && dto.overrideIds.length > 0 && dto.overrideIds.includes(batchItem.id);
      const shouldOverride = dto.confirmOverride && (dto.overrideIds ? inOverrideList : true);
      const shouldSkip = !dto.confirmOverride && (dto.skipIds ? inSkipList : true);

      if (shouldSkip) {
        skippedCount++;
        const skipReason = batchItem.errorMessage || '按策略跳过';
        batchItem.skipped = true;
        batchItem.skipReason = skipReason;
        batchItem.processedAt = new Date();
        await this.importBatchItemRepository.save(batchItem);

        const itemData = batchItem.getOriginalDataObj();
        if (itemData?.receiptNo) {
          const existingReceipt = await this.certReceiptRepository.findOne({
            where: { receiptNo: itemData.receiptNo },
          });
          if (existingReceipt) {
            const pr = new ProcessRecord();
            pr.certReceiptId = existingReceipt.id;
            pr.actionType = ActionType.IMPORT_SKIP;
            pr.fromStatus = existingReceipt.status;
            pr.toStatus = existingReceipt.status;
            pr.operatorId = user.userId;
            pr.operatorName = user.username;
            pr.processResult = '离线导入跳过';
            pr.rejectReason = skipReason;
            pr.remark = `导入批次 #${id}：按策略跳过该单据`;
            pr.version = existingReceipt.version;
            pr.processedAt = new Date();
            pr.evidenceFiles = '[]';
            await this.processRecordRepository.save(pr);
          }
        }

        results.push({
          batchItemId: batchItem.id,
          rowIndex: batchItem.rowIndex,
          receiptNo: batchItem.getOriginalDataObj()?.receiptNo,
          success: false,
          skipped: true,
          reason: skipReason,
          processedAt: batchItem.processedAt,
        });
        continue;
      }

      if (!shouldOverride && !shouldSkip) {
        skippedCount++;
        const skipReason = batchItem.errorMessage || '未选择覆盖，按策略跳过';
        batchItem.skipped = true;
        batchItem.skipReason = skipReason;
        batchItem.processedAt = new Date();
        await this.importBatchItemRepository.save(batchItem);

        const itemData = batchItem.getOriginalDataObj();
        if (itemData?.receiptNo) {
          const existingReceipt = await this.certReceiptRepository.findOne({
            where: { receiptNo: itemData.receiptNo },
          });
          if (existingReceipt) {
            const pr = new ProcessRecord();
            pr.certReceiptId = existingReceipt.id;
            pr.actionType = ActionType.IMPORT_SKIP;
            pr.fromStatus = existingReceipt.status;
            pr.toStatus = existingReceipt.status;
            pr.operatorId = user.userId;
            pr.operatorName = user.username;
            pr.processResult = '离线导入跳过';
            pr.rejectReason = skipReason;
            pr.remark = `导入批次 #${id}：未选择覆盖，按策略跳过`;
            pr.version = existingReceipt.version;
            pr.processedAt = new Date();
            pr.evidenceFiles = '[]';
            await this.processRecordRepository.save(pr);
          }
        }

        results.push({
          batchItemId: batchItem.id,
          rowIndex: batchItem.rowIndex,
          receiptNo: batchItem.getOriginalDataObj()?.receiptNo,
          success: false,
          skipped: true,
          reason: skipReason,
          processedAt: batchItem.processedAt,
        });
        continue;
      }

      processedCount++;
      const itemData = batchItem.getOriginalDataObj();
      if (!itemData || !itemData.receiptNo) {
        results.push({
          batchItemId: batchItem.id,
          rowIndex: batchItem.rowIndex,
          success: false,
          skipped: false,
          error: '原始数据无效',
        });
        failCount++;
        continue;
      }

      try {
        const existingReceipt = await this.certReceiptRepository.findOne({
          where: { receiptNo: itemData.receiptNo },
        });

        if (existingReceipt) {
          const updated = await this.updateExistingReceipt(existingReceipt, itemData, user);
          if (!updated.importBatchId) {
            updated.importBatchId = id;
            await this.certReceiptRepository.save(updated);
          }
          batchItem.certReceiptId = updated.id;
          batchItem.success = true;
          batchItem.skipped = false;
          batchItem.errorMessage = null;
          batchItem.skipReason = null;
          batchItem.processedAt = new Date();
          await this.importBatchItemRepository.save(batchItem);
          successCount++;
          results.push({
            batchItemId: batchItem.id,
            rowIndex: batchItem.rowIndex,
            receiptNo: itemData.receiptNo,
            success: true,
            skipped: false,
            type: 'OVERRIDE_EXISTING',
            certReceiptId: updated.id,
          });
        } else {
          const created = await this.createReceiptFromImport(itemData, id, user);
          batchItem.certReceiptId = created.id;
          batchItem.success = true;
          batchItem.skipped = false;
          batchItem.errorMessage = null;
          batchItem.skipReason = null;
          batchItem.processedAt = new Date();
          await this.importBatchItemRepository.save(batchItem);
          successCount++;
          results.push({
            batchItemId: batchItem.id,
            rowIndex: batchItem.rowIndex,
            receiptNo: itemData.receiptNo,
            success: true,
            skipped: false,
            type: 'NEW_CREATE',
            certReceiptId: created.id,
          });
        }
      } catch (e: any) {
        batchItem.success = false;
        batchItem.skipped = false;
        batchItem.errorMessage = e.message || '确认覆盖失败';
        batchItem.processedAt = new Date();
        await this.importBatchItemRepository.save(batchItem);
        failCount++;
        results.push({
          batchItemId: batchItem.id,
          rowIndex: batchItem.rowIndex,
          receiptNo: itemData.receiptNo,
          success: false,
          skipped: false,
          error: e.message || '确认覆盖失败',
        });
      }
    }

    batch.successCount += successCount;
    batch.failCount = Math.max(0, batch.failCount - successCount);
    if (batch.failCount === 0 && batch.successCount > 0) {
      batch.status = ImportBatchStatus.COMPLETED;
    } else if (batch.successCount > 0 && batch.failCount > 0) {
      batch.status = ImportBatchStatus.PARTIAL_SUCCESS;
    }
    await this.importBatchRepository.save(batch);

    return {
      batchId: id,
      processedCount,
      successCount,
      failCount,
      skippedCount,
      results,
      currentStatus: batch.status,
      totalSuccessCount: batch.successCount,
      totalFailCount: batch.failCount,
    };
  }
}

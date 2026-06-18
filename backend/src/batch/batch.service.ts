import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BatchOperation,
  BatchOperationType,
  BatchRuleVersion,
} from '../entities/batch-operation.entity';
import {
  BatchOperationItem,
  BatchItemResult,
} from '../entities/batch-operation-item.entity';
import { User, UserRole } from '../entities/user.entity';
import { RentReturnApplication } from '../entities/rent-return-application.entity';

export interface BatchItemInput {
  applicationId: number;
  applicationNo: string;
  result: BatchItemResult;
  reason?: string;
  deadline?: string;
  exceptionType?: string;
  statusBefore?: string;
}

@Injectable()
export class BatchService {
  constructor(
    @InjectRepository(BatchOperation)
    private batchRepository: Repository<BatchOperation>,
    @InjectRepository(BatchOperationItem)
    private itemRepository: Repository<BatchOperationItem>,
  ) {}

  generateBatchNo(type: BatchOperationType): string {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const timeStr = now.toISOString().slice(11, 19).replace(/:/g, '');
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const prefix = type === 'batch_close' ? 'BC' : 'BT';
    return `${prefix}${dateStr}${timeStr}${rand}`;
  }

  private assertVisible(user: User, batch: BatchOperation) {
    if (user.role === 'store_manager') return;
    if (batch.operatorId !== user.id) {
      throw new ForbiddenException('您无权查看该批次');
    }
  }

  async createBatch(params: {
    operationType: BatchOperationType;
    operatorId: number;
    items: BatchItemInput[];
    ruleVersion?: BatchRuleVersion;
    ruleSnapshotDate?: string;
    summary?: string;
    batchNo?: string;
  }): Promise<BatchOperation> {
    const { operationType, operatorId, items, ruleVersion = 'v1', ruleSnapshotDate, summary, batchNo } = params;
    const finalBatchNo = batchNo || this.generateBatchNo(operationType);

    const successCount = items.filter(i => i.result === 'success').length;
    const failedCount = items.filter(i => i.result === 'failed').length;
    const skippedCount = items.filter(i => i.result === 'skipped').length;

    const batch = this.batchRepository.create({
      batchNo: finalBatchNo,
      operationType,
      operatorId,
      totalCount: items.length,
      successCount,
      failedCount,
      skippedCount,
      ruleVersion,
      ruleSnapshotDate,
      summary: summary || `共 ${items.length} 笔，成功 ${successCount} 笔，失败 ${failedCount} 笔，跳过 ${skippedCount} 笔`,
    });
    const savedBatch = await this.batchRepository.save(batch);

    if (items.length > 0) {
      const itemEntities = items.map(i =>
        this.itemRepository.create({
          batchId: savedBatch.id,
          batchNo: finalBatchNo,
          applicationId: i.applicationId,
          applicationNo: i.applicationNo,
          result: i.result,
          reason: i.reason || null,
          deadline: i.deadline || null,
          exceptionType: i.exceptionType || null,
          statusBefore: i.statusBefore || null,
        })
      );
      await this.itemRepository.save(itemEntities);
    }

    return this.findOne(savedBatch.id);
  }

  findAll(user: User, limit = 50): Promise<BatchOperation[]> {
    const where: Record<string, any> = {};
    if (user.role === 'rental_staff' || user.role === 'maintenance_staff') {
      where.operatorId = user.id;
    }
    return this.batchRepository.find({
      where,
      relations: ['operator'],
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async findOne(id: number, user?: User): Promise<BatchOperation> {
    const batch = await this.batchRepository.findOne({
      where: { id },
      relations: ['operator'],
    });
    if (!batch) throw new NotFoundException('批次不存在');
    if (user) this.assertVisible(user, batch);
    return batch;
  }

  async findByBatchNo(batchNo: string, user?: User): Promise<BatchOperation> {
    const batch = await this.batchRepository.findOne({
      where: { batchNo },
      relations: ['operator'],
    });
    if (!batch) throw new NotFoundException('批次不存在');
    if (user) this.assertVisible(user, batch);
    return batch;
  }

  async getItems(batchId: number, user?: User): Promise<BatchOperationItem[]> {
    const batch = await this.batchRepository.findOne({ where: { id: batchId } });
    if (!batch) throw new NotFoundException('批次不存在');
    if (user) this.assertVisible(user, batch);
    return this.itemRepository.find({
      where: { batchId },
      relations: ['application'],
      order: { result: 'ASC', id: 'ASC' },
    });
  }

  async getItemsByResult(
    batchId: number,
    result: BatchItemResult,
    user?: User,
  ): Promise<BatchOperationItem[]> {
    const batch = await this.batchRepository.findOne({ where: { id: batchId } });
    if (!batch) throw new NotFoundException('批次不存在');
    if (user) this.assertVisible(user, batch);
    return this.itemRepository.find({
      where: { batchId, result },
      relations: ['application'],
      order: { id: 'ASC' },
    });
  }
}

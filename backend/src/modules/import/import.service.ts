import {
  Injectable,
  Inject,
  forwardRef,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, Like, Brackets } from 'typeorm';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import { ImportBatch, ImportRecord, AuditLog } from './import.entity';
import {
  ApplicationStatus,
  ActionType,
  ImportRecordStatus,
  AuditType,
} from '../../common/enums/application.enum';
import { UserRole } from '../../common/enums/role.enum';
import { ApplicationService } from '../application/application.service';
import { SlaughterApplication } from '../application/application.entity';
import { ApplicationLog } from '../application/log.entity';

interface User {
  id: string;
  username: string;
  realName: string;
  role: UserRole;
}

interface ImportFromFileResult {
  batchId: string;
  batchNo: string;
  totalCount: number;
  successCount: number;
  failedCount: number;
  status: ImportRecordStatus;
  sampleFailed: Array<{
    rowIndex: number;
    applicationNo?: string;
    errorMessage: string;
  }>;
}

interface ValidateRowResult {
  valid: boolean;
  error?: string;
  data?: Record<string, any>;
}

@Injectable()
export class ImportService {
  constructor(
    @InjectRepository(ImportBatch)
    private readonly batchRepo: Repository<ImportBatch>,
    @InjectRepository(ImportRecord)
    private readonly recordRepo: Repository<ImportRecord>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    @InjectRepository(SlaughterApplication)
    private readonly appRepo: Repository<SlaughterApplication>,
    private readonly dataSource: DataSource,
    @Inject(forwardRef(() => ApplicationService))
    private readonly applicationService: ApplicationService,
  ) {}

  async importFromFile(
    buffer: Buffer,
    originalName: string,
    user: User,
  ): Promise<ImportFromFileResult> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const batchNo = await this.generateBatchNo(queryRunner);

      const batch = new ImportBatch();
      batch.id = uuidv4();
      batch.batchNo = batchNo;
      batch.fileName = originalName;
      batch.importedBy = user.id;
      batch.importedByName = user.realName;
      batch.status = ImportRecordStatus.PARTIAL;
      await queryRunner.manager.save(batch);

      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const rows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, {
        defval: '',
        raw: false,
      });

      if (!rows || rows.length === 0) {
        throw new BadRequestException('Excel 文件为空或没有有效数据');
      }

      let successCount = 0;
      let failedCount = 0;
      const sampleFailed: ImportFromFileResult['sampleFailed'] = [];

      const seenApplicationNos = new Set<string>();

      for (let i = 0; i < rows.length; i++) {
        const rowIndex = i + 2;
        const rawRow = rows[i];

        const { valid, error, data } = this.validateRow(rawRow, rowIndex);

        const record = new ImportRecord();
        record.id = uuidv4();
        record.batchId = batch.id;
        record.rowIndex = rowIndex;
        record.rowData = rawRow;

        let hasError = false;
        let errorMessages: string[] = [];

        if (!valid) {
          hasError = true;
          errorMessages.push(error!);
        } else {
          const appNo = String(data!.applicationNo).trim();

          if (seenApplicationNos.has(appNo)) {
            hasError = true;
            errorMessages.push(`申请单号【${appNo}】在当前文件中重复`);
          } else {
            seenApplicationNos.add(appNo);

            const existing = await queryRunner.manager.findOne(SlaughterApplication, {
              where: { applicationNo: appNo },
              select: ['id'],
            });

            if (existing) {
              hasError = true;
              errorMessages.push(`申请单号【${appNo}】已存在于系统中`);
            }
          }
        }

        if (!hasError && data) {
          try {
            const app = new SlaughterApplication();
            app.id = uuidv4();
            app.applicationNo = String(data.applicationNo).trim();
            app.farmName = String(data.farmName).trim();
            app.livestockType = String(data.livestockType).trim();
            app.quantity = parseInt(String(data.quantity), 10);

            if (data.totalWeight !== undefined && data.totalWeight !== null && data.totalWeight !== '') {
              app.totalWeight = parseFloat(String(data.totalWeight));
            }
            if (data.barnNo !== undefined && data.barnNo !== null && data.barnNo !== '') {
              app.barnNo = String(data.barnNo).trim();
            }
            if (data.batchNo !== undefined && data.batchNo !== null && data.batchNo !== '') {
              app.batchNo = String(data.batchNo).trim();
            }
            if (data.plannedDate !== undefined && data.plannedDate !== null && data.plannedDate !== '') {
              app.plannedDate = String(data.plannedDate).trim();
            }
            if (data.remark !== undefined && data.remark !== null && data.remark !== '') {
              app.remark = String(data.remark).trim();
            }

            app.status = ApplicationStatus.IMPORTED;
            app.correctionCount = 0;
            app.hasException = false;
            app.importBatchId = batch.id;
            app.createdBy = user.id;
            app.currentHandler = null;

            const deadline = new Date();
            deadline.setHours(deadline.getHours() + 48);
            app.deadline = deadline;

            await queryRunner.manager.save(app);

            const log = new ApplicationLog();
            log.id = uuidv4();
            log.applicationId = app.id;
            log.actionType = ActionType.IMPORT;
            log.fromStatus = null;
            log.toStatus = ApplicationStatus.IMPORTED;
            log.operatorRole = user.role;
            log.operatorId = user.id;
            log.operatorName = user.realName;
            log.remark = '批量导入创建';
            await queryRunner.manager.save(log);

            record.isSuccess = true;
            record.generatedApplicationId = app.id;
            record.applicationNo = app.applicationNo;
            successCount++;
          } catch (innerErr) {
            hasError = true;
            const reason = innerErr instanceof Error ? innerErr.message : '创建申请单失败';
            errorMessages.push(reason);
          }
        }

        if (hasError) {
          const finalErrorMsg = errorMessages.join('；');
          record.isSuccess = false;
          record.errorMessage = finalErrorMsg;
          record.applicationNo = data?.applicationNo
            ? String(data.applicationNo).trim()
            : undefined;

          if (data && data.applicationNo) {
            try {
              const app = new SlaughterApplication();
              app.id = uuidv4();
              app.applicationNo = String(data.applicationNo).trim();
              app.farmName = data.farmName ? String(data.farmName).trim() : '';
              app.livestockType = data.livestockType ? String(data.livestockType).trim() : '';
              const qty = parseInt(String(data.quantity), 10);
              app.quantity = isNaN(qty) ? 0 : qty;

              if (data.totalWeight !== undefined && data.totalWeight !== null && data.totalWeight !== '') {
                const w = parseFloat(String(data.totalWeight));
                if (!isNaN(w)) app.totalWeight = w;
              }
              if (data.barnNo) app.barnNo = String(data.barnNo).trim();
              if (data.batchNo) app.batchNo = String(data.batchNo).trim();
              if (data.plannedDate) app.plannedDate = String(data.plannedDate).trim();
              if (data.remark) app.remark = String(data.remark).trim();

              app.status = ApplicationStatus.PENDING_CORRECTION;
              app.correctionCount = 1;
              app.exceptionReason = finalErrorMsg;
              app.hasException = true;
              app.importBatchId = batch.id;
              app.createdBy = user.id;
              app.currentHandler = null;

              const deadline = new Date();
              deadline.setHours(deadline.getHours() + 48);
              app.deadline = deadline;

              await queryRunner.manager.save(app);

              const log = new ApplicationLog();
              log.id = uuidv4();
              log.applicationId = app.id;
              log.actionType = ActionType.IMPORT;
              log.fromStatus = null;
              log.toStatus = ApplicationStatus.PENDING_CORRECTION;
              log.operatorRole = user.role;
              log.operatorId = user.id;
              log.operatorName = user.realName;
              log.remark = '批量导入（待补正）';
              log.exceptionDetail = finalErrorMsg;
              await queryRunner.manager.save(log);

              record.generatedApplicationId = app.id;
            } catch {
              // ignore if even correction record fails
            }
          }

          failedCount++;
          if (sampleFailed.length < 5) {
            sampleFailed.push({
              rowIndex,
              applicationNo: record.applicationNo,
              errorMessage: finalErrorMsg,
            });
          }
        }

        await queryRunner.manager.save(record);
      }

      batch.totalCount = rows.length;
      batch.successCount = successCount;
      batch.failedCount = failedCount;

      if (failedCount === 0) {
        batch.status = ImportRecordStatus.SUCCESS;
      } else if (successCount === 0) {
        batch.status = ImportRecordStatus.FAILED;
      } else {
        batch.status = ImportRecordStatus.PARTIAL;
      }
      await queryRunner.manager.save(batch);

      await this.createAuditLog(
        queryRunner,
        AuditType.IMPORT,
        batch.id,
        batch.id,
        `导入批次 ${batchNo}，共 ${rows.length} 行，成功 ${successCount}，失败 ${failedCount}`,
        {
          fileName: originalName,
          totalCount: rows.length,
          successCount,
          failedCount,
        },
        user,
      );

      await queryRunner.commitTransaction();

      return {
        batchId: batch.id,
        batchNo: batch.batchNo,
        totalCount: batch.totalCount,
        successCount: batch.successCount,
        failedCount: batch.failedCount,
        status: batch.status,
        sampleFailed,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async getBatchList(
    params: {
      keyword?: string;
      status?: ImportRecordStatus;
      page?: number;
      pageSize?: number;
    },
    user: User,
  ) {
    const { keyword, status, page = 1, pageSize = 20 } = params;

    const qb = this.batchRepo.createQueryBuilder('batch');

    if (keyword) {
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('batch.batchNo LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('batch.fileName LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('batch.importedByName LIKE :keyword', { keyword: `%${keyword}%` });
        }),
      );
    }

    if (status) {
      qb.andWhere('batch.status = :status', { status });
    }

    qb.orderBy('batch.createdAt', 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      list: items,
      total,
      page,
      pageSize,
    };
  }

  async getBatchDetail(batchId: string, user: User) {
    const batch = await this.batchRepo.findOne({ where: { id: batchId } });

    if (!batch) {
      throw new NotFoundException('导入批次不存在');
    }

    const successRecords = await this.recordRepo.find({
      where: { batchId, isSuccess: true },
    });
    const failedRecords = await this.recordRepo.find({
      where: { batchId, isSuccess: false },
      order: { rowIndex: 'ASC' },
    });

    const failedList = failedRecords.map((r) => ({
      id: r.id,
      rowIndex: r.rowIndex,
      applicationNo: r.applicationNo,
      errorMessage: r.errorMessage,
      generatedApplicationId: r.generatedApplicationId,
    }));

    return {
      ...batch,
      successCount: successRecords.length,
      failedCount: failedRecords.length,
      failedList,
    };
  }

  async getBatchRecords(
    batchId: string,
    params: {
      isSuccess?: boolean;
      page?: number;
      pageSize?: number;
    },
  ) {
    const { isSuccess, page = 1, pageSize = 20 } = params;

    const batch = await this.batchRepo.findOne({ where: { id: batchId } });
    if (!batch) {
      throw new NotFoundException('导入批次不存在');
    }

    const qb = this.recordRepo.createQueryBuilder('record');
    qb.andWhere('record.batchId = :batchId', { batchId });

    if (isSuccess !== undefined && isSuccess !== null) {
      qb.andWhere('record.isSuccess = :isSuccess', { isSuccess });
    }

    qb.orderBy('record.rowIndex', 'ASC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      list: items,
      total,
      page,
      pageSize,
    };
  }

  async getAuditList(params: {
    auditType?: string;
    operatorId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  }) {
    const { auditType, operatorId, startDate, endDate, page = 1, pageSize = 20 } = params;

    const qb = this.auditRepo.createQueryBuilder('audit');

    if (auditType) {
      qb.andWhere('audit.auditType = :auditType', { auditType });
    }

    if (operatorId) {
      qb.andWhere('audit.operatorId = :operatorId', { operatorId });
    }

    if (startDate) {
      qb.andWhere('audit.createdAt >= :startDate', { startDate: new Date(startDate) });
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      qb.andWhere('audit.createdAt <= :endDate', { endDate: end });
    }

    qb.orderBy('audit.createdAt', 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      list: items,
      total,
      page,
      pageSize,
    };
  }

  private validateRow(row: Record<string, any>, rowIndex: number): ValidateRowResult {
    const errors: string[] = [];

    const applicationNo = row['申请单号'] ?? row['applicationNo'] ?? row['ApplicationNo'];
    const farmName = row['场名'] ?? row['farmName'] ?? row['FarmName'];
    const livestockType = row['畜禽类型'] ?? row['livestockType'] ?? row['LivestockType'];
    const quantity = row['数量'] ?? row['quantity'] ?? row['Quantity'];
    const totalWeight = row['总重量(kg)'] ?? row['总重量'] ?? row['totalWeight'] ?? row['TotalWeight'];
    const barnNo = row['栏舍号'] ?? row['barnNo'] ?? row['BarnNo'];
    const batchNo = row['批次号'] ?? row['batchNo'] ?? row['BatchNo'];
    const plannedDate = row['计划日期'] ?? row['plannedDate'] ?? row['PlannedDate'];
    const remark = row['备注'] ?? row['remark'] ?? row['Remark'];

    if (applicationNo === undefined || applicationNo === null || String(applicationNo).trim() === '') {
      errors.push('申请单号不能为空');
    }

    if (farmName === undefined || farmName === null || String(farmName).trim() === '') {
      errors.push('场名不能为空');
    }

    if (livestockType === undefined || livestockType === null || String(livestockType).trim() === '') {
      errors.push('畜禽类型不能为空');
    }

    if (quantity === undefined || quantity === null || String(quantity).trim() === '') {
      errors.push('数量不能为空');
    } else {
      const qtyNum = parseInt(String(quantity), 10);
      if (isNaN(qtyNum) || !Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > 500) {
        errors.push('数量必须是 1-500 之间的正整数');
      }
    }

    if (errors.length > 0) {
      return {
        valid: false,
        error: `第${rowIndex}行校验失败：${errors.join('；')}`,
      };
    }

    return {
      valid: true,
      data: {
        applicationNo,
        farmName,
        livestockType,
        quantity,
        totalWeight,
        barnNo,
        batchNo,
        plannedDate,
        remark,
      },
    };
  }

  private async generateBatchNo(queryRunner: QueryRunner): Promise<string> {
    const now = new Date();
    const dateStr =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0');
    const prefix = `IMP${dateStr}`;

    const lastBatch = await queryRunner.manager
      .createQueryBuilder(ImportBatch, 'batch')
      .where('batch.batchNo LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('batch.batchNo', 'DESC')
      .getOne();

    let seq = 1;
    if (lastBatch) {
      const seqStr = lastBatch.batchNo.substring(prefix.length);
      const seqNum = parseInt(seqStr, 10);
      if (!isNaN(seqNum)) {
        seq = seqNum + 1;
      }
    }

    return `${prefix}${String(seq).padStart(3, '0')}`;
  }

  private async createAuditLog(
    queryRunner: QueryRunner,
    auditType: AuditType,
    relatedId: string,
    relatedBatchId: string,
    actionDetail: string,
    changedData: Record<string, any> & { exceptionType?: any },
    user: User,
  ): Promise<void> {
    const audit = new AuditLog();
    audit.id = uuidv4();
    audit.auditType = auditType;
    audit.relatedId = relatedId;
    audit.relatedBatchId = relatedBatchId;
    audit.actionDetail = actionDetail;
    audit.changedData = changedData;
    audit.operatorId = user.id;
    audit.operatorName = user.realName;
    audit.operatorRole = user.role;
    await queryRunner.manager.save(audit);
  }
}

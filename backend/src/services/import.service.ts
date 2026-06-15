import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as XLSX from 'xlsx';
import {
  MediaInvitation,
  InvitationStage,
  InvitationStatus,
} from '../entities/media-invitation.entity';
import { AuditLog, AuditAction } from '../entities/audit-log.entity';
import { ProcessingRecord, ProcessingAction } from '../entities/processing-record.entity';
import { User } from '../entities/user.entity';
import { ExceptionReason, ExceptionCategory } from '../entities/exception-reason.entity';

export interface ImportRow {
  invitationNo?: string;
  mediaName: string;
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
  batchNo?: string;
  source?: string;
}

export interface ValidateResult {
  rowIndex: number;
  valid: boolean;
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
  duplicateWith?: string;
  data: ImportRow;
  originalData: string;
  differences: string[];
}

export interface ImportResult {
  total: number;
  success: number;
  failed: number;
  duplicates: number;
  validationResults: ValidateResult[];
  batchNo: string;
}

@Injectable()
export class ImportService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(MediaInvitation)
    private invitationRepo: Repository<MediaInvitation>,
    @InjectRepository(AuditLog)
    private auditLogRepo: Repository<AuditLog>,
    @InjectRepository(ProcessingRecord)
    private processingRecordRepo: Repository<ProcessingRecord>,
    @InjectRepository(ExceptionReason)
    private exceptionReasonRepo: Repository<ExceptionReason>,
  ) {}

  generateBatchNo(): string {
    const date = new Date();
    return `BATCH${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
  }

  parseExcel(buffer: Buffer): ImportRow[] {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const firstSheet = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheet];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
      return jsonData.map((row: any) => ({
        invitationNo: row['邀约单号'] || row['invitationNo'] || undefined,
        mediaName: row['媒体名称'] || row['mediaName'] || '',
        mediaCategory: row['媒体类别'] || row['mediaCategory'] || '',
        reporterName: row['记者姓名'] || row['reporterName'] || '',
        reporterPhone: row['记者电话'] || row['reporterPhone'] || '',
        reporterEmail: row['记者邮箱'] || row['reporterEmail'] || '',
        interviewDate: row['采访日期'] || row['interviewDate'] || '',
        interviewLocation: row['采访地点'] || row['interviewLocation'] || '',
        interviewTopic: row['采访主题'] || row['interviewTopic'] || '',
        guestName: row['嘉宾姓名'] || row['guestName'] || '',
        guestTitle: row['嘉宾职务'] || row['guestTitle'] || '',
        guestConfirmDate: row['嘉宾确认日期'] || row['guestConfirmDate'] || '',
        batchNo: row['批次号'] || row['batchNo'] || '',
        source: row['来源'] || row['source'] || '线下台账',
      }));
    } catch (e) {
      throw new BadRequestException('Excel 解析失败: ' + e.message);
    }
  }

  validateRow(row: ImportRow, rowIndex: number, existingMap: Map<string, MediaInvitation>): ValidateResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const differences: string[] = [];

    if (!row.mediaName || row.mediaName.trim() === '') {
      errors.push('媒体名称不能为空');
    }

    if (row.reporterPhone && !/^[\d\-+ ]{7,20}$/.test(row.reporterPhone)) {
      warnings.push('记者电话格式可能不正确');
    }

    if (row.reporterEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.reporterEmail)) {
      warnings.push('记者邮箱格式可能不正确');
    }

    if (row.interviewDate) {
      const d = new Date(row.interviewDate);
      if (isNaN(d.getTime())) {
        warnings.push('采访日期格式不规范');
      }
    }

    let isDuplicate = false;
    let duplicateWith = '';

    const duplicateKey = `${row.mediaName}|${row.reporterName || ''}|${row.interviewDate || ''}`;
    const existingByKey = existingMap.get(duplicateKey);
    if (existingByKey) {
      isDuplicate = true;
      duplicateWith = existingByKey.invitationNo;
      warnings.push(`检测到重复记录: ${existingByKey.invitationNo}`);
    }

    if (row.invitationNo) {
      const existingByNo = Array.from(existingMap.values()).find(
        (v) => v.invitationNo === row.invitationNo,
      );
      if (existingByNo) {
        differences.push('邀约单号已存在，将更新差异字段');
        if (row.mediaName && existingByNo.mediaName !== row.mediaName) {
          differences.push(`媒体名称差异: 系统=${existingByNo.mediaName}, 导入=${row.mediaName}`);
        }
        if (row.reporterName && existingByNo.reporterName !== row.reporterName) {
          differences.push(`记者姓名差异: 系统=${existingByNo.reporterName}, 导入=${row.reporterName}`);
        }
      }
    }

    return {
      rowIndex,
      valid: errors.length === 0,
      errors,
      warnings,
      isDuplicate,
      duplicateWith,
      data: row,
      originalData: JSON.stringify(row),
      differences,
    };
  }

  async validateBatch(rows: ImportRow[]): Promise<ValidateResult[]> {
    const existing = await this.invitationRepo.find();
    const existingMap = new Map<string, MediaInvitation>();
    existing.forEach((e) => {
      const key = `${e.mediaName}|${e.reporterName || ''}|${e.interviewDate || ''}`;
      existingMap.set(key, e);
      existingMap.set(`NO:${e.invitationNo}`, e);
    });

    const seenInBatch = new Set<string>();
    return rows.map((row, idx) => {
      const result = this.validateRow(row, idx + 1, existingMap);

      const batchKey = `${row.mediaName}|${row.reporterName || ''}|${row.interviewDate || ''}`;
      if (seenInBatch.has(batchKey)) {
        result.warnings.push(`本批次内第 ${idx + 1} 行重复`);
        if (!result.isDuplicate) {
          result.isDuplicate = true;
        }
      }
      seenInBatch.add(batchKey);

      return result;
    });
  }

  async executeImport(
    validations: ValidateResult[],
    operator: User,
    batchNo?: string,
  ): Promise<ImportResult> {
    const actualBatchNo = batchNo || this.generateBatchNo();
    let success = 0;
    let failed = 0;
    let duplicates = 0;

    await this.dataSource.transaction(async (manager) => {
      for (const v of validations) {
        try {
          if (!v.valid) {
            failed++;
            continue;
          }

          const invitationNo =
            v.data.invitationNo || `MI${Date.now()}${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;

          if (v.isDuplicate) {
            duplicates++;

            const exception = manager.create(ExceptionReason, {
              category: ExceptionCategory.DUPLICATE,
              title: '重复导入拦截',
              description: `导入数据与 ${v.duplicateWith || '本批次内记录'} 重复，已拦截`,
              invitationId: '',
              reportedById: operator.id,
              resolved: false,
            });

            const placeholder = manager.create(MediaInvitation, {
              invitationNo: `DUP-${invitationNo}`,
              mediaName: v.data.mediaName,
              reporterName: v.data.reporterName,
              interviewDate: v.data.interviewDate,
              currentStage: InvitationStage.MEDIA_INVITATION,
              currentStatus: InvitationStatus.DRAFT,
              isDuplicate: true,
              duplicateOfId: v.duplicateWith,
              batchNo: actualBatchNo,
              source: v.data.source || '线下台账',
              originalData: v.originalData,
              differenceNote: v.differences.join('; '),
              createdById: operator.id,
            });
            const saved = await manager.save(placeholder);
            exception.invitationId = saved.id;
            await manager.save(exception);
            failed++;
            continue;
          }

          const invitation = manager.create(MediaInvitation, {
            invitationNo,
            mediaName: v.data.mediaName,
            mediaCategory: v.data.mediaCategory,
            reporterName: v.data.reporterName,
            reporterPhone: v.data.reporterPhone,
            reporterEmail: v.data.reporterEmail,
            interviewDate: v.data.interviewDate,
            interviewLocation: v.data.interviewLocation,
            interviewTopic: v.data.interviewTopic,
            guestName: v.data.guestName,
            guestTitle: v.data.guestTitle,
            guestConfirmDate: v.data.guestConfirmDate,
            currentStage: v.data.guestName ? InvitationStage.GUEST_CONFIRMATION : InvitationStage.MEDIA_INVITATION,
            currentStatus: InvitationStatus.PENDING_SUBMIT,
            batchNo: actualBatchNo,
            source: v.data.source || '线下台账',
            originalData: v.originalData,
            differenceNote: v.differences.join('; '),
            createdById: operator.id,
            registrarId: operator.id,
          });
          const saved = await manager.save(invitation as any);

          await manager.save(ProcessingRecord, {
            action: ProcessingAction.CREATE,
            fromStage: null,
            toStage: invitation.currentStage,
            fromStatus: null,
            toStatus: InvitationStatus.PENDING_SUBMIT,
            invitationId: saved.id,
            operatorId: operator.id,
            remark: `批量导入创建 (批次: ${actualBatchNo})`,
          } as any);

          await manager.save(AuditLog, {
            action: AuditAction.BATCH_IMPORTED,
            invitationId: saved.id,
            userId: operator.id,
            detail: `批量导入，批次: ${actualBatchNo}`,
            newValue: v.originalData,
          } as any);

          if (v.differences.length > 0) {
            await manager.save(ExceptionReason, {
              category: ExceptionCategory.DATA_ERROR,
              title: '导入数据与系统口径差异',
              description: v.differences.join('；'),
              invitationId: saved.id,
              reportedById: operator.id,
              resolved: false,
            } as any);
            await manager.save(AuditLog, {
              action: AuditAction.EXCEPTION_REPORTED,
              invitationId: saved.id,
              userId: operator.id,
              detail: `批量导入发现 ${v.differences.length} 项数据差异，请登记员核实`,
              newValue: JSON.stringify(v.differences),
            } as any);
          }

          success++;
        } catch (e) {
          failed++;
          v.errors.push(e.message);
        }
      }

      await manager.save(AuditLog, {
        action: AuditAction.BATCH_VALIDATED,
        userId: operator.id,
        detail: `批次 ${actualBatchNo} 导入完成: 成功${success}条, 失败${failed}条, 重复${duplicates}条`,
      });
    });

    return {
      total: validations.length,
      success,
      failed,
      duplicates,
      validationResults: validations,
      batchNo: actualBatchNo,
    };
  }
}

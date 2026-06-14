import { Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import {
  ImportBatch,
  ImportBatchDetail,
  BatchProcessResult,
  BatchProcessResultItem,
  BatchImportResultItem,
  Status,
  StatusDisplayNames
} from '../models/release-application.model';
import { ApiResponse } from '../models/api-response.model';
import { HttpService } from './http.service';
import { AuthService, DEMO_ACCOUNTS } from './auth.service';

function genBatchNo(prefix: string): string {
  const now = new Date();
  return `${prefix}${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(Math.floor(Math.random() * 9000) + 1000)}`;
}

@Injectable({ providedIn: 'root' })
export class BatchService {
  private importUrl = '/batch/import';
  private processUrl = '/batch/process';
  private importBatches: ImportBatchDetail[] = [];
  private processBatches: (ImportBatch & { items: BatchProcessResultItem[] })[] = [];

  constructor(
    private http: HttpService,
    private message: NzMessageService,
    private authService: AuthService
  ) {
    this.initMockBatches();
  }

  private initMockBatches(): void {
    const now = Date.now();
    for (let i = 1; i <= 3; i++) {
      const items: BatchImportResultItem[] = [];
      let success = 0, failed = 0;
      const total = 8 + i * 2;
      for (let j = 1; j <= total; j++) {
        const isFail = j % 5 === 0;
        if (isFail) failed++; else success++;
        items.push({
          rowIndex: j,
          success: !isFail,
          errorMessage: isFail ? `第${j}行：项目名称不能为空` : undefined,
          data: !isFail ? { projectName: `批量项目${i}-${j}`, versionNo: `v1.0.${j}` } : undefined
        });
      }
      this.importBatches.push({
        id: i,
        batchNo: genBatchNo('IMP'),
        fileName: `release_applications_batch_${i}.xlsx`,
        totalCount: total,
        successCount: success,
        failedCount: failed,
        operatorId: 1,
        operatorName: '张登记',
        status: 'completed',
        createdAt: new Date(now - i * 86400000).toISOString().slice(0, 19),
        items
      });
    }
  }

  async importExcel(formData: FormData): Promise<{ batchNo: string; totalCount: number; successCount: number; failedCount: number; items: BatchImportResultItem[] }> {
    try {
      const token = this.authService.getToken();
      const result = await this.http.post<ApiResponse<{ batchNo: string; totalCount: number; successCount: number; failedCount: number; items: BatchImportResultItem[] }>>(
        this.importUrl,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data', Authorization: token ? `Bearer ${token}` : '' } }
      );
      if ((result as any).code !== undefined && (result as any).code !== 0) {
        throw new Error((result as any).message);
      }
      this.message.success('导入完成');
      return (result as any).data || result;
    } catch {
      return this.mockImport(formData);
    }
  }

  private mockImport(formData: FormData): { batchNo: string; totalCount: number; successCount: number; failedCount: number; items: BatchImportResultItem[] } {
    const total = 10 + Math.floor(Math.random() * 10);
    const items: BatchImportResultItem[] = [];
    let success = 0, failed = 0;
    for (let j = 1; j <= total; j++) {
      const isFail = j % 4 === 0;
      if (isFail) failed++; else success++;
      items.push({
        rowIndex: j,
        success: !isFail,
        errorMessage: isFail ? `第${j}行：版本号格式错误` : undefined,
        data: !isFail ? { projectName: `导入项目${j}`, versionNo: `v2.0.${j}` } : undefined
      });
    }
    const now = Date.now();
    const id = this.importBatches.length + 1;
    const detail: ImportBatchDetail = {
      id,
      batchNo: genBatchNo('IMP'),
      fileName: (formData.get('file') as File)?.name || `import_${id}.xlsx`,
      totalCount: total,
      successCount: success,
      failedCount: failed,
      operatorId: this.authService.getCurrentUser()?.id || 1,
      operatorName: this.authService.getCurrentUser()?.name || '张登记',
      status: 'completed',
      createdAt: new Date(now).toISOString().slice(0, 19),
      items
    };
    this.importBatches.unshift(detail);
    this.message.success(`导入完成：成功${success}条，失败${failed}条`);
    return { batchNo: detail.batchNo, totalCount: total, successCount: success, failedCount: failed, items };
  }

  async getImportBatches(): Promise<ImportBatch[]> {
    try {
      const result = await this.http.get<ApiResponse<ImportBatch[]>>(`${this.importUrl}/batches`);
      if ((result as any).code !== undefined && (result as any).code !== 0) {
        throw new Error((result as any).message);
      }
      return (result as any).data || result;
    } catch {
      return this.importBatches.map(({ items, ...rest }) => rest);
    }
  }

  async getImportBatchDetail(batchId: number): Promise<ImportBatchDetail> {
    try {
      const result = await this.http.get<ApiResponse<ImportBatchDetail>>(`${this.importUrl}/batches/${batchId}`);
      if ((result as any).code !== undefined && (result as any).code !== 0) {
        throw new Error((result as any).message);
      }
      return (result as any).data || result;
    } catch {
      const batch = this.importBatches.find(b => b.id === batchId);
      if (!batch) throw new Error('批次不存在');
      return batch;
    }
  }

  async batchProcess(applyIds: number[], action: string, remark?: string): Promise<BatchProcessResult> {
    try {
      const result = await this.http.post<ApiResponse<BatchProcessResult>>(this.processUrl, { applyIds, action, remark });
      if ((result as any).code !== undefined && (result as any).code !== 0) {
        throw new Error((result as any).message);
      }
      this.message.success('批量处理完成');
      return (result as any).data || result;
    } catch {
      return this.mockProcess(applyIds, action, remark);
    }
  }

  private mockProcess(applyIds: number[], action: string, remark?: string): BatchProcessResult {
    const items: BatchProcessResultItem[] = applyIds.map((id, idx) => {
      const isFail = idx % 3 === 2;
      return {
        applyId: id,
        applyNo: `RA202506${String(1000 + id).slice(0, 4)}${id}`,
        success: !isFail,
        errorMessage: isFail ? `申请ID=${id}：当前状态不允许${action}操作` : undefined
      };
    });
    const successCount = items.filter(i => i.success).length;
    const failedCount = items.length - successCount;
    const now = Date.now();
    const id = this.processBatches.length + 1;
    this.processBatches.unshift({
      id,
      batchNo: genBatchNo('PRC'),
      fileName: `批量${action}_${id}`,
      totalCount: items.length,
      successCount,
      failedCount,
      operatorId: this.authService.getCurrentUser()?.id || 1,
      operatorName: this.authService.getCurrentUser()?.name || '张登记',
      status: 'completed',
      createdAt: new Date(now).toISOString().slice(0, 19),
      items
    });
    this.message.success(`批量处理完成：成功${successCount}条，失败${failedCount}条`);
    return {
      batchNo: this.processBatches[0].batchNo,
      totalCount: items.length,
      successCount,
      failedCount,
      items
    };
  }

  async getBatchProcessBatches(): Promise<ImportBatch[]> {
    try {
      const result = await this.http.get<ApiResponse<ImportBatch[]>>(`${this.processUrl}/batches`);
      if ((result as any).code !== undefined && (result as any).code !== 0) {
        throw new Error((result as any).message);
      }
      return (result as any).data || result;
    } catch {
      return this.processBatches.map(({ items, ...rest }) => rest);
    }
  }

  async getBatchProcessDetail(batchId: number): Promise<BatchProcessResult> {
    try {
      const result = await this.http.get<ApiResponse<BatchProcessResult>>(`${this.processUrl}/batches/${batchId}`);
      if ((result as any).code !== undefined && (result as any).code !== 0) {
        throw new Error((result as any).message);
      }
      return (result as any).data || result;
    } catch {
      const batch = this.processBatches.find(b => b.id === batchId);
      if (!batch) throw new Error('批次不存在');
      return {
        batchNo: batch.batchNo,
        totalCount: batch.totalCount,
        successCount: batch.successCount,
        failedCount: batch.failedCount,
        items: batch.items
      };
    }
  }
}

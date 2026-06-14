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
import { AuthService } from './auth.service';

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function camelToSnake(key: string): string {
  return key.replace(/([A-Z])/g, (_, letter) => `_${letter.toLowerCase()}`);
}

function transformKeys<T = any>(obj: any, keyTransformer: (k: string) => string): T {
  if (obj === null || obj === undefined) return obj as T;
  if (Array.isArray(obj)) {
    return obj.map(item => transformKeys(item, keyTransformer)) as unknown as T;
  }
  if (typeof obj !== 'object') return obj as T;

  const result: any = {};
  for (const [key, value] of Object.entries(obj)) {
    const newKey = keyTransformer(key);
    result[newKey] = transformKeys(value, keyTransformer);
  }
  return result as T;
}

function extractErrorMessage(e: any): string {
  return e?.response?.data?.message || e?.message || '操作失败';
}

@Injectable({ providedIn: 'root' })
export class BatchService {
  private importBaseUrl = '/api/batch-import';
  private processBaseUrl = '/api/batch-process';

  constructor(
    private http: HttpService,
    private message: NzMessageService,
    private authService: AuthService
  ) {}

  private handleError(e: any): never {
    if (e?.response?.status === 401) {
      this.authService.logout();
    }
    const msg = extractErrorMessage(e);
    this.message.error(msg);
    throw new Error(msg);
  }

  async importExcel(formData: FormData): Promise<{ batchNo: string; totalCount: number; successCount: number; failedCount: number; items: BatchImportResultItem[] }> {
    try {
      const result = await this.http.post<ApiResponse<any>>(
        `${this.importBaseUrl}/import`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('导入完成');
      const data = transformKeys<any>(result.data, snakeToCamel);
      return {
        batchNo: data.batchNo,
        totalCount: data.totalCount,
        successCount: data.successCount,
        failedCount: data.failedCount,
        items: (data.items || []).map((item: any) => transformKeys<BatchImportResultItem>(item, snakeToCamel))
      };
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getImportBatches(): Promise<ImportBatch[]> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.importBaseUrl}/batches`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      const items = (result.data?.items || result.data || []) as any[];
      return items.map(item => transformKeys<ImportBatch>(item, snakeToCamel));
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getImportBatchDetail(batchId: number): Promise<ImportBatchDetail> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.importBaseUrl}/batches/id/${batchId}`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      const data = transformKeys<any>(result.data, snakeToCamel);
      if (data.items) {
        data.items = data.items.map((item: any) => transformKeys<BatchImportResultItem>(item, snakeToCamel));
      }
      return data as ImportBatchDetail;
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async batchProcess(applyIds: number[], action: string, remark?: string): Promise<BatchProcessResult> {
    try {
      const payload: any = {
        apply_ids: applyIds,
        action
      };
      if (remark !== undefined) {
        payload.remark = remark;
      }
      const result = await this.http.post<ApiResponse<any>>(
        `${this.processBaseUrl}/process`,
        payload
      );
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('批量处理完成');
      const data = transformKeys<any>(result.data, snakeToCamel);
      return {
        batchNo: data.batchNo,
        totalCount: data.totalCount,
        successCount: data.successCount,
        failedCount: data.failedCount,
        items: (data.items || []).map((item: any) => transformKeys<BatchProcessResultItem>(item, snakeToCamel))
      };
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getBatchProcessBatches(): Promise<ImportBatch[]> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.processBaseUrl}/batches`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      const items = (result.data?.items || result.data || []) as any[];
      return items.map(item => transformKeys<ImportBatch>(item, snakeToCamel));
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getBatchProcessDetail(batchId: number): Promise<BatchProcessResult> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.processBaseUrl}/batches/id/${batchId}`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      const data = transformKeys<any>(result.data, snakeToCamel);
      return {
        batchNo: data.batchNo,
        totalCount: data.totalCount,
        successCount: data.successCount,
        failedCount: data.failedCount,
        items: (data.items || []).map((item: any) => transformKeys<BatchProcessResultItem>(item, snakeToCamel))
      };
    } catch (e: any) {
      this.handleError(e);
    }
  }
}

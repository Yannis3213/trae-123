import request from './request';
import type {
  ImportBatch,
  ImportBatchDetail,
  BatchDiffResult,
  PageResult,
  PageParams,
  HarvestFormData,
  BatchImportResult,
  BatchRetryResult,
  BatchOperationResult,
} from '@/types';

export interface BatchImportData {
  source: string;
  remark?: string;
  items: HarvestFormData[];
}

export const batchImport = (data: BatchImportData) => {
  return request.post<BatchImportResult, BatchImportResult>('/batch/import', data);
};

export const getBatchList = (params: PageParams) => {
  return request.get<PageResult<ImportBatch>, PageResult<ImportBatch>>('/batch', {
    params,
  });
};

export const getBatchDetail = (id: number) => {
  return request.get<ImportBatchDetail, ImportBatchDetail>(`/batch/${id}`);
};

export const getBatchDiff = (id: number) => {
  return request.get<BatchDiffResult, BatchDiffResult>(`/batch/${id}/diff`);
};

export const retryBatch = (id: number) => {
  return request.post<BatchRetryResult, BatchRetryResult>(`/batch/${id}/retry`);
};

export const batchAudit = (recordIds: number[], note: string) => {
  return request.post<BatchOperationResult, BatchOperationResult>(
    '/batch/audit',
    { recordIds, note }
  );
};

export const batchChangeStatus = (recordIds: number[], targetStatus: string, remark?: string) => {
  return request.post<BatchOperationResult, BatchOperationResult>(
    '/batch/change-status',
    { recordIds, targetStatus, remark }
  );
};

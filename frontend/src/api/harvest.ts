import request from './request';
import type {
  HarvestRecord,
  HarvestQueryParams,
  PageResult,
  HarvestFormData,
  ProcessingLog,
  AuditNote,
  Attachment,
  ExceptionReason,
  BatchOperationResult,
  CreateAttachmentData,
  MarkAbnormalData,
  BatchPassData,
  BatchRejectData,
  BatchReviewData,
} from '@/types';

export const getHarvestList = (params: HarvestQueryParams) => {
  return request.get<PageResult<HarvestRecord>, PageResult<HarvestRecord>>('/harvest', {
    params,
  });
};

export const getHarvestDetail = (id: number) => {
  return request.get<HarvestRecord, HarvestRecord>(`/harvest/${id}`);
};

export const createHarvest = (data: HarvestFormData) => {
  return request.post<HarvestRecord, HarvestRecord>('/harvest', data);
};

export const updateHarvest = (id: number, data: HarvestFormData & { version: number }) => {
  return request.put<HarvestRecord, HarvestRecord>(`/harvest/${id}`, data);
};

export const acceptHarvest = (id: number, version?: number) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/accept`, { version });
};

export const passHarvest = (id: number, evidenceIds: number[], version?: number, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/pass`, {
    evidenceIds,
    version,
    remark,
  });
};

export const rejectHarvest = (id: number, exceptionType: string, reason: string, version?: number, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/reject`, {
    exceptionType,
    reason,
    version,
    remark,
  });
};

export const reviewHarvest = (id: number, version?: number, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/review`, { version, remark });
};

export const resubmitHarvest = (id: number, version?: number, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/resubmit`, { version, remark });
};

export const getHarvestLogs = (id: number) => {
  return request.get<ProcessingLog[], ProcessingLog[]>(`/harvest/${id}/logs`);
};

export const getAuditNotes = (id: number) => {
  return request.get<AuditNote[], AuditNote[]>(`/harvest/${id}/audit-notes`);
};

export const addAuditNote = (id: number, note: string) => {
  return request.post<AuditNote, AuditNote>(`/harvest/${id}/audit-notes`, { note });
};

export const getExceptionTypes = () => {
  return request.get<any, Array<{ value: string; label: string }>>('/harvest/exception-types');
};

export const getAttachments = (recordId: number) => {
  return request.get<Attachment[], Attachment[]>(`/harvest/${recordId}/attachments`);
};

export const addAttachment = (recordId: number, data: CreateAttachmentData) => {
  return request.post<Attachment, Attachment>(`/harvest/${recordId}/attachments`, data);
};

export const deleteAttachment = (recordId: number, attachmentId: number) => {
  return request.delete<{ success: boolean }, { success: boolean }>(`/harvest/${recordId}/attachments/${attachmentId}`);
};

export const getExceptionReasons = (recordId: number) => {
  return request.get<ExceptionReason[], ExceptionReason[]>(`/harvest/${recordId}/exception-reasons`);
};

export const markAbnormal = (recordId: number, data: MarkAbnormalData) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${recordId}/mark-abnormal`, data);
};

export const batchAccept = (recordIds: number[]) => {
  return request.post<BatchOperationResult, BatchOperationResult>('/harvest/batch-accept', { recordIds });
};

export const batchPass = (data: BatchPassData) => {
  return request.post<BatchOperationResult, BatchOperationResult>('/harvest/batch-pass', data);
};

export const batchReject = (data: BatchRejectData) => {
  return request.post<BatchOperationResult, BatchOperationResult>('/harvest/batch-reject', data);
};

export const reviewRejectHarvest = (
  id: number,
  exceptionType: string,
  reason: string,
  version?: number,
  remark?: string,
) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/review-reject`, {
    exceptionType,
    reason,
    version,
    remark,
  });
};

export const batchReview = (data: BatchReviewData) => {
  return request.post<BatchOperationResult, BatchOperationResult>('/harvest/batch-review', data);
};

export const batchReviewReject = (data: BatchRejectData) => {
  return request.post<BatchOperationResult, BatchOperationResult>('/harvest/batch-review-reject', data);
};

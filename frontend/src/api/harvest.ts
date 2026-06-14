import request from './request';
import type {
  HarvestRecord,
  HarvestQueryParams,
  PageResult,
  HarvestFormData,
  ProcessingLog,
  AuditNote,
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

export const acceptHarvest = (id: number) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/accept`);
};

export const passHarvest = (id: number, evidenceIds: number[], remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/pass`, {
    evidenceIds,
    remark,
  });
};

export const rejectHarvest = (id: number, exceptionType: string, reason: string, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/reject`, {
    exceptionType,
    reason,
    remark,
  });
};

export const reviewHarvest = (id: number, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/review`, { remark });
};

export const resubmitHarvest = (id: number, remark?: string) => {
  return request.post<HarvestRecord, HarvestRecord>(`/harvest/${id}/resubmit`, { remark });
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

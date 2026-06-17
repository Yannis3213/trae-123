import { get, post, put } from '../client';
import type {
  DrillRecord,
  RecordDetail,
  ListParams,
  CreateRecordRequest,
  UpdateRecordRequest,
  ApproveRequest,
  SyncRequest,
  RejectRequest,
  BatchRequest,
  BatchResult,
  AuditNoteRequest,
  AnomalyCauseRequest,
  UpdateEvidenceRequest,
} from '../../types';

export const drillRecordsApi = {
  list(params?: ListParams) {
    return get<(DrillRecord & { overdue: boolean; approaching: boolean })[]>('/records', { params });
  },

  get(id: string) {
    return get<RecordDetail>(`/records/${id}`);
  },

  create(data: CreateRecordRequest) {
    return post<DrillRecord>('/records', data);
  },

  update(id: string, data: UpdateRecordRequest) {
    return put<DrillRecord>(`/records/${id}`, data);
  },

  approve(id: string, operator_id: string) {
    const data: ApproveRequest = { operator_id };
    return post<DrillRecord>(`/records/${id}/approve`, data);
  },

  sync(id: string, operator_id: string) {
    const data: SyncRequest = { operator_id };
    return post<DrillRecord>(`/records/${id}/sync`, data);
  },

  reject(id: string, data: RejectRequest) {
    return post<DrillRecord>(`/records/${id}/reject`, data);
  },

  batch(data: BatchRequest) {
    return post<BatchResult>('/records/batch', data);
  },

  addAuditNote(id: string, data: AuditNoteRequest) {
    return post<void>(`/records/${id}/audit-note`, data);
  },

  addAnomalyCause(id: string, data: AnomalyCauseRequest) {
    return post<void>(`/records/${id}/anomaly-cause`, data);
  },

  updateEvidence(id: string, evidence_json: string, operator_id: string) {
    const data: UpdateEvidenceRequest = { evidence_json, operator_id };
    return put<DrillRecord>(`/records/${id}/evidence`, data);
  },
};

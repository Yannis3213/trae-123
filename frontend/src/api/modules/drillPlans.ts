import { get, post, put } from '../client';
import type {
  DrillPlan,
  PlanDetail,
  ListParams,
  CreatePlanRequest,
  UpdatePlanRequest,
  ApproveRequest,
  SyncRequest,
  RejectRequest,
  BatchRequest,
  BatchResult,
  AuditNoteRequest,
  AnomalyCauseRequest,
  UpdateEvidenceRequest,
} from '../../types';

export const drillPlansApi = {
  list(params?: ListParams) {
    return get<(DrillPlan & { overdue: boolean; approaching: boolean })[]>('/plans', { params });
  },

  get(id: string) {
    return get<PlanDetail>(`/plans/${id}`);
  },

  create(data: CreatePlanRequest) {
    return post<DrillPlan>('/plans', data);
  },

  update(id: string, data: UpdatePlanRequest) {
    return put<DrillPlan>(`/plans/${id}`, data);
  },

  approve(id: string, operator_id: string) {
    const data: ApproveRequest = { operator_id };
    return post<DrillPlan>(`/plans/${id}/approve`, data);
  },

  sync(id: string, operator_id: string) {
    const data: SyncRequest = { operator_id };
    return post<DrillPlan>(`/plans/${id}/sync`, data);
  },

  reject(id: string, data: RejectRequest) {
    return post<DrillPlan>(`/plans/${id}/reject`, data);
  },

  batch(data: BatchRequest) {
    return post<BatchResult>('/plans/batch', data);
  },

  addAuditNote(id: string, data: AuditNoteRequest) {
    return post<void>(`/plans/${id}/audit-note`, data);
  },

  addAnomalyCause(id: string, data: AnomalyCauseRequest) {
    return post<void>(`/plans/${id}/anomaly-cause`, data);
  },

  updateEvidence(id: string, evidence_json: string, operator_id: string) {
    const data: UpdateEvidenceRequest = { evidence_json, operator_id };
    return put<DrillPlan>(`/plans/${id}/evidence`, data);
  },
};

import { get, post, put } from '../client';
import type {
  DrillAppointment,
  AppointmentDetail,
  ListParams,
  CreateAppointmentRequest,
  UpdateAppointmentRequest,
  ApproveRequest,
  SyncRequest,
  RejectRequest,
  BatchRequest,
  BatchResult,
  AuditNoteRequest,
  AnomalyCauseRequest,
  UpdateEvidenceRequest,
} from '../../types';

export const drillAppointmentsApi = {
  list(params?: ListParams) {
    return get<(DrillAppointment & { overdue: boolean; approaching: boolean })[]>('/appointments', { params });
  },

  get(id: string) {
    return get<AppointmentDetail>(`/appointments/${id}`);
  },

  create(data: CreateAppointmentRequest) {
    return post<DrillAppointment>('/appointments', data);
  },

  update(id: string, data: UpdateAppointmentRequest) {
    return put<DrillAppointment>(`/appointments/${id}`, data);
  },

  approve(id: string, operator_id: string) {
    const data: ApproveRequest = { operator_id };
    return post<DrillAppointment>(`/appointments/${id}/approve`, data);
  },

  sync(id: string, operator_id: string) {
    const data: SyncRequest = { operator_id };
    return post<DrillAppointment>(`/appointments/${id}/sync`, data);
  },

  reject(id: string, data: RejectRequest) {
    return post<DrillAppointment>(`/appointments/${id}/reject`, data);
  },

  batch(data: BatchRequest) {
    return post<BatchResult>('/appointments/batch', data);
  },

  addAuditNote(id: string, data: AuditNoteRequest) {
    return post<void>(`/appointments/${id}/audit-note`, data);
  },

  addAnomalyCause(id: string, data: AnomalyCauseRequest) {
    return post<void>(`/appointments/${id}/anomaly-cause`, data);
  },

  updateEvidence(id: string, evidence_json: string, operator_id: string) {
    const data: UpdateEvidenceRequest = { evidence_json, operator_id };
    return put<DrillAppointment>(`/appointments/${id}/evidence`, data);
  },
};

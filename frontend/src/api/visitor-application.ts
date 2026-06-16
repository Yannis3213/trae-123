import { apiGet, apiPost } from './client';

export interface QueryVisitorApplicationParams {
  status?: string;
  module?: string;
  is_overdue?: number;
  materials_status?: string;
  handler?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateVisitorApplicationData {
  visitor_name: string;
  visitor_phone?: string;
  visitor_id_card?: string;
  company_name: string;
  host_name?: string;
  host_department?: string;
  visit_purpose?: string;
  visit_date: string;
  expected_entry_time?: string;
  expected_exit_time?: string;
  vehicle_plate?: string;
  materials_status?: string;
  missing_materials_desc?: string;
  module?: string;
  audit_notes?: string;
  operator?: string;
  operator_role?: string;
}

export interface TransitionStatusData {
  new_status: string;
  operator: string;
  operator_role: string;
  notes?: string;
  exception_reason?: string;
}

export interface BatchTransitionData {
  ids: number[];
  new_status: string;
  operator: string;
  operator_role: string;
  notes?: string;
  exception_reason?: string;
}

export interface ReturnForCorrectionData {
  operator: string;
  operator_role: string;
  exception_reason: string;
  notes?: string;
}

export interface MaterialItem {
  material_name: string;
  material_status: 'pending' | 'supplemented' | 'verified';
  remarks?: string;
  supplemented_by?: string;
  supplement_time?: string;
  id?: number;
  application_id?: number;
  application_no?: string;
  supplemented_by_role?: string;
  created_at?: string;
}

export interface SupplementMaterialsData {
  operator: string;
  operator_role: string;
  materials: MaterialItem[];
  notes?: string;
  auto_transition?: boolean;
}

export interface ReviewConflictData {
  operator: string;
  operator_role: string;
  review_result: 'resolved' | 'rejected' | 'escalated';
  review_notes: string;
  exception_reason?: string;
  auto_transition?: boolean;
}

export interface ReleaseOverdueData {
  operator: string;
  operator_role: string;
  release_notes: string;
  exception_reason?: string;
  notes?: string;
}

export function getApplications(params?: QueryVisitorApplicationParams) {
  return apiGet('/visitor-applications', params as Record<string, string | number | undefined>);
}

export function getApplication(id: number) {
  return apiGet(`/visitor-applications/${id}`);
}

export function createApplication(data: CreateVisitorApplicationData) {
  return apiPost('/visitor-applications', data);
}

export function transitionStatus(id: number, data: TransitionStatusData) {
  return apiPost(`/visitor-applications/${id}/transition`, data);
}

export function batchTransition(data: BatchTransitionData) {
  return apiPost('/visitor-applications/batch-transition', data);
}

export function returnForCorrection(id: number, data: ReturnForCorrectionData) {
  return apiPost(`/visitor-applications/${id}/return-for-correction`, data);
}

export function supplementMaterials(id: number, data: SupplementMaterialsData) {
  return apiPost(`/visitor-applications/${id}/supplement-materials`, data);
}

export function reviewConflict(id: number, data: ReviewConflictData) {
  return apiPost(`/visitor-applications/${id}/review-conflict`, data);
}

export function releaseOverdue(id: number, data: ReleaseOverdueData) {
  return apiPost(`/visitor-applications/${id}/release-overdue`, data);
}

export function getStatistics() {
  return apiGet('/visitor-applications/statistics');
}

export async function exportCsv(params?: QueryVisitorApplicationParams): Promise<void> {
  const qs = buildExportQueryString(params);
  const res = await fetch('/api/visitor-applications/export' + qs, {
    method: 'GET',
    headers: { 'X-User-Role': encodeURIComponent(localStorage.getItem('currentRole') || '企业客服') },
  });
  if (!res.ok) {
    throw new Error(`Export CSV failed: ${res.status} ${res.statusText}`);
  }
  const blob = await res.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'visitor-applications.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

function buildExportQueryString(params?: Record<string, string | number | undefined>): string {
  if (!params) return '';
  const parts: string[] = [];
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
    }
  });
  return parts.length > 0 ? '?' + parts.join('&') : '';
}

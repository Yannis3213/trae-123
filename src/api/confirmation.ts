import api from './index'
import type { ConfirmationForm, FormEvidence, AuditTrail } from '@/types'

export interface ConfirmationListParams {
  page?: number
  page_size?: number
  status?: string
  keyword?: string
}

export interface ConfirmationListResponse {
  items: ConfirmationForm[]
  total: number
  page: number
  page_size: number
}

export function getConfirmationForms(params: ConfirmationListParams) {
  return api.get<ConfirmationListResponse>('/confirmation-forms', { params })
}

export function getConfirmationForm(id: number) {
  return api.get<ConfirmationForm & { available_actions: string[] }>(`/confirmation-forms/${id}`)
}

export function createConfirmationForm(data: { form_no: string; title: string }) {
  return api.post<ConfirmationForm>('/confirmation-forms', data)
}

export function rectifyForm(id: number, data: { evidence_ids?: string; exception_reason?: string }) {
  return api.put(`/confirmation-forms/${id}/rectify`, data)
}

export function processForm(id: number, data: { reject?: boolean; evidence_ids?: string; exception_reason?: string }) {
  return api.put(`/confirmation-forms/${id}/process`, data)
}

export function reviewForm(id: number, data: { reject?: boolean; evidence_ids?: string; exception_reason?: string }) {
  return api.put(`/confirmation-forms/${id}/review`, data)
}

export function uploadEvidence(id: number, data: { file_name: string; file_path: string }) {
  return api.post<FormEvidence>(`/confirmation-forms/${id}/evidence`, data)
}

export function getEvidenceList(id: number) {
  return api.get<{ items: FormEvidence[] }>(`/confirmation-forms/${id}/evidence`)
}

export function getFormAuditTrails(id: number) {
  return api.get<{ items: AuditTrail[] }>(`/confirmation-forms/${id}/audit-trails`)
}

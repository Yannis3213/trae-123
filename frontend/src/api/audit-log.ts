import { apiGet } from './client';

export interface QueryAuditLogParams {
  application_no?: string;
  operator_role?: string;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export function getAuditLogs(params?: QueryAuditLogParams) {
  return apiGet('/audit-logs', params as Record<string, string | number | undefined>);
}

export function getApplicationLogs(applicationId: number) {
  return apiGet(`/audit-logs/application/${applicationId}`);
}

export function getTimeline(applicationId: number) {
  return apiGet(`/audit-logs/application/${applicationId}/timeline`);
}

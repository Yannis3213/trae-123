const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  getUsers: () => request<any[]>('/users'),
  getUsersByRole: (role: string) => request<any[]>(`/users/role/${role}`),

  getReports: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ data: any[]; total: number; page: number; pageSize: number }>(`/reports?${qs}`);
  },
  getReport: (id: string) => request<any>(`/reports/${id}`),
  createReport: (data: any) => request<any>('/reports', { method: 'POST', body: JSON.stringify(data) }),
  updateReport: (id: string, data: any) => request<any>(`/reports/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  submitReport: (id: string, data: any) => request<any>(`/reports/${id}/submit`, { method: 'POST', body: JSON.stringify(data) }),
  reviewReport: (id: string, data: any) => request<any>(`/reports/${id}/review`, { method: 'POST', body: JSON.stringify(data) }),
  approveReport: (id: string, data: any) => request<any>(`/reports/${id}/approve`, { method: 'POST', body: JSON.stringify(data) }),
  returnReport: (id: string, data: any) => request<any>(`/reports/${id}/return`, { method: 'POST', body: JSON.stringify(data) }),
  correctReport: (id: string, data: any) => request<any>(`/reports/${id}/correct`, { method: 'POST', body: JSON.stringify(data) }),
  correctWithUpdate: (id: string, data: any) => request<any>(`/reports/${id}/correct-submit`, { method: 'POST', body: JSON.stringify(data) }),
  batchImport: (data: any) => request<any>('/reports/batch', { method: 'POST', body: JSON.stringify(data) }),

  getBatches: () => request<any[]>('/batch'),
  getBatch: (id: string) => request<any>(`/batch/${id}`),

  getAuditLogs: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ data: any[]; total: number }>(`/audit?${qs}`);
  },
  getReportAudit: (reportId: string) => request<any[]>(`/audit/${reportId}`),

  exportReports: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/export?${qs}`);
  },
  exportAudit: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/export/audit?${qs}`);
  },
};

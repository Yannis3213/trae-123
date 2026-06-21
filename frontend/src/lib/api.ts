import { get } from 'svelte/store';
import { currentUser } from './stores';
import type {
  ChangeRequest, DetailResponse, ListResponse, MetaInfo, User,
  Attachment, AuditNote, ExceptionRecord, ProcessAction
} from './types';

const API_BASE = '';

function getHeaders(): Record<string, string> {
  const user = get(currentUser);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (user) {
    headers['X-User-Name'] = user.username;
    headers['X-User-Role'] = user.role;
  }
  return headers;
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: { ...getHeaders(), ...(opts.headers ?? {}) },
  });
  if (!res.ok) {
    const err: any = new Error(`HTTP ${res.status}`);
    try {
      err.body = await res.json();
    } catch {}
    err.status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

export const api = {
  meta: (): Promise<MetaInfo> => request('/api/meta'),
  users: (): Promise<User[]> => request('/api/users'),
  health: (): Promise<{ ok: boolean; time: string }> => request('/api/health'),

  listRequests: (params: Record<string, string> = {}): Promise<ListResponse> => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/change-requests${qs ? '?' + qs : ''}`);
  },

  getRequest: (id: number): Promise<DetailResponse> => request(`/api/change-requests/${id}`),

  createRequest: (data: any): Promise<{ request: ChangeRequest }> =>
    request('/api/change-requests', { method: 'POST', body: JSON.stringify(data) }),

  updateRequest: (id: number, data: any): Promise<{ request: ChangeRequest }> =>
    request(`/api/change-requests/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  lockRequest: (id: number): Promise<{ ok: boolean }> =>
    request(`/api/change-requests/${id}/lock`, { method: 'POST' }),

  unlockRequest: (id: number): Promise<{ ok: boolean }> =>
    request(`/api/change-requests/${id}/unlock`, { method: 'POST' }),

  actionRequest: (id: number, data: {
    action: ProcessAction;
    comment?: string;
    evidence?: string;
    exception_type?: 'missing_materials' | 'overdue' | 'returned';
    exception_reason?: string;
    audit_note?: string;
    expected_version?: number;
  }): Promise<{ request: ChangeRequest }> =>
    request(`/api/change-requests/${id}/action`, { method: 'POST', body: JSON.stringify(data) }),

  batchAction: (data: {
    ids: number[];
    action: ProcessAction;
    comment?: string;
    evidence?: string;
    exception_type?: 'missing_materials' | 'overdue' | 'returned';
    exception_reason?: string;
    audit_note?: string;
  }): Promise<{ results: { id: number; success: boolean; error?: string }[] }> =>
    request('/api/change-requests/batch-action', { method: 'POST', body: JSON.stringify(data) }),

  addAttachment: (requestId: number, data: { file_name: string; file_type?: string; file_size?: number }): Promise<{ attachment: Attachment }> =>
    request(`/api/change-requests/${requestId}/attachments`, { method: 'POST', body: JSON.stringify(data) }),

  deleteAttachment: (id: number): Promise<{ ok: boolean }> =>
    request(`/api/attachments/${id}`, { method: 'DELETE' }),

  addAuditNote: (requestId: number, data: { note_type: 'comment' | 'warning' | 'flag' | 'exception'; content: string }): Promise<{ note: AuditNote }> =>
    request(`/api/change-requests/${requestId}/audit-notes`, { method: 'POST', body: JSON.stringify(data) }),

  resolveException: (id: number, data: { resolution: string }): Promise<{ exception: ExceptionRecord }> =>
    request(`/api/exceptions/${id}/resolve`, { method: 'POST', body: JSON.stringify(data) }),
};

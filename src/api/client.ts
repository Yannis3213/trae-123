import useStore from '../store/useStore';
import type { LossRecord, LossRecordDetail, WarningItem, BatchResult } from '../../shared/types';

const BASE = '';

function getUserId(): string {
  const user = useStore.getState().user;
  return user?.id || '';
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-user-id': getUserId(),
    ...(options.headers as Record<string, string> || {}),
  };

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: '请求失败' }));
    throw new Error(body.message || body.error || `请求失败 (${res.status})`);
  }

  return res.json();
}

export async function login(username: string) {
  return request<{ id: string; username: string; displayName: string; role: string }>(
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify({ username }) }
  );
}

export async function getMe() {
  return request<{ id: string; username: string; displayName: string; role: string }>('/api/auth/me');
}

export async function getRecords(filters?: {
  status?: string;
  module?: string;
  keyword?: string;
  group?: string;
  queue?: string;
}): Promise<LossRecord[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.module) params.set('module', filters.module);
  if (filters?.keyword) params.set('keyword', filters.keyword);
  if (filters?.group) params.set('group', filters.group);
  if (filters?.queue && filters.queue !== 'all') params.set('queue', filters.queue);
  const qs = params.toString();
  return request<LossRecord[]>(`/api/records${qs ? `?${qs}` : ''}`);
}

export async function getRecord(id: string): Promise<LossRecordDetail> {
  return request<LossRecordDetail>(`/api/records/${id}`);
}

export async function createRecord(data: Partial<LossRecord>): Promise<LossRecord> {
  return request<LossRecord>('/api/records', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function submitRecord(id: string, version: number): Promise<LossRecord> {
  return request<LossRecord>(`/api/records/${id}/submit`, {
    method: 'PUT',
    body: JSON.stringify({ version }),
  });
}

export async function approveRecord(
  id: string,
  version: number,
  opinion: string,
  auditNote: string
): Promise<LossRecord> {
  return request<LossRecord>(`/api/records/${id}/approve`, {
    method: 'PUT',
    body: JSON.stringify({ version, opinion, auditNote }),
  });
}

export async function rejectRecord(
  id: string,
  version: number,
  opinion: string,
  auditNote: string
): Promise<LossRecord> {
  return request<LossRecord>(`/api/records/${id}/reject`, {
    method: 'PUT',
    body: JSON.stringify({ version, opinion, auditNote }),
  });
}

export async function resubmitRecord(id: string, version: number): Promise<LossRecord> {
  return request<LossRecord>(`/api/records/${id}/resubmit`, {
    method: 'PUT',
    body: JSON.stringify({ version }),
  });
}

export async function archiveRecord(
  id: string,
  version: number,
  opinion: string,
  auditNote: string
): Promise<LossRecord> {
  return request<LossRecord>(`/api/records/${id}/archive`, {
    method: 'PUT',
    body: JSON.stringify({ version, opinion, auditNote }),
  });
}

export async function supplementRecord(
  id: string,
  fileName: string,
  fileUrl: string
): Promise<LossRecord> {
  return request<LossRecord>(`/api/records/${id}/supplement`, {
    method: 'PUT',
    body: JSON.stringify({ fileName, fileUrl }),
  });
}

export async function batchProcess(
  ids: string[],
  action: string
): Promise<BatchResult[]> {
  return request<BatchResult[]>('/api/records/batch', {
    method: 'POST',
    body: JSON.stringify({ ids, action }),
  });
}

export async function getAuditTrail(
  id: string
): Promise<import('../../shared/types').ProcessingRecord[]> {
  return request<import('../../shared/types').ProcessingRecord[]>(
    `/api/records/${id}/audit-trail`
  );
}

export async function getWarnings(scope: 'all' | 'mine' = 'all'): Promise<{
  normal: WarningItem[];
  nearExpiry: WarningItem[];
  overdue: WarningItem[];
}> {
  const params = new URLSearchParams();
  if (scope === 'mine') params.set('scope', 'mine');
  const qs = params.toString();
  return request<{
    normal: WarningItem[];
    nearExpiry: WarningItem[];
    overdue: WarningItem[];
  }>(`/api/warnings${qs ? `?${qs}` : ''}`);
}

export async function getStats(scope: 'all' | 'mine' = 'all'): Promise<any> {
  const params = new URLSearchParams();
  if (scope === 'mine') params.set('scope', 'mine');
  const qs = params.toString();
  return request<any>(`/api/stats${qs ? `?${qs}` : ''}`);
}

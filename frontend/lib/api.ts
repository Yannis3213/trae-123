'use client';

import {
  User,
  ScheduleRecord,
  ScheduleRecordDetail,
  PaginatedResponse,
  StatisticsData,
  ModuleStatistics,
  BatchResultItem,
  ProcessingRecord,
  AuditNote,
  ExceptionReason,
  Attachment,
  RecordActionsResponse,
} from './types';

const API_BASE = '/api';

function getHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const currentUser = localStorage.getItem('currentUser');
    if (currentUser) {
      const user = JSON.parse(currentUser);
      headers['x-user-username'] = user.username;
    }
  }
  return headers;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...getHeaders(),
      ...options.headers,
    },
  });

  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) {
        message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return res.json();
}

export const api = {
  getCurrentUser: () => request<User>('/users/current'),
  listUsers: () => request<User[]>('/users'),
  getStatistics: () => request<StatisticsData>('/records/statistics'),

  listRecords: (params: {
    status?: string;
    urgency?: string;
    store_name?: string;
    schedule_month?: string;
    module?: string;
    group?: string;
    page?: number;
    page_size?: number;
  }) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        searchParams.set(k, String(v));
      }
    });
    return request<PaginatedResponse<ScheduleRecord>>(`/records?${searchParams.toString()}`);
  },

  getModuleStatistics: () =>
    request<ModuleStatistics[]>('/records/module-statistics'),

  getRecord: (id: number) => request<ScheduleRecordDetail>(`/records/${id}`),

  createRecord: (data: {
    store_name: string;
    schedule_month: string;
    shift_count?: number;
    shift_evidence?: string;
    attendance_count?: number;
    attendance_evidence?: string;
  }) => request<ScheduleRecordDetail>('/records', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  updateRecord: (id: number, data: {
    shift_count?: number;
    shift_evidence?: string;
    attendance_count?: number;
    attendance_evidence?: string;
  }) => request<ScheduleRecordDetail>(`/records/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),

  submitRecord: (id: number, data: {
    version: number;
    opinion?: string;
    shift_count?: number;
    shift_evidence?: string;
    attendance_count?: number;
    attendance_evidence?: string;
  }) => request<ScheduleRecordDetail>(`/records/${id}/submit`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  returnRecord: (id: number, data: {
    version: number;
    opinion: string;
    reason_type?: string;
    shift_count?: number;
    shift_evidence?: string;
    attendance_count?: number;
    attendance_evidence?: string;
  }) => request<ScheduleRecordDetail>(`/records/${id}/return`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  recheckRecord: (id: number, data: {
    version: number;
    opinion?: string;
    shift_count?: number;
    shift_evidence?: string;
    attendance_count?: number;
    attendance_evidence?: string;
  }) => request<ScheduleRecordDetail>(`/records/${id}/recheck`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  archiveRecord: (id: number, data: {
    version: number;
    opinion?: string;
  }) => request<ScheduleRecordDetail>(`/records/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  batchAction: (data: {
    record_ids: number[];
    action: string;
    opinion?: string;
  }) => request<BatchResultItem[]>('/records/batch', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getProcessingRecords: (id: number) =>
    request<ProcessingRecord[]>(`/records/${id}/processing-records`),

  getAuditNotes: (id: number) =>
    request<AuditNote[]>(`/records/${id}/audit-notes`),

  getExceptionReasons: (id: number) =>
    request<ExceptionReason[]>(`/records/${id}/exception-reasons`),

  getAttachments: (id: number) =>
    request<Attachment[]>(`/records/${id}/attachments`),

  getRecordActions: (id: number) =>
    request<RecordActionsResponse>(`/records/${id}/actions`),
};

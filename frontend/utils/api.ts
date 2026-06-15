export const API_BASE = 'http://localhost:8010/api';

export type ApiErrorHandler = (status: number, code?: number | string, message?: string) => void;

const errorHandlers: ApiErrorHandler[] = [];

export function addApiErrorHandler(handler: ApiErrorHandler) {
  errorHandlers.push(handler);
  return () => {
    const idx = errorHandlers.indexOf(handler);
    if (idx >= 0) errorHandlers.splice(idx, 1);
  };
}

function triggerErrorHandlers(status: number, code?: number | string, message?: string) {
  for (const h of errorHandlers) {
    try { h(status, code, message); } catch (e) { console.error(e); }
  }
}

export async function api<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; message?: string; code?: number | string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  try {
    const resp = await fetch(API_BASE + path, {
      ...options,
      headers,
      credentials: 'include',
    });
    const text = await resp.text();
    try {
      const result = JSON.parse(text);
      if (resp.status === 401 && result.code === 40101) {
        triggerErrorHandlers(401, result.code, result.message);
        if (typeof globalThis !== 'undefined' && globalThis.location) {
          globalThis.location.href = '/login';
        }
      }
      if (resp.status === 403) {
        triggerErrorHandlers(403, result.code, result.message);
      }
      return result;
    } catch {
      if (resp.status === 403) {
        triggerErrorHandlers(403, undefined, text);
      }
      return { success: resp.ok, message: text };
    }
  } catch (e: any) {
    return { success: false, message: e.message || '网络错误' };
  }
}

export async function getCurrentUser(): Promise<{ success: boolean; data?: any; message?: string }> {
  return api('/auth/me');
}

export const ROLE_LABEL: Record<string, string> = {
  nurse: '导诊护士',
  doctor: '全科医生',
  director: '医务科主任',
};

export const STATUS_STYLE: Record<string, string> = {
  pending_submit: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  returned: 'bg-red-100 text-red-800 border-red-300',
  resubmitted: 'bg-blue-100 text-blue-800 border-blue-300',
  doctor_processing: 'bg-purple-100 text-purple-800 border-purple-300',
  doctor_approved: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  director_reviewing: 'bg-cyan-100 text-cyan-800 border-cyan-300',
  director_approved: 'bg-green-100 text-green-800 border-green-300',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  overdue: 'bg-rose-100 text-rose-800 border-rose-300',
  rejected: 'bg-gray-100 text-gray-800 border-gray-300',
};

export const EVIDENCE_STATUS_LABEL: Record<string, string> = {
  missing: '缺失', uploaded: '已上传', verified: '已核验', rejected: '被驳回', conflict: '冲突',
};

export const EVIDENCE_STATUS_STYLE: Record<string, string> = {
  missing: 'bg-gray-100 text-gray-600',
  uploaded: 'bg-blue-100 text-blue-700',
  verified: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  conflict: 'bg-orange-100 text-orange-700',
};

export function cls(...xs: (string | false | undefined)[]) {
  return xs.filter(Boolean).join(' ');
}

export function formatDate(d?: string | null) {
  if (!d) return '-';
  return d.replace('T', ' ').slice(0, 16);
}

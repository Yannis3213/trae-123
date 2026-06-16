import type { GridEvent, User, AuditLog, EventStatus, Role, Priority, BatchResult } from "./types.ts";

const API_BASE = "http://localhost:8009/api";

async function request<T = any>(
  path: string,
  init?: RequestInit,
): Promise<{ code: number; data: T; message?: string }> {
  const resp = await fetch(API_BASE + path, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error((body as any).message || `请求失败 ${resp.status}`);
  }
  return resp.json();
}

export const api = {
  health: () => fetch(API_BASE + "/health").then((r) => r.json()),

  getUsers: () => request<User[]>("/users"),

  login: (username: string) =>
    request<User>("/login", {
      method: "POST",
      body: JSON.stringify({ username }),
    }),

  getEvents: (params: {
    role?: Role;
    userId?: string;
    status?: EventStatus;
    keyword?: string;
    priority?: string;
    overdue?: string;
  }) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.set(k, v as string);
    });
    return request<{ list: GridEvent[]; total: number; stats: Record<string, number> }>(
      `/events?${q.toString()}`,
    );
  },

  getEventDetail: (id: string) =>
    request<{ event: GridEvent; audits: AuditLog[] }>(`/events/${id}`),

  processEvent: (params: {
    eventId: string;
    operatorId: string;
    action: "sign" | "return" | "complete" | "dispatch";
    result?: string;
    returnReason?: string;
    auditRemark?: string;
    targetUserId?: string;
  }) =>
    request<GridEvent>("/events/process", {
      method: "POST",
      body: JSON.stringify(params),
    }),

  batchProcess: (params: {
    eventIds: string[];
    operatorId: string;
    action: "sign" | "return" | "complete";
    result?: string;
    returnReason?: string;
    auditRemark?: string;
  }) =>
    request<{ results: BatchResult[]; allSuccess: boolean; summary: string }>(
      "/events/batch",
      {
        method: "POST",
        body: JSON.stringify(params),
      },
    ),

  getEventBatchFails: (eventId: string) =>
    request<any[]>(`/events/${eventId}/batch-fails`),

  getRecentBatches: (limit = 10) =>
    request<any[]>(`/batches/recent?limit=${limit}`),
};

export function parseJsonField<T>(raw: string, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const API_BASE = "/api";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export function setToken(token: string) {
  localStorage.setItem("token", token);
}

export function clearToken() {
  localStorage.removeItem("token");
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const url = `${API_BASE}${path}`;

  const urlWithToken = token ? `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : url;

  const res = await fetch(urlWithToken, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login(username: string, password: string) {
    return request<any>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  },
  getMe() {
    return request<any>("/auth/me");
  },

  listDispatches(params: Record<string, any> = {}) {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/dispatches${qs ? "?" + qs : ""}`);
  },
  getDispatch(id: number) {
    return request<any>(`/dispatches/${id}`);
  },
  createDispatch(data: any) {
    return request<any>("/dispatches", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  updateDispatch(id: number, data: any) {
    return request<any>(`/dispatches/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  dispatchAction(id: number, data: any) {
    return request<any>(`/dispatches/${id}/action`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  getAuditLogs(dispatchId: number) {
    return request<any>(`/dispatches/${dispatchId}/audit-logs`);
  },
  validateDispatch(id: number) {
    return request<any>(`/dispatches/${id}/validate`);
  },

  getQueue(queueType: string, params: Record<string, any> = {}) {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/queues/${queueType}${qs ? "?" + qs : ""}`);
  },
  getQueueStats(queueType: string) {
    return request<any>(`/queues/${queueType}/stats`);
  },
  getMyQueue() {
    return request<any>("/queues/my");
  },
  queueAction(queueType: string, dispatchId: number, data: any) {
    return request<any>(`/queues/${queueType}/${dispatchId}/action`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  listBatches(params: Record<string, any> = {}) {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/batches${qs ? "?" + qs : ""}`);
  },
  getBatch(id: number) {
    return request<any>(`/batches/${id}`);
  },
  getBatchRecords(id: number, status?: string) {
    const qs = status ? `?status=${status}` : "";
    return request<any>(`/batches/${id}/records${qs}`);
  },
  importBatch(data: { rows: any[]; batch_name: string; source?: string }) {
    return request<any>("/batches/import", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  listAuditLogs(params: Record<string, any> = {}) {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/audit-logs${qs ? "?" + qs : ""}`);
  },
};

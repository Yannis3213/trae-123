import type {
  User, PartsOrder, AuditTrail, Evidence, QueueItem, OperationOutcome, LatestOutcomeSummary,
  BatchProcessResponse, ApiResponse,
} from "./types.ts";

const API_BASE = "http://127.0.0.1:8009/api";

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  try {
    const userStr = localStorage.getItem("current_user");
    if (userStr) {
      const user = JSON.parse(userStr) as User;
      headers["X-User-Id"] = String(user.id);
      headers["X-User-Role"] = user.role;
    }
  } catch (_e) {
    // ignore
  }
  return headers;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const url = `${API_BASE}${path}`;
  const mergedOptions: RequestInit = {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  };
  const resp = await fetch(url, mergedOptions);
  return (await resp.json()) as ApiResponse<T>;
}

export async function login(username: string, password: string) {
  const resp = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return resp.json();
}

export async function listUsers() {
  return request<User[]>("/auth/users");
}

export async function listPartsOrders(params?: Record<string, string>) {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request<PartsOrder[]>(`/parts-orders${qs}`);
}

export async function getPartsOrder(id: string) {
  return request<PartsOrder>(`/parts-orders/${id}`);
}

export async function createPartsOrder(data: Record<string, unknown>) {
  return request("/parts-orders", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updatePartsOrder(id: string, data: Record<string, unknown>) {
  return request(`/parts-orders/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function updateStatus(id: string, action: string, version: number, remark?: string) {
  return request(`/parts-orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ action, version, remark }),
  });
}

export async function batchProcess(items: { id: string; version: number }[], action: string, remark?: string) {
  return request<BatchProcessResponse>("/parts-orders/batch", {
    method: "POST",
    body: JSON.stringify({ items, action, remark }),
  });
}

export async function getAuditTrail(id: string) {
  return request<AuditTrail[]>(`/parts-orders/${id}/audit`);
}

export async function getEvidence(id: string) {
  return request<Evidence[]>(`/parts-orders/${id}/evidence`);
}

export async function listOperationOutcomes(id: string) {
  return request<OperationOutcome[]>(`/parts-orders/${id}/outcomes`);
}

export async function fetchOutcomeSummary(ids: string[]) {
  return request<Record<string, LatestOutcomeSummary>>("/parts-orders/outcomes-summary", {
    method: "POST",
    body: JSON.stringify({ ids }),
  });
}

export async function createEvidence(data: Record<string, unknown>) {
  return request("/evidence", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getMonthEndQueue() {
  return request<QueueItem[]>("/dashboard/queue");
}

export const API_BASE = "http://localhost:8109/api";

export async function request(path: string, options: RequestInit = {}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (typeof localStorage !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const result = await response.json();

  if (result.code !== 0) {
    throw new Error(result.message || "请求失败");
  }

  return result;
}

export async function login(username: string, password: string) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function getMe() {
  return request("/auth/me");
}

export async function getOrders(params: {
  status?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
}) {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.keyword) query.set("keyword", params.keyword);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  return request(`/orders?${query.toString()}`);
}

export async function getOrder(id: string) {
  return request(`/orders/${id}`);
}

export async function createOrder(data: unknown) {
  return request("/orders", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function submitOrder(id: string) {
  return request(`/orders/${id}/submit`, {
    method: "POST",
  });
}

export async function correctOrder(id: string, data: {
  correctionReason: string;
  evidenceURL?: string;
  [key: string]: unknown;
}) {
  return request(`/orders/${id}/correct`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function auditOrder(id: string, data: {
  pass: boolean;
  remark?: string;
  evidenceURL?: string;
  returnReason?: string;
}) {
  return request(`/orders/${id}/audit`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function reviewOrder(id: string, data: {
  pass: boolean;
  remark?: string;
  evidenceURL?: string;
  returnReason?: string;
}) {
  return request(`/orders/${id}/review`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function batchProcess(data: {
  OrderIDs: string[];
  Action: string;
  Remark?: string;
  EvidenceURL?: string;
  ReturnReason?: string;
}) {
  return request("/batch/process", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getWarningQueue() {
  return request("/warning-queue");
}

export async function getStatistics() {
  return request("/statistics");
}

export async function getAuditLogs(orderID: string, page: number, pageSize: number) {
  const query = new URLSearchParams();
  query.set("orderID", orderID);
  query.set("page", String(page));
  query.set("pageSize", String(pageSize));
  return request(`/audit-logs?${query.toString()}`);
}

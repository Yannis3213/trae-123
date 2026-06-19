const API_BASE = "/api";

async function apiFetch(path, options = {}) {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    throw new Error("未登录");
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "请求失败");
  return data;
}

export async function login(username, password) {
  const data = await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  if (typeof window !== "undefined") {
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
  }
  return data;
}

export async function fetchMe() {
  return apiFetch("/auth/me");
}

export async function fetchRenewalTasks(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return apiFetch(`/renewal-tasks${qs ? `?${qs}` : ""}`);
}

export async function fetchRenewalTask(id) {
  return apiFetch(`/renewal-tasks/${id}`);
}

export async function createRenewalTask(data) {
  return apiFetch("/renewal-tasks", { method: "POST", body: JSON.stringify(data) });
}

export async function updateRenewalTask(id, data) {
  return apiFetch(`/renewal-tasks/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export async function changeTaskStatus(id, action, extra = {}) {
  return apiFetch(`/renewal-tasks/${id}/status`, { method: "PUT", body: JSON.stringify({ action, ...extra }) });
}

export async function batchImport(records, source = "批量导入", fileName = "") {
  return apiFetch("/batch-import", { method: "POST", body: JSON.stringify({ records, source, file_name: fileName }) });
}

export async function fetchBatches() {
  return apiFetch("/batch-import");
}

export async function fetchBatchDetail(batchId) {
  return apiFetch(`/batch-import/${batchId}`);
}

export async function fetchBatchResults(batchId) {
  return apiFetch(`/batch-import/${batchId}/results`);
}

export async function fetchAuditTrail(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return apiFetch(`/audit-trail${qs ? `?${qs}` : ""}`);
}

export async function fetchTaskAuditTrail(taskId) {
  return apiFetch(`/audit-trail/task/${taskId}`);
}

export async function fetchStatistics() {
  return apiFetch("/statistics");
}

export async function fetchOfflineLedger(batchId) {
  const qs = batchId ? `?batch_id=${batchId}` : "";
  return apiFetch(`/offline-ledger${qs}`);
}

export async function fetchUsers() {
  return apiFetch("/users");
}

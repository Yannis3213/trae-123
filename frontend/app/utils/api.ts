const API_BASE = "http://localhost:8005/api";

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data;
}

export async function login(username: string, password: string) {
  return request<any>("/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function getUsers() {
  return request<any>("/users");
}

export async function getApplications(params: Record<string, any> = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.append(key, String(value));
    }
  });
  return request<any>(`/applications?${query.toString()}`);
}

export async function getApplicationDetail(id: string) {
  return request<any>(`/applications/${id}`);
}

export async function getApplicationLogs(id: string) {
  return request<any>(`/applications/${id}/logs`);
}

export async function acceptApplication(id: string, data: any) {
  return request<any>(`/applications/${id}/accept`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function dispatchConstruction(id: string, data: any) {
  return request<any>(`/applications/${id}/dispatch`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function startConstruction(id: string, data: any) {
  return request<any>(`/applications/${id}/start-construction`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function finishConstruction(id: string, data: any) {
  return request<any>(`/applications/${id}/finish-construction`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function inspectApplication(id: string, data: any) {
  return request<any>(`/applications/${id}/inspect`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function requestCorrection(id: string, data: any) {
  return request<any>(`/applications/${id}/correction`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function recordException(id: string, data: any) {
  return request<any>(`/applications/${id}/exception`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function batchAccept(data: any) {
  return request<any>("/applications/batch-accept", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function batchDispatch(data: any) {
  return request<any>("/applications/batch-dispatch", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function batchCompleteConstruction(data: any) {
  return request<any>("/applications/batch-complete-construction", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getStatistics() {
  return request<any>("/statistics");
}

export async function getNotifications() {
  return request<any>("/notifications");
}

export async function exportApplications() {
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/export`, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    if (response.headers.get("content-type")?.includes("application/json")) {
      const data = await response.json();
      throw data;
    }
    throw new Error("导出失败");
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `换表申请_${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);

  return { success: true, message: "导出成功" };
}

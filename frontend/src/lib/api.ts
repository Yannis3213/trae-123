const API_BASE = "/api";

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
    }
    const error = await response.json().catch(() => ({ error: "请求失败" }));
    throw new Error(error.error || `请求失败: ${response.status}`);
  }

  return response.json();
}

export const api = {
  login: (username: string, password: string) =>
    request<any>("/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request<any>("/me"),

  getUsers: () => request<any>("/users"),
  getCommissioners: () => request<any>("/users/commissioners"),

  getStatistics: () => request<any>("/statistics"),

  getApplications: (params?: Record<string, any>) => {
    const query = params
      ? "?" + new URLSearchParams(params as any).toString()
      : "";
    return request<any>(`/applications${query}`);
  },

  getApplication: (id: string) => request<any>(`/applications/${id}`),

  createApplication: (data: any) =>
    request<any>("/applications", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateApplication: (id: string, data: any) =>
    request<any>(`/applications/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  getApplicationsByNode: (node: string, params?: Record<string, any>) => {
    const query = params
      ? "?" + new URLSearchParams(params as any).toString()
      : "";
    return request<any>(`/applications/node/${node}${query}`);
  },

  getAuditTrails: (id: string) =>
    request<any>(`/applications/${id}/audit-trails`),

  assignApplications: (data: any) =>
    request<any>("/applications/assign", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  transferApplication: (data: any) =>
    request<any>("/applications/transfer", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  markVisited: (data: any) =>
    request<any>("/applications/visit", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  submitForReview: (data: any) =>
    request<any>("/applications/submit-review", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  batchSubmitForReview: (data: any) =>
    request<any>("/applications/batch-submit-review", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  reviewApplication: (data: any) =>
    request<any>("/applications/review", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  confirmRegistration: (data: any) =>
    request<any>("/applications/confirm", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  rejectApplication: (data: any) =>
    request<any>("/applications/reject", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  reapplyApplication: (data: any) =>
    request<any>("/applications/reapply", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

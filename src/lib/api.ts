const API_BASE = "/api";

function getToken(): string | null {
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("token");
  }
  return null;
}

export function setToken(token: string) {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("token", token);
  }
}

export function clearToken() {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("token");
  }
}

async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }

  return data;
}

export const api = {
  login: (username: string, password: string) =>
    request("/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }),

  getCurrentUser: () => request("/user"),

  getAssessments: (params: Record<string, any> = {}) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.append(key, String(value));
      }
    });
    return request(`/assessments?${searchParams.toString()}`);
  },

  getAssessmentStats: () => request("/assessments/stats"),

  getAssessmentDetail: (id: number) => request(`/assessments/${id}`),

  createAssessment: (data: any) =>
    request("/assessments", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateAssessment: (id: number, data: any) =>
    request(`/assessments/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  handleAssessment: (id: number, data: any) =>
    request(`/assessments/${id}/handle`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  batchHandle: (ids: number[], action: string, data?: {
    remark?: string;
    score?: number;
    suggestion?: string;
    abnormal_reason?: string;
  }) =>
    request("/assessments/batch", {
      method: "POST",
      body: JSON.stringify({ ids, action, ...(data || {}) }),
    }),

  deleteAssessment: (id: number) =>
    request(`/assessments/${id}`, {
      method: "DELETE",
    }),

  getAttachments: (assessmentId: number) =>
    request(`/attachments/by-assessment/${assessmentId}`),

  createAttachment: (assessmentId: number, data: any) =>
    request(`/attachments/by-assessment/${assessmentId}`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deleteAttachment: (id: number) =>
    request(`/attachments/item/${id}`, {
      method: "DELETE",
    }),
};

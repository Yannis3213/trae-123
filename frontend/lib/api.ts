import { BatchOperationResponse, MedicalRecordBase, MedicalRecordDetail, PaginatedResponse, Statistics, User } from "@/types";

const API_BASE_URL = "http://localhost:8108";

function getAuthHeaders(): HeadersInit {
  const username = typeof window !== "undefined" ? localStorage.getItem("username") : null;
  return {
    "Content-Type": "application/json",
    "X-User-Username": username || "",
  };
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "请求失败" }));
    throw new Error(errorData.detail || `请求失败: ${response.status}`);
  }

  if (response.headers.get("content-type")?.includes("application/json")) {
    return response.json();
  }
  return response as unknown as T;
}

export async function login(username: string) {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "登录失败" }));
    throw new Error(error.detail || "登录失败");
  }
  return response.json();
}

export async function getUsers(): Promise<User[]> {
  return apiRequest<User[]>("/api/auth/users");
}

export async function getCurrentUser(): Promise<User> {
  return apiRequest<User>("/api/auth/me");
}

export async function getRecords(params: Record<string, any> = {}): Promise<PaginatedResponse<MedicalRecordBase>> {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });
  return apiRequest<PaginatedResponse<MedicalRecordBase>>(`/api/records?${searchParams.toString()}`);
}

export async function getRecord(id: number): Promise<MedicalRecordDetail> {
  return apiRequest<MedicalRecordDetail>(`/api/records/${id}`);
}

export async function createRecord(data: any) {
  return apiRequest("/api/records", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateRecord(id: number, data: any) {
  return apiRequest(`/api/records/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function submitForQC(recordId: number, version: number) {
  return apiRequest("/api/records/submit-qc", {
    method: "POST",
    body: JSON.stringify({ record_id: recordId, version }),
  });
}

export async function qcReview(recordId: number, passed: boolean, opinion: string, version: number) {
  return apiRequest("/api/records/qc-review", {
    method: "POST",
    body: JSON.stringify({ record_id: recordId, passed, opinion, version }),
  });
}

export async function issueNotice(recordId: number, notice: string, deadline: string, version: number) {
  return apiRequest("/api/records/issue-notice", {
    method: "POST",
    body: JSON.stringify({ record_id: recordId, notice, deadline, version }),
  });
}

export async function submitRectification(recordId: number, content: string, version: number) {
  return apiRequest("/api/records/submit-rectification", {
    method: "POST",
    body: JSON.stringify({ record_id: recordId, content, version }),
  });
}

export async function reviewRectification(recordId: number, passed: boolean, opinion: string, version: number) {
  return apiRequest("/api/records/review-rectification", {
    method: "POST",
    body: JSON.stringify({ record_id: recordId, passed, opinion, version }),
  });
}

export async function getStatistics(): Promise<Statistics> {
  return apiRequest<Statistics>("/api/records/statistics");
}

export async function batchSubmit(recordIds: number[]) {
  return apiRequest<BatchOperationResponse>("/api/records/batch-submit", {
    method: "POST",
    body: JSON.stringify({ record_ids: recordIds }),
  });
}

export async function batchQC(recordIds: number[], passed: boolean, opinion: string) {
  return apiRequest<BatchOperationResponse>("/api/records/batch-qc", {
    method: "POST",
    body: JSON.stringify({ record_ids: recordIds, passed, opinion }),
  });
}

export async function batchReview(recordIds: number[], passed: boolean, opinion: string) {
  return apiRequest<BatchOperationResponse>("/api/records/batch-review", {
    method: "POST",
    body: JSON.stringify({ record_ids: recordIds, passed, opinion }),
  });
}

export async function uploadAttachment(recordId: number, file: File, category: string) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", category);
  const username = typeof window !== "undefined" ? localStorage.getItem("username") : null;
  const response = await fetch(`${API_BASE_URL}/api/records/${recordId}/attachments`, {
    method: "POST",
    headers: { "X-User-Username": username || "" },
    body: formData,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "上传失败" }));
    throw new Error(error.detail || "上传失败");
  }
  return response.json();
}

export async function deleteAttachment(recordId: number, attachmentId: number) {
  return apiRequest(`/api/records/${recordId}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

export async function exportRecords(params: Record<string, any> = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });
  const username = typeof window !== "undefined" ? localStorage.getItem("username") : null;
  const response = await fetch(`${API_BASE_URL}/api/records/export?${searchParams.toString()}`, {
    headers: {
      "X-User-Username": username || "",
    },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "导出失败" }));
    throw new Error(error.detail || "导出失败");
  }
  return response;
}

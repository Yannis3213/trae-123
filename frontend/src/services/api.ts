import type {
  FeedingRecord,
  FeedingRecordList,
  FeedingRecordInput,
  TransitionResult,
  UserInfo,
} from "../types";

const API_BASE = "/api";

let currentRole: string = "pond_manager";

export function setRole(role: string) {
  currentRole = role;
  try {
    localStorage.setItem("feeding_role", role);
  } catch {}
}

export function getRole(): string {
  try {
    const stored = localStorage.getItem("feeding_role");
    if (stored) currentRole = stored;
  } catch {}
  return currentRole;
}

export function initRole() {
  try {
    const stored = localStorage.getItem("feeding_role");
    if (stored) currentRole = stored;
  } catch {}
}

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const role = getRole();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Role": role,
  };
  const res = await fetch(`${API_BASE}${path}`, {
    headers,
    ...options,
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw {
      status: res.status,
      message: errorData.detail || errorData.error || `HTTP ${res.status}`,
      error_code: errorData.error_code || "NETWORK_ERROR",
    };
  }
  return res.json();
}

export async function getCurrentUser(): Promise<UserInfo> {
  return fetchApi<UserInfo>("/me");
}

export async function getRoles(): Promise<Array<{ role: string; label: string; username: string }>> {
  return fetchApi("/roles");
}

export async function getRecords(status?: string, category?: string): Promise<FeedingRecordList> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (category) params.set("category", category);
  const query = params.toString() ? `?${params.toString()}` : "";
  return fetchApi<FeedingRecordList>(`/records${query}`);
}

export async function getRecord(id: number): Promise<FeedingRecord> {
  return fetchApi<FeedingRecord>(`/records/${id}`);
}

export async function createRecord(data: FeedingRecordInput): Promise<FeedingRecord> {
  return fetchApi<FeedingRecord>("/records", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateRecord(id: number, data: Partial<FeedingRecordInput>): Promise<FeedingRecord> {
  return fetchApi<FeedingRecord>(`/records/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function submitRecord(id: number, note: string = ""): Promise<TransitionResult> {
  return fetchApi<TransitionResult>(`/records/${id}/submit`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export async function returnRecord(id: number, note: string): Promise<TransitionResult> {
  return fetchApi<TransitionResult>(`/records/${id}/return`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export async function archiveConfirm(id: number, note: string = ""): Promise<TransitionResult> {
  return fetchApi<TransitionResult>(`/records/${id}/archive-confirm`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export async function addAttachment(recordId: number, fileName: string, fileType: string, fileContent: string = "") {
  return fetchApi(`/records/${recordId}/attachments`, {
    method: "POST",
    body: JSON.stringify({ file_name: fileName, file_type: fileType, file_content: fileContent }),
  });
}

export async function addAuditNote(recordId: number, content: string) {
  return fetchApi(`/records/${recordId}/audit-notes`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export async function seedDatabase() {
  return fetchApi("/seed", { method: "GET" });
}

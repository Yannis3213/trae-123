import type { InspectionForm, InspectionDetail, Notification, BatchResult, User } from "./types";

const BASE_URL = "http://localhost:8004";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/";
    }
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `Request failed: ${res.status}`);
  }
  return res.json();
}

export async function login(username: string, password: string): Promise<{ token: string; user: User }> {
  return request<{ token: string; user: User }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchForms(params?: Record<string, string>): Promise<InspectionForm[]> {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  return request<InspectionForm[]>(`/api/forms${qs}`);
}

export async function fetchFormDetail(id: number): Promise<InspectionDetail> {
  return request<InspectionDetail>(`/api/forms/${id}`);
}

export async function updateFormStatus(id: number, data: { action: string; reason?: string; items?: Array<{ itemId: number; supplementValue: string }> }): Promise<InspectionForm> {
  return request<InspectionForm>(`/api/forms/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function batchAction(data: { formIds: number[]; action: string; reason?: string }): Promise<BatchResult[]> {
  return request<BatchResult[]>("/api/forms/batch", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function fetchNotifications(): Promise<Notification[]> {
  return request<Notification[]>("/api/notifications");
}

export async function markNotificationRead(id: number): Promise<Notification> {
  return request<Notification>(`/api/notifications/${id}/read`, { method: "PATCH" });
}

export async function fetchStatistics(): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>("/api/statistics");
}

export async function exportCsv(params?: Record<string, string>): Promise<Blob> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  const res = await fetch(`${BASE_URL}/api/export${qs}`, { headers });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
}

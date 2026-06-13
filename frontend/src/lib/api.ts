import type { ApiResponse } from "./types";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8101/api";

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
    localStorage.removeItem("user");
  }
}

export function setUser(user: any) {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("user", JSON.stringify(user));
  }
}

export function getUser(): any | null {
  if (typeof localStorage !== "undefined") {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  }
  return null;
}

export async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  return await res.json();
}

export async function post<T>(path: string, body: any): Promise<ApiResponse<T>> {
  return request<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function get<T>(path: string): Promise<ApiResponse<T>> {
  return request<T>(path, { method: "GET" });
}

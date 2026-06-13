import { API_BASE_URL, type LoginRequest, type LoginResponse } from "~/types";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("auth_token");
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("auth_token", token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("auth_token");
  localStorage.removeItem("current_user");
}

export function setCurrentUser(user: any): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("current_user", JSON.stringify(user));
}

export function getCurrentUser(): any | null {
  if (typeof window === "undefined") return null;
  const data = localStorage.getItem("current_user");
  return data ? JSON.parse(data) : null;
}

export async function apiRequest<T>(
  endpoint: string,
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

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearToken();
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new Error("未授权，请重新登录");
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || data.message || "请求失败");
  }

  return data as T;
}

export async function login(req: LoginRequest): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(req),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "登录失败");
  }

  return data as LoginResponse;
}

export async function logout(): Promise<void> {
  clearToken();
}

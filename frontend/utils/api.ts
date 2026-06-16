import { API_BASE_URL, ApiResponse } from "./types.ts";

export const getToken = (): string | null => {
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("token");
  }
  return null;
};

export const setToken = (token: string) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("token", token);
  }
};

export const removeToken = () => {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("token");
  }
};

export const getCurrentUser = () => {
  if (typeof localStorage !== "undefined") {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      try {
        return JSON.parse(userStr);
      } catch {
        return null;
      }
    }
  }
  return null;
};

export const setCurrentUser = (user: unknown) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("user", JSON.stringify(user));
  }
};

export const removeCurrentUser = () => {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("user");
  }
};

export const apiRequest = async <T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> => {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data as ApiResponse<T>;
};

export const apiUpload = async <T>(
  endpoint: string,
  formData: FormData
): Promise<ApiResponse<T>> => {
  const token = getToken();
  const headers: Record<string, string> = {};

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers,
    body: formData,
  });

  const data = await response.json();
  return data as ApiResponse<T>;
};

export const formatDate = (dateStr?: string): string => {
  if (!dateStr) return "-";
  try {
    const date = new Date(dateStr);
    return date.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return dateStr;
  }
};

export const formatCurrency = (amount?: number): string => {
  if (amount === undefined || amount === null) return "-";
  return amount.toLocaleString("zh-CN", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  });
};

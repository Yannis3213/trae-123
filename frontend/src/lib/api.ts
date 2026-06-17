export const API_BASE = "";

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  if (token) {
    headers["Authorization"] = token;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const msg = typeof data === "object" && data?.message ? data.message : `请求失败 (${res.status})`;
    throw new Error(msg);
  }

  if (typeof data === "object" && data?.success === true && "data" in data) {
    return data.data as T;
  }

  return data as T;
}

export async function GET<T = any>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: "GET" });
}

export async function POST<T = any>(path: string, body: any): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export async function PUT<T = any>(path: string, body: any): Promise<T> {
  return apiFetch<T>(path, { method: "PUT", body: JSON.stringify(body) });
}

export async function DELETE<T = any>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: "DELETE" });
}

export function getCurrentUser(): { id: number; name: string; role: string; role_label: string } | null {
  const raw = typeof window !== "undefined" ? localStorage.getItem("user") : null;
  return raw ? JSON.parse(raw) : null;
}

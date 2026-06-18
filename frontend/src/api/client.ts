export const API_BASE =
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_API_BASE) ||
  "http://localhost:8002"

const TOKEN_KEY = "water_repair_token"
const USER_KEY = "water_repair_user"

export function getToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(TOKEN_KEY)
  window.localStorage.removeItem(USER_KEY)
}

export function getStoredUser(): any | null {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function setStoredUser(user: any): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export interface FetchOptions extends RequestInit {
  expectVersion?: number
  skipAuth?: boolean
}

export async function apiFetch<T = any>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { expectVersion, skipAuth, headers, ...rest } = options
  const finalHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string>),
  }
  if (!skipAuth) {
    const token = getToken()
    if (token) {
      finalHeaders["Authorization"] = `Bearer ${token}`
    }
  }
  if (typeof expectVersion === "number") {
    finalHeaders["X-Expected-Version"] = String(expectVersion)
  }

  const url = path.startsWith("http") ? path : `${API_BASE}${path}`
  const resp = await fetch(url, {
    ...rest,
    headers: finalHeaders,
  })

  if (resp.status === 401) {
    clearToken()
    if (typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
      location.href = "/login"
    }
    throw new Error("未登录或登录已过期")
  }

  let data: any
  try {
    data = await resp.json()
  } catch {
    data = null
  }

  if (!resp.ok) {
    const msg = (data && data.detail) || `请求失败 (${resp.status})`
    const err = new Error(msg) as any
    err.status = resp.status
    err.data = data
    if (resp.status === 409) err.isConflict = true
    throw err
  }
  return data as T
}

export async function apiLogin(username: string, password: string) {
  const form = new URLSearchParams()
  form.append("username", username)
  form.append("password", password)
  const url = `${API_BASE}/api/auth/login`
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  })
  const data = await resp.json()
  if (!resp.ok) {
    throw new Error((data && data.detail) || "登录失败")
  }
  return data
}

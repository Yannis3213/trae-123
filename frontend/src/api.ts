import { createContext, useContext, createSignal, onMount } from "solid-js";
import { createStore } from "solid-js/store";

export const API_BASE = "http://localhost:8010";
export const TOKEN_HEADER = "X-Auth-Token";

const eventBus = new EventTarget();

export function emitRefresh(event: "records" | "batches" | "both") {
  if (event === "records" || event === "both") {
    eventBus.dispatchEvent(new CustomEvent("refresh:records"));
  }
  if (event === "batches" || event === "both") {
    eventBus.dispatchEvent(new CustomEvent("refresh:batches"));
  }
}

export function onRefresh(event: "records" | "batches", handler: () => void) {
  const listener = () => handler();
  eventBus.addEventListener(`refresh:${event}`, listener);
  return () => eventBus.removeEventListener(`refresh:${event}`, listener);
}

export interface UserInfo {
  id?: number;
  username: string;
  real_name: string;
  role: "receiver" | "engineer" | "director";
  role_label: string;
}

export interface AuthContextType {
  user: UserInfo | null;
  token: string | null;
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>();

export function AuthProvider(props: { children: any }) {
  const [user, setUser] = createSignal<UserInfo | null>(null);
  const [token, setToken] = createSignal<string | null>(null);

  onMount(() => {
    const savedToken = localStorage.getItem(TOKEN_HEADER);
    if (savedToken) {
      setToken(savedToken);
      refreshMe();
    }
  });

  async function refreshMe() {
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { [TOKEN_HEADER]: token() || "" },
      });
      const data = await res.json();
      if (data.success) {
        setUser(data.user);
      } else {
        logout();
      }
    } catch {
      logout();
    }
  }

  async function login(username: string, password: string) {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (data.success) {
        setToken(data.token);
        setUser(data.user);
        localStorage.setItem(TOKEN_HEADER, data.token);
        return { success: true };
      }
      return { success: false, error: data.error };
    } catch (e: any) {
      return { success: false, error: e.message || "网络错误" };
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
    localStorage.removeItem(TOKEN_HEADER);
    fetch(`${API_BASE}/api/auth/logout`, { method: "POST" }).catch(() => {});
  }

  return (
    <AuthContext.Provider value={{ user, token, login, logout, refreshMe }}>
      {props.children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext)!;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; exception_type?: string }> {
  const token = localStorage.getItem(TOKEN_HEADER) || "";
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        [TOKEN_HEADER]: token,
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let data: any;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { success: false, error: text };
    }
    if (!res.ok) {
      return { success: false, error: data.error || `HTTP ${res.status}`, exception_type: data.exception_type };
    }
    return data;
  } catch (e: any) {
    return { success: false, error: e.message || "网络错误" };
  }
}

export async function apiFormRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; exception_type?: string }> {
  const token = localStorage.getItem(TOKEN_HEADER) || "";
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        [TOKEN_HEADER]: token,
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let data: any;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { success: false, error: text };
    }
    if (!res.ok) {
      return { success: false, error: data.error || `HTTP ${res.status}`, exception_type: data.exception_type };
    }
    return data;
  } catch (e: any) {
    return { success: false, error: e.message || "网络错误" };
  }
}

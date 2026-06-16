import { createSignal, createContext, useContext, onMount, Show } from "solid-js";
import { api, setToken as saveToken, clearToken as removeToken } from "./api";
import type { User } from "../types";

interface AuthContextType {
  user: () => User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  loading: () => boolean;
}

const AuthContext = createContext<AuthContextType>();

function getTokenFromStorage(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

function setTokenToStorage(token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("token", token);
}

function clearTokenFromStorage() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
}

function navigateTo(path: string) {
  if (typeof window !== "undefined") {
    window.location.href = path;
  }
}

export function AuthProvider(props: { children: any }) {
  const [user, setUser] = createSignal<User | null>(null);
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    const token = getTokenFromStorage();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await api.getMe();
      setUser(data as User);
    } catch (e) {
      clearTokenFromStorage();
    } finally {
      setLoading(false);
    }
  });

  const login = async (username: string, password: string) => {
    const data = await api.login(username, password);
    setTokenToStorage(data.access_token);
    setUser(data.user as User);
    navigateTo("/");
  };

  const logout = () => {
    clearTokenFromStorage();
    setUser(null);
    navigateTo("/login");
  };

  const value: AuthContextType = { user, login, logout, loading };

  return (
    <AuthContext.Provider value={value}>
      <Show when={!loading()} fallback={<div class="p-8 text-center">加载中...</div>}>
        {props.children}
      </Show>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

import { createSignal, createContext, useContext, onMount } from "solid-js";
import { api, setToken, clearToken } from "./api";
import type { User } from "../types";

interface AuthContextType {
  user: () => User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  loading: () => boolean;
}

const AuthContext = createContext<AuthContextType>();

export function AuthProvider(props: { children: any }) {
  const [user, setUser] = createSignal<User | null>(null);
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    try {
      const data = await api.getMe();
      setUser(data as User);
    } catch (e) {
      clearToken();
    } finally {
      setLoading(false);
    }
  });

  const login = async (username: string, password: string) => {
    const data = await api.login(username, password);
    setToken(data.access_token);
    setUser(data.user as User);
  };

  const logout = () => {
    clearToken();
    setUser(null);
  };

  const value: AuthContextType = { user, login, logout, loading };

  return (
    <AuthContext.Provider value={value}>
      {props.children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

import { createSignal, createEffect } from "solid-js";
import type { User, AuthState } from "./types";
import { api } from "./api";

const [authState, setAuthState] = createSignal<AuthState>({
  user: null,
  isAuthenticated: false,
  token: null,
});

export function useAuth() {
  createEffect(() => {
    const token = localStorage.getItem("auth_token");
    const userStr = localStorage.getItem("auth_user");
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        setAuthState({ user, isAuthenticated: true, token });
      } catch {
        clearAuth();
      }
    }
  });

  const login = async (username: string, password: string) => {
    const result = await api.auth.login(username, password);
    localStorage.setItem("auth_token", result.token);
    localStorage.setItem("auth_user", JSON.stringify(result.user));
    setAuthState({
      user: result.user,
      isAuthenticated: true,
      token: result.token,
    });
    return result;
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } catch {
    }
    clearAuth();
  };

  const clearAuth = () => {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_user");
    setAuthState({ user: null, isAuthenticated: false, token: null });
  };

  const requireAuth = () => {
    if (!authState().isAuthenticated) {
      if (typeof window !== "undefined") {
        window.location.href = "/";
      }
      return false;
    }
    return true;
  };

  return {
    authState,
    login,
    logout,
    requireAuth,
  };
}

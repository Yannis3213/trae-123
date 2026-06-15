import { create } from "zustand";
import type { UserInfo, UserRole } from "./types";
import { authApi, setToken, clearToken } from "./api";

interface AuthState {
  user: UserInfo | null;
  isLoading: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  fetchCurrentUser: () => Promise<void>;
  getRole: () => UserRole | null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: false,
  error: null,

  login: async (username: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authApi.login({ username, password });
      setToken(response.token);
      set({ user: response.user as UserInfo, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "登录失败",
        isLoading: false,
      });
      throw error;
    }
  },

  logout: () => {
    clearToken();
    set({ user: null });
  },

  fetchCurrentUser: async () => {
    set({ isLoading: true });
    try {
      const user = await authApi.getCurrentUser();
      set({ user: user as UserInfo, isLoading: false });
    } catch (error) {
      clearToken();
      set({ user: null, isLoading: false });
    }
  },

  getRole: () => {
    return get().user?.role || null;
  },
}));

interface UiState {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: true,
  toggleSidebar: () =>
    set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));

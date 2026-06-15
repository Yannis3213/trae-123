import { create } from 'zustand';
import type { User } from './api';
import { api, setToken as saveToken, clearToken as removeToken } from './api';

interface AuthState {
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<void>;
  switchUser: (username: string) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('token'),

  login: async (username: string, password: string) => {
    const res = await api.login(username, password);
    const { user, token } = res.data;
    saveToken(token);
    set({ user, token });
  },

  switchUser: async (username: string) => {
    const res = await api.switchRole(username);
    const { user, token } = res.data;
    saveToken(token);
    set({ user, token });
  },

  logout: () => {
    removeToken();
    set({ user: null, token: null });
  },

  loadUser: async () => {
    if (!get().token) return;
    try {
      const res = await api.me();
      set({ user: res.data });
    } catch {
      removeToken();
      set({ user: null, token: null });
    }
  },
}));

import { create } from 'zustand';
import type { User } from '../lib/api';
import { api, setToken as saveToken, clearToken as removeToken } from '../lib/api';

interface LoginResult {
  user: User;
  token: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoggedIn: boolean;
  login: (username: string, password: string) => Promise<void>;
  switchUser: (username: string) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('token'),
  isLoggedIn: !!localStorage.getItem('token'),

  login: async (username: string, password: string) => {
    const res = await api.login(username, password);
    const { user, token } = res as LoginResult;
    saveToken(token);
    set({ user, token, isLoggedIn: true });
  },

  switchUser: async (username: string) => {
    const res = await api.switchRole(username);
    const { user, token } = res as LoginResult;
    saveToken(token);
    set({ user, token, isLoggedIn: true });
  },

  logout: () => {
    removeToken();
    set({ user: null, token: null, isLoggedIn: false });
  },

  loadUser: async () => {
    if (!get().token) return;
    try {
      const user = await api.me();
      set({ user, isLoggedIn: true });
    } catch {
      removeToken();
      set({ user: null, token: null, isLoggedIn: false });
    }
  },
}));

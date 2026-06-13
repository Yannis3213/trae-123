import { writable } from 'svelte/store';
import api from '../utils/api';

function createAuthStore() {
  const storedUser = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
  const storedToken = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;

  const { subscribe, set, update } = writable({
    user: storedUser ? JSON.parse(storedUser) : null,
    token: storedToken || null,
    isAuthenticated: !!storedToken,
    loading: false,
    error: null
  });

  return {
    subscribe,

    login: async (username, password) => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.post('/auth/login', { username, password });
        const { token, user } = response;
        
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        
        set({
          user,
          token,
          isAuthenticated: true,
          loading: false,
          error: null
        });
        
        return { success: true, user };
      } catch (error) {
        const errorMessage = error.message || '登录失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        return { success: false, error: errorMessage };
      }
    },

    logout: () => {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      set({
        user: null,
        token: null,
        isAuthenticated: false,
        loading: false,
        error: null
      });
    },

    getCurrentUser: () => {
      const userStr = localStorage.getItem('user');
      return userStr ? JSON.parse(userStr) : null;
    },

    getToken: () => {
      return localStorage.getItem('token');
    },

    checkAuth: () => {
      const token = localStorage.getItem('token');
      const user = localStorage.getItem('user');
      return !!(token && user);
    },

    clearError: () => {
      update(state => ({ ...state, error: null }));
    }
  };
}

export const auth = createAuthStore();

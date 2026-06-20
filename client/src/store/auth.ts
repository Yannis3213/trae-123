import { useState, useCallback, useEffect } from 'react';
import type { User } from '../types';
import { authApi } from '../api';

const STORAGE_KEY = 'follow_up_auth';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        setUser(data.user);
        setToken(data.token);
      } catch (e) {
        console.error('Failed to parse auth data', e);
      }
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const response = await authApi.login(username, password);
    setUser(response.user);
    setToken(response.token);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ user: response.user, token: response.token })
    );
    return response;
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return { user, token, loading, login, logout };
}

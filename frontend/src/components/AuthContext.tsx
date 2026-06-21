import { useEffect, useState, type ReactNode } from 'react';
import { api, type User, setToken, setStoredUser, getStoredUser, clearAuth } from '../lib/api';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setUser(getStoredUser());
  }, []);

  const login = async (username: string, password: string) => {
    setLoading(true);
    try {
      const resp = await api.login(username, password);
      setToken(resp.token);
      setUser(resp.user);
      setStoredUser(resp.user);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearAuth();
    setUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  };

  const refresh = async () => {
    try {
      const me = await api.me();
      setUser(me);
      setStoredUser(me);
    } catch {
      clearAuth();
      setUser(null);
    }
  };

  return { user, loading, login, logout, refresh };
}

export function useRequireAuth() {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading && !user && typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, [user, loading]);
  return { user, loading };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export default AuthProvider;

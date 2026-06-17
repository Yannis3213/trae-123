import { createContext, useContext, useEffect, useState } from 'react';
import type { UserInfo } from '~/lib/api';
import { api, clearAuth, getStoredUser, setAuth } from '~/lib/api';

interface AuthContextValue {
  user: UserInfo | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  refresh: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = getStoredUser();
    if (stored) {
      setUser(stored);
      api.me().then(res => {
        if (res.code === 0 && res.data) {
          setUser(res.data);
          setAuth(localStorage.getItem('auth_token') || '', res.data);
        } else {
          clearAuth();
          setUser(null);
        }
        setLoading(false);
      }).catch(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (username: string, password: string) => {
    const res = await api.login(username, password);
    if (res.code === 0 && res.data) {
      setAuth(res.data.token, res.data.user);
      setUser(res.data.user);
      return { success: true, message: '登录成功' };
    }
    return { success: false, message: res.message || '登录失败' };
  };

  const logout = async () => {
    try { await api.logout(); } catch {}
    clearAuth();
    setUser(null);
  };

  const refresh = () => {
    const stored = getStoredUser();
    setUser(stored);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

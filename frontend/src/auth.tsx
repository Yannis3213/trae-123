import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Role, User } from './types';

interface AuthState {
  currentUser: User | null;
  impersonatedRole: Role | null;
  impersonatedRoleLabel: string;
  login: (username: string, password: string) => Promise<string | null>;
  switchRole: (role: Role) => void;
  logout: () => void;
}

const AuthCtx = createContext<AuthState | null>(null);

const ROLE_LABELS: Record<Role, string> = {
  customer_service: '客服坐席',
  safety_supervisor: '安检主管',
  operations_manager: '运营负责人',
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('current_user');
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [impersonatedRole, setImpersonatedRole] = useState<Role | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem('impersonated_role') as Role | null;
    } catch { return null; }
  });

  useEffect(() => {
    if (currentUser) localStorage.setItem('current_user', JSON.stringify(currentUser));
    else localStorage.removeItem('current_user');
  }, [currentUser]);

  useEffect(() => {
    if (impersonatedRole) localStorage.setItem('impersonated_role', impersonatedRole);
    else localStorage.removeItem('impersonated_role');
  }, [impersonatedRole]);

  const activeRole: Role = impersonatedRole || currentUser?.role || 'customer_service';

  const login = async (username: string, password: string) => {
    const res = await api.login(username, password);
    if (!res.success) return res.error || '登录失败';
    const u = res.data as any;
    setCurrentUser({ ...u, roleLabel: ROLE_LABELS[u.role] });
    setImpersonatedRole(null);
    return null;
  };

  const switchRole = (role: Role) => setImpersonatedRole(role);
  const logout = () => { setCurrentUser(null); setImpersonatedRole(null); };

  return (
    <AuthCtx.Provider value={{
      currentUser: currentUser ? { ...currentUser, role: activeRole, roleLabel: ROLE_LABELS[activeRole] } : null,
      impersonatedRole,
      impersonatedRoleLabel: impersonatedRole ? ROLE_LABELS[impersonatedRole] : '',
      login, switchRole, logout,
    }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export { ROLE_LABELS };

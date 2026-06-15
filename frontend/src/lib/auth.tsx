import { createSignal, createContext, useContext } from 'solid-js';
import type { User, RoleType } from '../types';
import { api } from './api';

interface AuthContextType {
  user: () => User | null;
  login: (username: string) => Promise<User>;
  logout: () => void;
  switchRole: (role: RoleType) => Promise<User>;
  isLoggedIn: () => boolean;
}

const AuthContext = createContext<AuthContextType>();

export function AuthProvider(props: { children: any }) {
  const [user, setUser] = createSignal<User | null>(null);
  
  const storedUsername = typeof window !== 'undefined' ? localStorage.getItem('username') : null;
  const storedRole = typeof window !== 'undefined' ? localStorage.getItem('role') : null;
  
  if (storedUsername && !user()) {
    setUser({
      id: 0,
      username: storedUsername,
      name: storedUsername,
      role: storedRole || 'credit_clerk',
      roleText: ''
    });
  }
  
  async function login(username: string): Promise<User> {
    const result = await api.post<{ user: User }>('/auth/login', { username });
    setUser(result.user);
    if (typeof window !== 'undefined') {
      localStorage.setItem('username', result.user.username);
      localStorage.setItem('role', result.user.role);
    }
    return result.user;
  }
  
  function logout() {
    setUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('username');
      localStorage.removeItem('role');
    }
  }
  
  async function switchRole(role: RoleType): Promise<User> {
    const result = await api.post<{ user: User }>('/auth/switch-role', { role });
    setUser(result.user);
    if (typeof window !== 'undefined') {
      localStorage.setItem('role', role);
    }
    return result.user;
  }
  
  function isLoggedIn(): boolean {
    return !!user();
  }
  
  return (
    <AuthContext.Provider value={{ user, login, logout, switchRole, isLoggedIn }}>
      {props.children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext)!;
}

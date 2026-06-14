import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { message } from 'antd';
import { authApi } from './api';
import { ROLE_NAMES } from './constants';

interface User {
  id: number;
  username: string;
  real_name: string;
  role: string;
  role_name: string;
  department?: string;
  phone?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  switchRole: (username: string, password: string) => Promise<boolean>;
  isAuthenticated: boolean;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        setIsAuthenticated(true);
      } catch (e) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
  }, []);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const response = await authApi.login(username, password);
      const { token: newToken, user: newUser } = response.data;

      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(newUser));

      setToken(newToken);
      setUser(newUser);
      setIsAuthenticated(true);

      message.success(`欢迎，${newUser.real_name}（${ROLE_NAMES[newUser.role]}）`);
      return true;
    } catch (error: any) {
      message.error(error.response?.data?.error || '登录失败');
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
    message.info('已退出登录');
  };

  const switchRole = async (username: string, password: string): Promise<boolean> => {
    logout();
    return login(username, password);
  };

  const hasPermission = (permission: string): boolean => {
    if (!user) return false;
    const rolePermissions: Record<string, string[]> = {
      exception_registrar: ['create', 'view', 'supplement', 'view_own_queue'],
      audit_supervisor: ['view', 'dispatch', 'process', 'return', 'view_all_queue'],
      review_manager: ['view', 'review', 'close', 'view_all_queue'],
      customer_service: ['view', 'view_customer_queue'],
      dispatch_supervisor: ['view', 'view_dispatch_queue'],
      operations_manager: ['view', 'view_all_queue', 'statistics']
    };
    const permissions = rolePermissions[user.role] || [];
    return permissions.includes(permission);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, switchRole, isAuthenticated, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

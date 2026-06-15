'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import Cookies from 'js-cookie';
import { User, LoginRequest } from './types';
import { authApi } from './api';
import { message } from 'antd';

interface AuthContextType {
  user: User | null;
  login: (data: LoginRequest) => Promise<boolean>;
  logout: () => void;
  loading: boolean;
  switchRole: (role: string) => void;
  roleVersion: number;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleVersion, setRoleVersion] = useState(0);

  useEffect(() => {
    const storedUser = Cookies.get('user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        console.error('Failed to parse stored user', e);
        Cookies.remove('user');
        Cookies.remove('access_token');
        Cookies.remove('user_role');
      }
    }
    setLoading(false);
  }, []);

  const login = async (data: LoginRequest): Promise<boolean> => {
    try {
      const response = await authApi.login(data);
      const { access_token, user: userData } = response.data;

      Cookies.set('access_token', access_token, { expires: 7 });
      Cookies.set('user', JSON.stringify(userData), { expires: 7 });
      Cookies.set('user_role', userData.role, { expires: 7 });

      setUser(userData);
      message.success(`登录成功，欢迎${userData.role_name}`);
      return true;
    } catch (error: any) {
      const detail = error.response?.data?.detail || '登录失败，请检查用户名和密码';
      message.error(detail);
      return false;
    }
  };

  const logout = () => {
    Cookies.remove('access_token');
    Cookies.remove('user');
    Cookies.remove('user_role');
    setUser(null);
    message.info('已退出登录');
  };

  const switchRole = (role: string) => {
    Cookies.set('user_role', role, { expires: 7 });
    if (user) {
      setUser({ ...user, role: role as any });
      setRoleVersion((v) => v + 1);
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, switchRole, roleVersion }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

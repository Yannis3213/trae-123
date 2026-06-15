'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, ApiResponse } from '@/types';
import { api } from '@/lib/api';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  switchRole: (userId: number) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const userId = localStorage.getItem('user_id');
    if (userId) {
      loadUser();
    } else {
      setLoading(false);
    }
  }, []);

  const loadUser = async () => {
    try {
      const res = (await api.auth.current()) as ApiResponse<User>;
      if (res.success && res.data) {
        setUser(res.data);
      } else {
        localStorage.removeItem('user_id');
        localStorage.removeItem('user');
      }
    } catch {
      localStorage.removeItem('user_id');
      localStorage.removeItem('user');
    }
    setLoading(false);
  };

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const res = (await api.auth.login(username, password)) as ApiResponse<{ user: User; token: string }>;
      if (res.success && res.data) {
        setUser(res.data.user);
        localStorage.setItem('user_id', String(res.data.user.id));
        localStorage.setItem('user', JSON.stringify(res.data.user));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user_id');
    localStorage.removeItem('user');
    api.auth.logout();
  };

  const switchRole = (userId: number) => {
    localStorage.setItem('user_id', String(userId));
    loadUser();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, switchRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

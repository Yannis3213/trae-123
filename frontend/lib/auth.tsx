"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { User, RoleType } from "./types";
import { api } from "./api";

interface AuthCtx {
  user: User | null;
  users: User[];
  loading: boolean;
  login: (username: string) => Promise<void>;
  logout: () => void;
  switchRole: (role: RoleType) => void;
  effectiveRole: RoleType;
}

const AuthContext = createContext<AuthCtx | undefined>(undefined);

const USER_KEY = "harvest_user";
const USERS_KEY = "harvest_users";
const ROLE_KEY = "harvest_effective_role";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [effectiveRole, setEffectiveRole] = useState<RoleType>("田间管理员");

  useEffect(() => {
    const u = localStorage.getItem(USER_KEY);
    const us = localStorage.getItem(USERS_KEY);
    const r = localStorage.getItem(ROLE_KEY) as RoleType | null;
    if (u) setUser(JSON.parse(u));
    if (us) setUsers(JSON.parse(us));
    if (r) setEffectiveRole(r);

    api
      .listUsers()
      .then((list) => {
        setUsers(list);
        localStorage.setItem(USERS_KEY, JSON.stringify(list));
        if (!u && list.length) {
          setUser(list[0]);
          setEffectiveRole(list[0].role as RoleType);
          localStorage.setItem(USER_KEY, JSON.stringify(list[0]));
          localStorage.setItem(ROLE_KEY, list[0].role);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (user) {
      const r = user.role as RoleType;
      if (r !== effectiveRole) {
        setEffectiveRole(r);
        localStorage.setItem(ROLE_KEY, r);
      }
    }
  }, [user?.id]);

  const login = async (username: string) => {
    const { user: u } = await api.login(username);
    setUser(u);
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    setEffectiveRole(u.role as RoleType);
    localStorage.setItem(ROLE_KEY, u.role);
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(USER_KEY);
  };

  const switchRole = (role: RoleType) => {
    setEffectiveRole(role);
    localStorage.setItem(ROLE_KEY, role);
  };

  return (
    <AuthContext.Provider
      value={{ user, users, loading, login, logout, switchRole, effectiveRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider 未初始化");
  return ctx;
}

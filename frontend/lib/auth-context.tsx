"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { User } from "@/types";
import { login as apiLogin, getCurrentUser } from "@/lib/api";

interface AuthContextType {
  user: User | null;
  login: (username: string) => Promise<void>;
  logout: () => void;
  switchUser: (username: string) => Promise<void>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initUser = async () => {
      const username = localStorage.getItem("username");
      if (username) {
        try {
          const userData = await getCurrentUser();
          setUser(userData as User);
        } catch {
          localStorage.removeItem("username");
        }
      }
      setLoading(false);
    };
    initUser();
  }, []);

  const login = async (username: string) => {
    const data = await apiLogin(username);
    localStorage.setItem("username", data.user.username);
    setUser(data.user);
  };

  const logout = () => {
    localStorage.removeItem("username");
    setUser(null);
  };

  const switchUser = async (username: string) => {
    const data = await apiLogin(username);
    localStorage.setItem("username", data.user.username);
    setUser(data.user);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, switchUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

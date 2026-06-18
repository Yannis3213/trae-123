import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { api, User } from "../lib/api";

interface AuthContextType {
  user: User | null;
  users: User[];
  switchUser: (userId: string) => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  users: [],
  switchUser: () => {},
  loading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getUsers().then((list) => {
      setUsers(list);
      const saved = localStorage.getItem("clue_current_user_id");
      const found = saved ? list.find((u) => u.id === saved) : null;
      setUser(found || list[0] || null);
      setLoading(false);
    });
  }, []);

  const switchUser = (userId: string) => {
    const found = users.find((u) => u.id === userId);
    if (found) {
      setUser(found);
      localStorage.setItem("clue_current_user_id", userId);
    }
  };

  return (
    <AuthContext.Provider value={{ user, users, switchUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

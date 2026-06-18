import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from './api';
import { decorationApi } from './api';

interface AppContextType {
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  switchRole: (role: User['role']) => void;
  allUsers: User[];
  refreshUsers: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const ROLE_USERNAME_MAP: Record<User['role'], string> = {
  customer_service: 'cs001',
  engineering_supervisor: 'eng001',
  park_manager: 'pm001',
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUserState] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);

  const setCurrentUser = (user: User | null) => {
    setCurrentUserState(user);
    if (user) {
      localStorage.setItem('decoration_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('decoration_current_user');
    }
  };

  const refreshUsers = async () => {
    try {
      const res = await decorationApi.getDemoUsers();
      if (res.code === 200 && res.data) {
        setAllUsers(res.data);
        if (!currentUser) {
          const stored = localStorage.getItem('decoration_current_user');
          if (stored) {
            try {
              const parsed = JSON.parse(stored);
              const matched = res.data.find(u => u.id === parsed.id);
              if (matched) {
                setCurrentUserState(matched);
              }
            } catch { /* ignore */ }
          }
          if (!currentUser) {
            const cs = res.data.find(u => u.role === 'customer_service');
            if (cs) {
              setCurrentUserState(cs);
              localStorage.setItem('decoration_current_user', JSON.stringify(cs));
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    }
  };

  const switchRole = (role: User['role']) => {
    const username = ROLE_USERNAME_MAP[role];
    const user = allUsers.find(u => u.username === username);
    if (user) {
      setCurrentUser(user);
    }
  };

  useEffect(() => {
    refreshUsers();
  }, []);

  return (
    <AppContext.Provider value={{ currentUser, setCurrentUser, switchRole, allUsers, refreshUsers }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

export { ROLE_USERNAME_MAP };

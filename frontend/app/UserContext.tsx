'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '@/lib/types';
import { api } from '@/lib/api';

interface UserContextType {
  currentUser: User | null;
  allUsers: User[];
  setCurrentUser: (user: User) => void;
  loading: boolean;
}

const UserContext = createContext<UserContextType>({
  currentUser: null,
  allUsers: [],
  setCurrentUser: () => {},
  loading: true,
});

export function UserProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('currentUser');
    if (saved) {
      try {
        const user = JSON.parse(saved);
        setCurrentUser(user);
      } catch {
        // ignore
      }
    }

    api.listUsers().then(users => {
      setAllUsers(users);
      if (!currentUser && users.length > 0) {
        const defaultUser = users.find(u => u.role === 'registrar') || users[0];
        setCurrentUser(defaultUser);
        localStorage.setItem('currentUser', JSON.stringify(defaultUser));
      }
      setLoading(false);
    }).catch(err => {
      console.error('Failed to load users:', err);
      setLoading(false);
    });
  }, []);

  const handleSetCurrentUser = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem('currentUser', JSON.stringify(user));
  };

  return (
    <UserContext.Provider value={{ currentUser, allUsers, setCurrentUser: handleSetCurrentUser, loading }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}

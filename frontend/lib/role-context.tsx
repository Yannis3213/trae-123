'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { RoleEnum } from './types';

interface RoleContextType {
  currentRole: RoleEnum;
  setCurrentRole: (role: RoleEnum) => void;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [currentRole, setCurrentRoleState] = useState<RoleEnum>('budget_adjuster');

  useEffect(() => {
    const saved = localStorage.getItem('role') as RoleEnum;
    if (saved) setCurrentRoleState(saved);
  }, []);

  const setCurrentRole = (role: RoleEnum) => {
    setCurrentRoleState(role);
    localStorage.setItem('role', role);
  };

  return (
    <RoleContext.Provider value={{ currentRole, setCurrentRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error('useRole must be used within RoleProvider');
  return ctx;
}

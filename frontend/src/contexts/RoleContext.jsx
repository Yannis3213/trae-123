import React, { createContext, useContext, useState, useCallback } from 'react';

const RoleContext = createContext(null);

const ROLE_HANDLER_MAP = {
  hr_specialist: '王专员',
  compensation_supervisor: '李主管',
  hrbp_lead: '刘负责人',
};

const ROLE_LABEL_MAP = {
  hr_specialist: '人事专员',
  compensation_supervisor: '薪酬主管',
  hrbp_lead: 'HRBP负责人',
};

export function RoleProvider({ children }) {
  const [currentRole, setCurrentRole] = useState('hr_specialist');

  const currentHandler = ROLE_HANDLER_MAP[currentRole];
  const roleLabel = ROLE_LABEL_MAP[currentRole];

  const switchRole = useCallback((role) => {
    setCurrentRole(role);
  }, []);

  return (
    <RoleContext.Provider
      value={{
        currentRole,
        currentHandler,
        roleLabel,
        switchRole,
        ROLE_HANDLER_MAP,
        ROLE_LABEL_MAP,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return ctx;
}

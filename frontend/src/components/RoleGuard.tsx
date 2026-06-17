import React from 'react';
import { useUserStore } from '@/store/user';
import { UserRole } from '@/types';

interface RoleGuardProps {
  roles: UserRole[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

const RoleGuard: React.FC<RoleGuardProps> = ({ roles, children, fallback = null }) => {
  const activeRole = useUserStore((state) => state.activeRole);
  const userInfo = useUserStore((state) => state.userInfo);

  const hasRole = (): boolean => {
    if (!activeRole) return false;
    if (roles.includes(activeRole)) return true;
    if (userInfo?.role) {
      return roles.includes(userInfo.role);
    }
    return false;
  };

  return hasRole() ? <>{children}</> : <>{fallback}</>;
};

export default RoleGuard;

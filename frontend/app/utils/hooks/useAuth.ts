import { useAuthContext, type User, type UserRole } from "~/contexts/AuthContext";

export function useAuth() {
  const { user, token, isAuthenticated, currentRole, login, logout, switchRole } = useAuthContext();

  return {
    user,
    token,
    isAuthenticated,
    currentRole,
    login,
    logout,
    switchRole,
  };
}

export type { User, UserRole };

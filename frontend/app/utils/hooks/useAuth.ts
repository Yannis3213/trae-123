import { useAuth as useContextAuth, useUser, useRole } from "~/contexts/AuthContext";

export function useAuth() {
  const { user, loading, checkAuth, logout } = useContextAuth();
  const role = useRole();

  return {
    user,
    isAuthenticated: !!user,
    currentRole: role,
    loading,
    checkAuth,
    logout,
  };
}

export { useUser, useRole };

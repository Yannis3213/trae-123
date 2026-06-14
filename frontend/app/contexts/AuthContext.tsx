import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "@remix-run/react";
import { getCurrentUser, isAuthenticated, fetchCurrentUser, clearAuth } from "~/utils/auth";
import type { User } from "~/utils/types";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  checkAuth: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();

  const checkAuth = async () => {
    setLoading(true);
    try {
      if (!isAuthenticated()) {
        setUser(null);
        return;
      }

      const cachedUser = getCurrentUser();
      if (cachedUser) {
        setUser(cachedUser);
      }

      try {
        const userData = await fetchCurrentUser();
        if (userData && userData.id) {
          setUser(userData);
        } else {
          clearAuth();
          setUser(null);
        }
      } catch {
        if (cachedUser) {
          setUser(cachedUser);
        }
      }
    } catch {
      clearAuth();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearAuth();
    setUser(null);
    navigate("/login");
  };

  useEffect(() => {
    checkAuth();
  }, [location.pathname]);

  useEffect(() => {
    if (loading) return;

    const publicPaths = ["/login", "/register", "/forgot-password"];
    const isPublicPath = publicPaths.some((path) => location.pathname.startsWith(path));

    if (!user && !isPublicPath) {
      navigate("/login");
    } else if (user && location.pathname === "/login") {
      navigate("/");
    }
  }, [user, loading, location.pathname, navigate]);

  return (
    <AuthContext.Provider value={{ user, loading, checkAuth, logout }}>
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

export function useUser() {
  const { user } = useAuth();
  return user;
}

export function useRole() {
  const { user } = useAuth();
  return user?.role || null;
}

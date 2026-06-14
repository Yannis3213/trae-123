import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, RoleInfo, ROLE_NAMES } from '~/types';
import { api } from '~/utils/api';

interface AuthContextType {
  currentUser: User | null;
  roleName: string;
  isLoading: boolean;
  login: (username: string) => Promise<void>;
  logout: () => void;
  switchUser: (username: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [roleName, setRoleName] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const userId = localStorage.getItem('userId');
    if (userId) {
      loadCurrentUser();
    } else {
      setIsLoading(false);
    }
  }, []);

  const loadCurrentUser = async () => {
    try {
      const result = await api.getCurrentUser() as RoleInfo;
      setCurrentUser(result.user);
      setRoleName(result.role_name);
    } catch (error) {
      localStorage.removeItem('userId');
      localStorage.removeItem('userName');
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (username: string) => {
    const result = await api.login(username) as RoleInfo & { success: boolean };
    if (result.success) {
      localStorage.setItem('userId', result.user.id.toString());
      localStorage.setItem('userName', result.user.name);
      setCurrentUser(result.user);
      setRoleName(result.role_name);
    }
  };

  const logout = () => {
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
    setCurrentUser(null);
    setRoleName('');
  };

  const switchUser = async (username: string) => {
    await login(username);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        roleName,
        isLoading,
        login,
        logout,
        switchUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

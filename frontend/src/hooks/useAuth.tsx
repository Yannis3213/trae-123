import { useState, useEffect, createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { User } from '../types';
import { login as apiLogin, clearAuthCredentials, setAuthCredentials } from '../api';

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const savedUser = localStorage.getItem('baggage_user');
    const savedPassword = localStorage.getItem('baggage_password');
    if (savedUser && savedPassword) {
      try {
        const parsedUser = JSON.parse(savedUser) as User;
        setUser(parsedUser);
        setAuthCredentials(parsedUser.username, savedPassword);
      } catch (e) {
        localStorage.removeItem('baggage_user');
        localStorage.removeItem('baggage_password');
      }
    }
    setIsLoading(false);
  }, []);

  const login = async (username: string, password: string) => {
    const userData = await apiLogin(username, password);
    setUser(userData);
    localStorage.setItem('baggage_user', JSON.stringify(userData));
    localStorage.setItem('baggage_password', password);
  };

  const logout = () => {
    setUser(null);
    clearAuthCredentials();
    localStorage.removeItem('baggage_user');
    localStorage.removeItem('baggage_password');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

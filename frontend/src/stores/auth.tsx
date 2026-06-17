import { createContext, useContext, ParentProps, onMount } from 'solid-js';
import { createStore } from 'solid-js/store';
import type { User, Role } from '../types';
import { authApi } from '../api/modules/auth';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;
}

interface AuthContextValue {
  state: AuthState;
  getCurrentUser: () => User | null;
  login: (username: string, password: string) => Promise<void>;
  switchUser: (username: string) => Promise<void>;
  logout: () => void;
  hasRole: (role: Role | Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue>();

export function AuthProvider(props: ParentProps) {
  const [state, setState] = createStore<AuthState>({
    user: null,
    isAuthenticated: false,
    loading: true,
  });

  onMount(async () => {
    let loggedIn = false;
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const cachedUser = JSON.parse(userStr) as User;
        if (cachedUser.username) {
          try {
            const user = await authApi.login({ username: cachedUser.username, password: '123456' });
            saveUser(user);
            loggedIn = true;
          } catch {
          }
        }
      } catch {
        localStorage.removeItem('user');
      }
    }
    if (!loggedIn) {
      try {
        const user = await authApi.login({ username: 'clerk', password: '123456' });
        saveUser(user);
      } catch {
        setState({ loading: false });
      }
    }
  });

  function saveUser(user: User) {
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('username', user.username);
    localStorage.setItem('password', '123456');
    setState({
      user,
      isAuthenticated: true,
      loading: false,
    });
  }

  function getCurrentUser(): User | null {
    return state.user;
  }

  async function login(username: string, password: string) {
    setState('loading', true);
    try {
      const user = await authApi.login({ username, password });
      saveUser(user);
    } catch {
      setState('loading', false);
      throw new Error('用户名或密码错误');
    }
  }

  async function switchUser(username: string) {
    setState('loading', true);
    try {
      const user = await authApi.login({ username, password: '123456' });
      saveUser(user);
    } catch {
      setState('loading', false);
      throw new Error('切换用户失败');
    }
  }

  function logout() {
    localStorage.removeItem('user');
    setState({
      user: null,
      isAuthenticated: false,
      loading: false,
    });
  }

  function hasRole(role: Role | Role[]): boolean {
    if (!state.user) return false;
    if (Array.isArray(role)) {
      return role.includes(state.user.role);
    }
    return state.user.role === role;
  }

  const value: AuthContextValue = {
    state,
    getCurrentUser,
    login,
    switchUser,
    logout,
    hasRole,
  };

  return (
    <AuthContext.Provider value={value}>
      {props.children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

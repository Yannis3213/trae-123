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

const DEMO_USERS: Array<{ username: string; password: string; role: Role; id: string }> = [
  { username: 'clerk', password: '123456', role: '消防文员', id: 'user-clerk-001' },
  { username: 'fire_officer', password: '123456', role: '防火监督员', id: 'user-officer-001' },
  { username: 'station_chief', password: '123456', role: '站点负责人', id: 'user-chief-001' },
];

export function AuthProvider(props: ParentProps) {
  const [state, setState] = createStore<AuthState>({
    user: null,
    isAuthenticated: false,
    loading: true,
  });

  onMount(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        setState({
          user,
          isAuthenticated: true,
          loading: false,
        });
        return;
      } catch {
        localStorage.removeItem('user');
      }
    }
    const defaultUser: User = {
      id: DEMO_USERS[0].id,
      username: DEMO_USERS[0].username,
      role: DEMO_USERS[0].role,
      created_at: new Date().toISOString(),
    };
    localStorage.setItem('user', JSON.stringify(defaultUser));
    setState({
      user: defaultUser,
      isAuthenticated: true,
      loading: false,
    });
  });

  function saveUser(user: User) {
    localStorage.setItem('user', JSON.stringify(user));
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
      const demo = DEMO_USERS.find(u => u.username === username && u.password === password);
      if (demo) {
        const user: User = {
          id: demo.id,
          username: demo.username,
          role: demo.role,
          created_at: new Date().toISOString(),
        };
        saveUser(user);
      } else {
        setState('loading', false);
        throw new Error('用户名或密码错误');
      }
    }
  }

  async function switchUser(username: string) {
    const demo = DEMO_USERS.find(u => u.username === username);
    if (!demo) {
      throw new Error('无效的用户');
    }
    setState('loading', true);
    try {
      const user = await authApi.login({ username, password: '123456' });
      saveUser(user);
    } catch {
      const user: User = {
        id: demo.id,
        username: demo.username,
        role: demo.role,
        created_at: new Date().toISOString(),
      };
      saveUser(user);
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

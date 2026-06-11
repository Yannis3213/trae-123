import { createContext } from '@lit/context';
import type { UserInfo, Inspection } from '../types/inspection';

export interface AppState {
  user: UserInfo | null;
  token: string | null;
  currentRoute: string;
  inspections: Inspection[];
  refreshCounter: number;
}

export const appContext = createContext<AppState>('app-state');

export const initialState: AppState = {
  user: null,
  token: localStorage.getItem('token'),
  currentRoute: window.location.hash || '#/login',
  inspections: [],
  refreshCounter: 0,
};

export function createStore() {
  const listeners = new Set<() => void>();
  let state = { ...initialState };

  const getState = () => state;

  const setState = (partial: Partial<AppState>) => {
    state = { ...state, ...partial };
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const login = (token: string, user: UserInfo) => {
    localStorage.setItem('token', token);
    setState({ token, user });
  };

  const logout = () => {
    localStorage.removeItem('token');
    setState({ token: null, user: null });
  };

  const navigate = (route: string) => {
    window.location.hash = route;
    setState({ currentRoute: route });
  };

  const refreshData = () => {
    setState({ refreshCounter: state.refreshCounter + 1 });
  };

  return {
    getState,
    setState,
    subscribe,
    login,
    logout,
    navigate,
    refreshData,
  };
}

export type Store = ReturnType<typeof createStore>;

export const storeContext = createContext<Store>('app-store');

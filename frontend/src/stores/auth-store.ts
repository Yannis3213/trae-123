import { createContextId, useContextProvider, useContext, useStore, type Signal } from '@builder.io/qwik';

export type UserRole = 'clerk' | 'supervisor' | 'manager';

export interface AuthState {
  token: string | null;
  userId: string | null;
  username: string | null;
  role: UserRole | null;
  displayName: string | null;
  loaded: boolean;
}

export const AuthContext = createContextId<AuthState>('auth-context');

export const ROLE_LABELS: Record<UserRole, string> = {
  clerk: '安全整改登记员',
  supervisor: '安全整改审核主管',
  manager: '建筑施工项目部复核负责人',
};

export function useAuthProvider() {
  const store = useStore<AuthState>({
    token: null,
    userId: null,
    username: null,
    role: null,
    displayName: null,
    loaded: false,
  });
  useContextProvider(AuthContext, store);
  return store;
}

export function useAuth() {
  return useContext(AuthContext);
}

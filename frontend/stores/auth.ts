import { defineStore } from 'pinia';
import type { LoginUser } from '../types';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: useCookie('token').value || '',
    user: (useCookie('user').value ? JSON.parse(useCookie('user').value as string) : null) as LoginUser | null,
  }),
  getters: {
    isLoggedIn: (state) => !!state.token && !!state.user,
    userRole: (state) => state.user?.role,
    isFeeder: (state) => state.user?.role === 'FEEDER',
    isVet: (state) => state.user?.role === 'VET_SUPERVISOR',
    isManager: (state) => state.user?.role === 'FARM_MANAGER',
  },
  actions: {
    setAuth(token: string, user: LoginUser) {
      this.token = token;
      this.user = user;
      const tokenCookie = useCookie('token', { maxAge: 60 * 60 * 8, path: '/' });
      const userCookie = useCookie('user', { maxAge: 60 * 60 * 8, path: '/' });
      tokenCookie.value = token;
      userCookie.value = JSON.stringify(user);
    },
    logout() {
      this.token = '';
      this.user = null;
      const tokenCookie = useCookie('token');
      const userCookie = useCookie('user');
      tokenCookie.value = null;
      userCookie.value = null;
      navigateTo('/login');
    },
    async login(username: string, password: string) {
      const api = useApi();
      const res: any = await api.post('/auth/login', { username, password }, { ignoreAuth: true });
      const token = res.token || res.data?.token;
      const user = res.user || res.data?.user;
      if (token && user) {
        this.setAuth(token, user);
      }
      return user;
    },
  },
});

import { defineStore } from 'pinia';
import request from '../utils/request';

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: JSON.parse(localStorage.getItem('user') || 'null')
  }),

  getters: {
    isLoggedIn: state => !!state.token,
    userRole: state => state.user?.role || '',
    userName: state => state.user?.name || '',
    roleText: state => {
      const roleMap = {
        registrar: '售后登记员',
        supervisor: '审核主管',
        reviewer: '复核负责人',
        live_ops: '直播运营',
        selector: '选品负责人',
        director: '直播总监'
      };
      return roleMap[state.user?.role] || state.user?.role;
    }
  },

  actions: {
    async login(username, password) {
      const res = await request.post('/auth/login', { username, password });
      this.token = res.token;
      this.user = res.user;
      localStorage.setItem('token', res.token);
      localStorage.setItem('user', JSON.stringify(res.user));
      return res;
    },

    logout() {
      this.token = '';
      this.user = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    },

    async getCurrentUser() {
      try {
        const res = await request.get('/auth/me');
        this.user = res.user;
        return res.user;
      } catch (error) {
        this.logout();
        throw error;
      }
    }
  }
});

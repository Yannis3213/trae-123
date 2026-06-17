import { defineStore } from 'pinia'
import { login as loginApi } from '@/api'
import { UserRoleLabel } from '@/types'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('fsc_token') || '',
    userInfo: JSON.parse(localStorage.getItem('fsc_user') || 'null')
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
    userName: (state) => state.userInfo?.name || '',
    userRole: (state) => state.userInfo?.role || '',
    userRoleLabel: (state) => UserRoleLabel[state.userInfo?.role] || ''
  },
  actions: {
    async login(username, password) {
      const res = await loginApi({ username, password })
      this.token = res.token
      this.userInfo = res.user
      localStorage.setItem('fsc_token', res.token)
      localStorage.setItem('fsc_user', JSON.stringify(res.user))
      return res
    },
    logout() {
      this.token = ''
      this.userInfo = null
      localStorage.removeItem('fsc_token')
      localStorage.removeItem('fsc_user')
    }
  }
})

import { defineStore } from 'pinia'
import request from '@/utils/request'

export const statusTextMap = {
  pending_assign: '待分派',
  assigned: '已转办',
  visited: '已回访'
}

export const roleTextMap = {
  operations: '运营专员',
  warehouse: '仓配主管',
  shop_owner: '店铺负责人'
}

export const priorityTextMap = {
  high: '高',
  medium: '中',
  low: '低'
}

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    userInfo: JSON.parse(localStorage.getItem('userInfo') || '{}'),
    currentRole: localStorage.getItem('currentRole') || ''
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
    username: (state) => state.userInfo?.username || '',
    role: (state) => state.userInfo?.role || ''
  },
  actions: {
    async login(loginForm) {
      const res = await request.post('/auth/login', {
        username: loginForm.username,
        password: loginForm.password
      })
      const { token, user } = res.data
      this.token = token
      this.userInfo = user
      this.currentRole = user.role
      localStorage.setItem('token', this.token)
      localStorage.setItem('userInfo', JSON.stringify(this.userInfo))
      localStorage.setItem('currentRole', this.currentRole)
      return { success: true }
    },
    logout() {
      this.token = ''
      this.userInfo = {}
      this.currentRole = ''
      localStorage.removeItem('token')
      localStorage.removeItem('userInfo')
      localStorage.removeItem('currentRole')
    },
    switchRole(role) {
      this.currentRole = role
      localStorage.setItem('currentRole', role)
    }
  }
})

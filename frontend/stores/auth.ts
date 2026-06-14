import { defineStore } from 'pinia'

export interface User {
  id: string
  username: string
  name: string
  role: string
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: JSON.parse(localStorage.getItem('user') || 'null') as User | null
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
    role: (state) => state.user?.role || '',
    roleLabel: (state) => {
      const map: Record<string, string> = {
        csm: '客户成功经理',
        consultant: '交付顾问',
        leader: '客户成功负责人'
      }
      return map[state.user?.role || ''] || ''
    }
  },
  actions: {
    async login(username: string, password: string) {
      const { $api } = useNuxtApp()
      const { data } = await $api.post('/auth/login', { username, password })
      this.token = data.data.token
      this.user = data.data.user
      localStorage.setItem('token', data.data.token)
      localStorage.setItem('user', JSON.stringify(data.data.user))
      return data.data
    },
    logout() {
      this.token = ''
      this.user = null
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      navigateTo('/login')
    }
  }
})

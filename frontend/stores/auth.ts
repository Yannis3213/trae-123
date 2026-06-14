import { defineStore } from 'pinia'
import type { User, LoginResponse } from '~/types'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: null as string | null,
    user: null as User | null,
    loading: false
  }),

  getters: {
    isLoggedIn: (state) => !!state.token,
    userRole: (state) => state.user?.role,
    userName: (state) => state.user?.name
  },

  actions: {
    async login(username: string, password: string) {
      this.loading = true
      try {
        const config = useRuntimeConfig()
        const response = await $fetch<LoginResponse>(`${config.public.apiBase}/auth/login`, {
          method: 'POST',
          body: { username, password }
        })

        this.token = response.token
        this.user = response.user

        if (process.client) {
          localStorage.setItem('token', response.token)
          localStorage.setItem('user', JSON.stringify(response.user))
        }

        return { success: true }
      } catch (error: any) {
        return { 
          success: false, 
          message: error.data?.error || '登录失败，请检查账号密码' 
        }
      } finally {
        this.loading = false
      }
    },

    logout() {
      this.token = null
      this.user = null
      if (process.client) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
      }
      navigateTo('/login')
    },

    async fetchCurrentUser() {
      if (!this.token) return

      try {
        const config = useRuntimeConfig()
        const user = await $fetch<User>(`${config.public.apiBase}/auth/me`, {
          headers: {
            'Authorization': `Bearer ${this.token}`
          }
        })
        this.user = user
      } catch (error) {
        this.logout()
      }
    },

    initializeFromStorage() {
      if (process.client) {
        const token = localStorage.getItem('token')
        const userStr = localStorage.getItem('user')
        if (token && userStr) {
          this.token = token
          this.user = JSON.parse(userStr)
        }
      }
    },

    async switchRole(username: string, password: string) {
      this.logout()
      return await this.login(username, password)
    }
  }
})

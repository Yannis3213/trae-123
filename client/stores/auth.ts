import { defineStore } from 'pinia'
import type { User, LoginForm, LoginResponse } from '~/types'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: '' as string,
    user: null as User | null,
    showLoginModal: false
  }),

  getters: {
    isLoggedIn: (state) => !!state.token,
    userRole: (state) => state.user?.role || '',
    displayName: (state) => state.user?.display_name || '',
    roleLabel(): string {
      const map: Record<string, string> = {
        ops_specialist: '计调专员',
        guide_supervisor: '导游主管',
        ops_manager: '运营负责人'
      }
      return map[this.userRole] || ''
    }
  },

  actions: {
    init() {
      const savedToken = localStorage.getItem('token')
      const savedUser = localStorage.getItem('user')
      if (savedToken) {
        this.token = savedToken
      }
      if (savedUser) {
        try {
          this.user = JSON.parse(savedUser)
        } catch {
          this.user = null
        }
      }
    },

    async login(form: LoginForm) {
      const { useApi } = await import('~/composables/useApi')
      const api = useApi()
      const res = await api.post<LoginResponse>('/auth/login', form)
      this.token = res.token
      this.user = res.user
      localStorage.setItem('token', res.token)
      localStorage.setItem('user', JSON.stringify(res.user))
      this.showLoginModal = false
      window.dispatchEvent(new CustomEvent('auth:logged-in'))
    },

    logout() {
      this.token = ''
      this.user = null
      localStorage.removeItem('token')
      localStorage.removeItem('user')
    }
  }
})

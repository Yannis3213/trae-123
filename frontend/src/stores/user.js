import { defineStore } from 'pinia'
import request from '../utils/request'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('pet_care_token') || '',
    user: JSON.parse(localStorage.getItem('pet_care_user') || 'null')
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
    role: (state) => state.user?.role || '',
    roleText: (state) => {
      const map = {
        REGISTER: '住院护理登记员',
        VET: '兽医师',
        SUPERVISOR: '住院护理审核主管',
        DIRECTOR: '宠物医院复核负责人'
      }
      return map[state.user?.role] || ''
    },
    roleName: (state) => {
      const map = {
        REGISTER: '登记员',
        VET: '兽医师',
        SUPERVISOR: '主管',
        DIRECTOR: '院长'
      }
      return map[state.user?.role] || ''
    }
  },
  actions: {
    async login(username, password) {
      const res = await request.post('/auth/login', { username, password })
      if (res.code === 200) {
        this.token = res.data.token
        this.user = res.data.user
        localStorage.setItem('pet_care_token', this.token)
        localStorage.setItem('pet_care_user', JSON.stringify(this.user))
      }
      return res
    },
    async logout() {
      try { await request.post('/auth/logout') } catch (e) {}
      this.token = ''
      this.user = null
      localStorage.removeItem('pet_care_token')
      localStorage.removeItem('pet_care_user')
    },
    async getProfile() {
      const res = await request.get('/auth/me')
      if (res.code === 200) {
        this.user = res.data
        localStorage.setItem('pet_care_user', JSON.stringify(this.user))
      }
      return res
    }
  }
})

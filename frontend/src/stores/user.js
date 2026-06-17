import { defineStore } from 'pinia'
import { login as loginApi, setStorageItem, getStorageItem, removeStorageItem } from '@/api'
import { UserRoleLabel } from '@/types'

const DEFAULT_STATUS = {
  reimbursement_staff: 'pending_assignment',
  cost_accountant: 'transferred',
  finance_manager: 'revisited'
}

export const useUserStore = defineStore('user', {
  state: () => ({
    token: getStorageItem('token') || '',
    userInfo: JSON.parse(getStorageItem('user') || 'null')
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
    userName: (state) => state.userInfo?.name || '',
    userRole: (state) => state.userInfo?.role || '',
    userRoleLabel: (state) => UserRoleLabel[state.userInfo?.role] || '',
    defaultStatus: (state) => DEFAULT_STATUS[state.userInfo?.role] || 'pending_assignment'
  },
  actions: {
    async login(username, password) {
      const res = await loginApi({ username, password })
      this.token = res.token
      this.userInfo = res.user
      setStorageItem('token', res.token)
      setStorageItem('user', JSON.stringify(res.user))
      return res
    },
    logout() {
      this.token = ''
      this.userInfo = null
      removeStorageItem('token')
      removeStorageItem('user')
    }
  }
})

import { defineStore } from 'pinia'
import { login as loginApi, setStorageItem, getStorageItem, removeStorageItem } from '@/api'
import { UserRoleLabel } from '@/types'
import { useSystemStore } from '@/stores/system'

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
    defaultStatus: () => {
      const systemStore = useSystemStore()
      return systemStore.roleDefault(useUserStore().userRole)
    }
  },
  actions: {
    async login(username, password) {
      const systemStore = useSystemStore()
      await systemStore.ensureLoaded()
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

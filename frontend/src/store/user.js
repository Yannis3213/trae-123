import { defineStore } from 'pinia'
import { ref } from 'vue'
import { login as apiLogin } from '../api/user'

const defaultUsers = {
  buyer: { id: 1, username: 'buyer01', name: '张采购', role: 'buyer', store: null, area: '华东区' },
  store_manager: { id: 3, username: 'store01', name: '王主管', role: 'store_manager', store: '朝阳门店', area: '华东区' },
  area_supervisor: { id: 6, username: 'super01', name: '陈督导', role: 'area_supervisor', store: null, area: '华东区' }
}

export const useUserStore = defineStore('user', () => {
  const currentUser = ref(null)
  const currentRole = ref('buyer')

  const initDefaultUser = async () => {
    const savedRole = localStorage.getItem('currentRole') || 'buyer'
    currentRole.value = savedRole
    currentUser.value = defaultUsers[savedRole] || defaultUsers.buyer
  }

  const setRole = (role) => {
    currentRole.value = role
    currentUser.value = defaultUsers[role]
    localStorage.setItem('currentRole', role)
  }

  const login = async (username, password) => {
    try {
      const res = await apiLogin(username, password)
      if (res.code === 0) {
        currentUser.value = res.data
        currentRole.value = res.data.role
        localStorage.setItem('currentRole', res.data.role)
        return true
      }
      return false
    } catch (e) {
      console.error('登录失败', e)
      return false
    }
  }

  return {
    currentUser,
    currentRole,
    initDefaultUser,
    setRole,
    login
  }
})

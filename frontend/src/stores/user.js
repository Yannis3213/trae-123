import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as apiLogin } from '@/api/auth'

export const ROLE_MAP = {
  clerk: { label: '诉讼材料登记员', value: 'clerk' },
  supervisor: { label: '诉讼材料审核主管', value: 'supervisor' },
  reviewer: { label: '法务服务中心复核负责人', value: 'reviewer' }
}

export const useUserStore = defineStore('user', () => {
  const token = ref(localStorage.getItem('token') || '')
  const username = ref(localStorage.getItem('username') || '')
  const role = ref(localStorage.getItem('role') || '')

  const roleLabel = computed(() => {
    return ROLE_MAP[role.value]?.label || ''
  })

  const isLogin = computed(() => !!token.value)

  async function login(loginForm) {
    const res = await apiLogin(loginForm)
    const data = res.data || res || {}
    token.value = data.token || ''
    username.value = data.username || loginForm.username
    role.value = data.role || loginForm.role
    localStorage.setItem('token', token.value)
    localStorage.setItem('username', username.value)
    localStorage.setItem('role', role.value)
    return res
  }

  function logout() {
    token.value = ''
    username.value = ''
    role.value = ''
    localStorage.removeItem('token')
    localStorage.removeItem('username')
    localStorage.removeItem('role')
  }

  function switchRole(newRole) {
    role.value = newRole
    localStorage.setItem('role', newRole)
  }

  return {
    token,
    username,
    role,
    roleLabel,
    isLogin,
    login,
    logout,
    switchRole
  }
})

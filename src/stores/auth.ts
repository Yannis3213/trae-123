import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { UserRole } from '@/types'
import { ROLE_LABELS } from '@/types'
import api from '@/api'

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('token') || '')
  const username = ref(localStorage.getItem('username') || '')
  const role = ref<UserRole>((localStorage.getItem('role') as UserRole) || 'registrar')
  const displayName = ref(localStorage.getItem('displayName') || '')

  const isAuthenticated = computed(() => !!token.value)
  const roleLabel = computed(() => ROLE_LABELS[role.value])

  async function login(user: string, password: string) {
    const { data } = await api.post<{ token: string; role: UserRole; username: string }>('/login', { username: user, password })
    token.value = data.token
    username.value = data.username
    role.value = data.role
    displayName.value = ROLE_LABELS[data.role]
    localStorage.setItem('token', data.token)
    localStorage.setItem('username', data.username)
    localStorage.setItem('role', data.role)
    localStorage.setItem('displayName', ROLE_LABELS[data.role])
  }

  function logout() {
    token.value = ''
    username.value = ''
    role.value = 'registrar'
    displayName.value = ''
    localStorage.removeItem('token')
    localStorage.removeItem('username')
    localStorage.removeItem('role')
    localStorage.removeItem('displayName')
  }

  return {
    token,
    username,
    role,
    displayName,
    isAuthenticated,
    roleLabel,
    login,
    logout,
  }
})

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { Role, RoleMap } from '@/utils/constants'
import { loginApi, getProfile, switchRoleApi } from '@/api/user'

export interface UserInfo {
  id: string
  username: string
  realName: string
  role: Role
  roleName: string
  avatar?: string
  phone?: string
  department?: string
}

export const useUserStore = defineStore('user', () => {
  const token = ref<string>(localStorage.getItem('token') || '')
  const userInfo = ref<UserInfo | null>(null)
  const currentRole = ref<Role>(Role.WINDOW_CLERK)

  const isLoggedIn = computed(() => !!token.value)
  const roleName = computed(() => userInfo.value?.roleName || RoleMap[currentRole.value]?.label || '')

  async function login(username: string, password: string) {
    const res = await loginApi({ username, password })
    token.value = res.data.accessToken
    localStorage.setItem('token', res.data.accessToken)
    await fetchUserInfo()
    return res.data
  }

  async function fetchUserInfo() {
    try {
      const res = await getProfile()
      userInfo.value = {
        ...res.data,
        id: String(res.data.id),
        roleName: RoleMap[res.data.role]?.label || '',
        department: res.data.dept,
      }
      if (res.data.role) {
        currentRole.value = res.data.role
      }
    } catch (e) {
      console.error('获取用户信息失败', e)
    }
  }

  async function switchRole(role: Role) {
    try {
      const res = await switchRoleApi(role)
      currentRole.value = role
      if (res.data) {
        if (res.data.accessToken) {
          token.value = res.data.accessToken
          localStorage.setItem('token', res.data.accessToken)
        }
        if (res.data.user) {
          userInfo.value = {
            ...res.data.user,
            id: String(res.data.user.id),
            roleName: RoleMap[res.data.user.role]?.label || '',
            department: res.data.user.dept,
          }
        } else if (userInfo.value) {
          userInfo.value.role = role
          userInfo.value.roleName = RoleMap[role]?.label || ''
        }
      } else if (userInfo.value) {
        userInfo.value.role = role
        userInfo.value.roleName = RoleMap[role]?.label || ''
      }
      return res.data
    } catch (e) {
      console.error('切换角色失败', e)
      currentRole.value = role
      if (userInfo.value) {
        userInfo.value.role = role
        userInfo.value.roleName = RoleMap[role]?.label || ''
      }
    }
  }

  function logout() {
    token.value = ''
    userInfo.value = null
    localStorage.removeItem('token')
  }

  function hasRole(...roles: Role[]) {
    return roles.includes(currentRole.value)
  }

  return {
    token,
    userInfo,
    currentRole,
    isLoggedIn,
    roleName,
    login,
    fetchUserInfo,
    switchRole,
    logout,
    hasRole
  }
})

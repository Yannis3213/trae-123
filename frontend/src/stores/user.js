import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { switchRole as switchRoleApi, loginByRole } from '@/api/users'

export const ROLE_TYPES = {
  TEACHER_AFFAIRS: 'teacher_affairs',
  CLASS_TEACHER: 'class_teacher',
  PRINCIPAL: 'principal'
}

export const ROLE_LABELS = {
  [ROLE_TYPES.TEACHER_AFFAIRS]: '教务老师',
  [ROLE_TYPES.CLASS_TEACHER]: '班主任',
  [ROLE_TYPES.PRINCIPAL]: '校区校长'
}

export const useUserStore = defineStore('user', () => {
  const token = ref(localStorage.getItem('token') || '')
  const currentRole = ref(localStorage.getItem('currentRole') || ROLE_TYPES.TEACHER_AFFAIRS)
  const savedUser = localStorage.getItem('currentUser')
  const currentUser = ref(savedUser ? JSON.parse(savedUser) : {
    id: null,
    username: '',
    role: ROLE_TYPES.TEACHER_AFFAIRS,
    name: '',
    phone: ''
  })
  const roleList = ref([
    { value: ROLE_TYPES.TEACHER_AFFAIRS, label: '教务老师', desc: '申请登记与核销' },
    { value: ROLE_TYPES.CLASS_TEACHER, label: '班主任', desc: '核验与确认' },
    { value: ROLE_TYPES.PRINCIPAL, label: '校区校长', desc: '复核与归档' }
  ])

  const roleLabel = computed(() => ROLE_LABELS[currentRole.value] || '未知角色')

  const hasPermission = (permission) => {
    const rolePermissions = {
      [ROLE_TYPES.TEACHER_AFFAIRS]: ['create', 'edit', 'submit', 'cancel'],
      [ROLE_TYPES.CLASS_TEACHER]: ['verify', 'reject', 'confirm', 'accept'],
      [ROLE_TYPES.PRINCIPAL]: ['review', 'archive', 'export', 'reject']
    }
    return rolePermissions[currentRole.value]?.includes(permission) ?? false
  }

  const setToken = (t) => {
    token.value = t
    localStorage.setItem('token', t)
  }

  const setCurrentUser = (user) => {
    currentUser.value = {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name || user.username,
      phone: user.phone || ''
    }
    localStorage.setItem('currentUser', JSON.stringify(currentUser.value))
  }

  const setCurrentRole = (role) => {
    currentRole.value = role
    localStorage.setItem('currentRole', role)
  }

  const switchRole = async (role) => {
    try {
      const res = await switchRoleApi(role)
      const data = res.data || res.result || res
      if (data.token) {
        setToken(data.token)
      }
      if (data.user) {
        setCurrentUser(data.user)
      }
      setCurrentRole(data.user?.role || role)
      return true
    } catch (err) {
      setCurrentRole(role)
      if (currentUser.value.id) {
        currentUser.value.role = role
        localStorage.setItem('currentUser', JSON.stringify(currentUser.value))
      }
      return false
    }
  }

  const autoLogin = async () => {
    try {
      const res = await loginByRole(ROLE_TYPES.TEACHER_AFFAIRS)
      const data = res.data || res.result || res
      if (data.token) {
        setToken(data.token)
      }
      if (data.user) {
        setCurrentUser(data.user)
        setCurrentRole(data.user.role)
      } else {
        setCurrentRole(ROLE_TYPES.TEACHER_AFFAIRS)
      }
      return true
    } catch (err) {
      setCurrentRole(ROLE_TYPES.TEACHER_AFFAIRS)
      currentUser.value = {
        id: 1,
        username: 'admin',
        role: ROLE_TYPES.TEACHER_AFFAIRS,
        name: '教务管理员',
        phone: '13800138000'
      }
      localStorage.setItem('currentUser', JSON.stringify(currentUser.value))
      return false
    }
  }

  const logout = () => {
    token.value = ''
    localStorage.removeItem('token')
    localStorage.removeItem('currentUser')
    currentRole.value = ROLE_TYPES.TEACHER_AFFAIRS
    localStorage.setItem('currentRole', currentRole.value)
    currentUser.value = {
      id: null,
      username: '',
      role: ROLE_TYPES.TEACHER_AFFAIRS,
      name: '',
      phone: ''
    }
  }

  return {
    token,
    currentRole,
    currentUser,
    roleList,
    roleLabel,
    hasPermission,
    switchRole,
    setToken,
    setCurrentUser,
    setCurrentRole,
    autoLogin,
    logout
  }
})

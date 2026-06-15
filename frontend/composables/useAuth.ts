import type { User, UserRole } from '~/types'
import { ROLE_DISPLAY } from '~/types'

const AUTH_USERS = [
  { username: 'zhangsan', display_name: '张三(登记员)', role: 'registrar' as UserRole },
  { username: 'qianqi', display_name: '钱七(备用登记员)', role: 'registrar' as UserRole },
  { username: 'lisi', display_name: '李四(审核主管)', role: 'supervisor' as UserRole },
  { username: 'zhaoliu', display_name: '赵六(备用审核主管)', role: 'supervisor' as UserRole },
  { username: 'wangwu', display_name: '王五(复核负责人)', role: 'reviewer' as UserRole }
]

export function useAuth() {
  const currentUser = useState<User | null>('auth_user', () => null)
  const token = useState<string>('auth_token', () => '')

  const initFromStorage = () => {
    if (import.meta.client) {
      const savedToken = localStorage.getItem('auth_token')
      const savedUser = localStorage.getItem('auth_user')
      if (savedToken && savedUser) {
        token.value = savedToken
        try {
          currentUser.value = JSON.parse(savedUser)
        } catch {
          currentUser.value = null
          token.value = ''
        }
      }
    }
  }

  const currentRole = computed<UserRole | null>(() => currentUser.value?.role ?? null)

  const roleDisplayName = computed(() => {
    if (!currentUser.value) return ''
    return ROLE_DISPLAY[currentUser.value.role] || currentUser.value.role
  })

  const canSubmit = computed(() => currentRole.value === 'registrar')
  const canProcess = computed(() => currentRole.value === 'supervisor')
  const canReview = computed(() => currentRole.value === 'reviewer')
  const canReturn = computed(() => currentRole.value === 'supervisor' || currentRole.value === 'reviewer')

  const login = async (username: string) => {
    const { request } = useApi()
    const data = await request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: { username }
    })
    currentUser.value = data.user
    token.value = data.token
    if (import.meta.client) {
      localStorage.setItem('auth_token', data.token)
      localStorage.setItem('auth_user', JSON.stringify(data.user))
    }
  }

  const logout = () => {
    currentUser.value = null
    token.value = ''
    if (import.meta.client) {
      localStorage.removeItem('auth_token')
      localStorage.removeItem('auth_user')
    }
  }

  const fetchMe = async () => {
    try {
      const { request } = useApi()
      const data = await request<{ user: User }>('/api/auth/me')
      currentUser.value = data.user
      if (import.meta.client) {
        localStorage.setItem('auth_user', JSON.stringify(data.user))
      }
    } catch {
      logout()
    }
  }

  return {
    currentUser,
    token,
    currentRole,
    roleDisplayName,
    canSubmit,
    canProcess,
    canReview,
    canReturn,
    login,
    logout,
    fetchMe,
    initFromStorage,
    authUsers: AUTH_USERS
  }
}

import type { LoginRequest, LoginResponse, UserInfo } from '~/types'

export const useAuth = () => {
  const token = useState<string>('auth-token', () => '')
  const userRole = useState<string>('auth-role', () => '')
  const userName = useState<string>('auth-name', () => '')
  const userId = useState<string>('auth-id', () => '')

  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase

  const isLoggedIn = computed(() => !!token.value)

  const login = async (credentials: LoginRequest): Promise<LoginResponse> => {
    const { data, error } = await useFetch<LoginResponse>(`${apiBase}/api/auth/login`, {
      method: 'POST',
      body: credentials,
    })
    if (error.value || !data.value) {
      throw new Error(error.value?.message || '登录失败')
    }
    token.value = data.value.token
    userRole.value = data.value.role
    userName.value = data.value.display_name
    userId.value = data.value.user_id
    if (import.meta.client) {
      localStorage.setItem('auth-token', data.value.token)
      localStorage.setItem('auth-role', data.value.role)
      localStorage.setItem('auth-name', data.value.display_name)
      localStorage.setItem('auth-id', data.value.user_id)
    }
    return data.value
  }

  const logout = () => {
    token.value = ''
    userRole.value = ''
    userName.value = ''
    userId.value = ''
    if (import.meta.client) {
      localStorage.removeItem('auth-token')
      localStorage.removeItem('auth-role')
      localStorage.removeItem('auth-name')
      localStorage.removeItem('auth-id')
    }
    navigateTo('/login')
  }

  const restore = () => {
    if (import.meta.client) {
      const t = localStorage.getItem('auth-token')
      const r = localStorage.getItem('auth-role')
      const n = localStorage.getItem('auth-name')
      const i = localStorage.getItem('auth-id')
      if (t) token.value = t
      if (r) userRole.value = r
      if (n) userName.value = n
      if (i) userId.value = i
    }
  }

  const getAuthHeaders = () => ({
    Authorization: `Bearer ${token.value}`,
  })

  return {
    token: readonly(token),
    userRole: readonly(userRole),
    userName: readonly(userName),
    userId: readonly(userId),
    isLoggedIn,
    login,
    logout,
    restore,
    getAuthHeaders,
  }
}

export const useAuth = () => {
  const user = useState('auth-user', () => null)
  const token = useState('auth-token', () => '')

  const restoreFromStorage = () => {
    if (import.meta.client) {
      try {
        const stored = localStorage.getItem('auth-user')
        const storedToken = localStorage.getItem('auth-token')
        if (stored && !user.value) {
          user.value = JSON.parse(stored)
        }
        if (storedToken && !token.value) {
          token.value = storedToken
        }
      } catch (e) {
        console.error('恢复登录状态失败', e)
      }
    }
  }

  const login = async (username: string, password: string) => {
    const config = useRuntimeConfig()
    try {
      const data: any = await $fetch(`${config.public.apiBase}/api/login`, {
        method: 'POST',
        body: { username, password }
      })
      user.value = data
      token.value = data.token
      if (import.meta.client) {
        localStorage.setItem('auth-user', JSON.stringify(data))
        localStorage.setItem('auth-token', data.token)
      }
      return { success: true }
    } catch (e: any) {
      return { success: false, message: e.data?.detail || '登录失败' }
    }
  }

  const logout = () => {
    user.value = null
    token.value = ''
    if (import.meta.client) {
      localStorage.removeItem('auth-user')
      localStorage.removeItem('auth-token')
    }
    navigateTo('/login')
  }

  const isLoggedIn = computed(() => !!user.value)

  if (import.meta.client) {
    restoreFromStorage()
  }

  return { user, token, login, logout, isLoggedIn }
}

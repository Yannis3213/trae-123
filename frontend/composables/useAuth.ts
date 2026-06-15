export const useAuth = () => {
  const user = useState('auth-user', () => null)
  const token = useState('auth-token', () => '')

  const login = async (username: string, password: string) => {
    const config = useRuntimeConfig()
    try {
      const data: any = await $fetch(`${config.public.apiBase}/api/login`, {
        method: 'POST',
        body: { username, password }
      })
      user.value = data
      token.value = data.token
      return { success: true }
    } catch (e: any) {
      return { success: false, message: e.data?.detail || '登录失败' }
    }
  }

  const logout = () => {
    user.value = null
    token.value = ''
    navigateTo('/login')
  }

  const isLoggedIn = computed(() => !!user.value)

  return { user, token, login, logout, isLoggedIn }
}

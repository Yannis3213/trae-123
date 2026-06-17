import { reactive, computed } from 'vue'

const state = reactive({
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  token: localStorage.getItem('token') || ''
})

export const useStore = () => {
  const isLoggedIn = computed(() => !!state.token)

  const setUser = (user, token) => {
    state.user = user
    state.token = token
    localStorage.setItem('user', JSON.stringify(user))
    localStorage.setItem('token', token)
  }

  const logout = () => {
    state.user = null
    state.token = ''
    localStorage.removeItem('user')
    localStorage.removeItem('token')
  }

  return { state, isLoggedIn, setUser, logout }
}

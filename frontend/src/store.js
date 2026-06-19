import { signal, computed } from '@preact/signals'

const currentUser = signal(null)

const isLoggedIn = computed(() => currentUser.value !== null)

const userRole = computed(() => currentUser.value?.role || '')

const roleLabel = computed(() => {
  const map = {
    service_staff: '客服专员',
    dispatcher: '师傅调度',
    manager: '服务经理',
  }
  return map[userRole.value] || ''
})

function setUser(user) {
  currentUser.value = user
  if (user) {
    localStorage.setItem('repair_user', JSON.stringify(user))
  } else {
    localStorage.removeItem('repair_user')
  }
}

function loadUser() {
  try {
    const stored = localStorage.getItem('repair_user')
    if (stored) {
      currentUser.value = JSON.parse(stored)
    }
  } catch {
    currentUser.value = null
  }
}

loadUser()

export { currentUser, isLoggedIn, userRole, roleLabel, setUser }

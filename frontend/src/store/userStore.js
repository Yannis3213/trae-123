const API_BASE = '/api'

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  const userStore = getUserStore()
  if (userStore.currentUser) {
    headers['X-Role'] = userStore.currentUser.role
    headers['X-User-Id'] = userStore.currentUser.userId
    headers['X-User-Name'] = userStore.currentUser.userName
  }

  const res = await fetch(API_BASE + path, {
    ...options,
    headers,
  })

  const data = await res.json()

  if (!res.ok) {
    const err = new Error(data.message || '请求失败')
    err.data = data
    throw err
  }

  return data
}

let userStoreInstance = null

function getUserStore() {
  if (!userStoreInstance) {
    userStoreInstance = createUserStore()
  }
  return userStoreInstance
}

function createUserStore() {
  const listeners = new Set()

  const defaultUser = {
    userId: 1,
    userName: '张登记',
    realName: '张登记',
    role: 'registrar',
  }

  let state = {
    currentUser: defaultUser,
    currentRole: 'registrar',
    roles: [],
  }

  return {
    getState() {
      return { ...state }
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    notify() {
      listeners.forEach(listener => listener(state))
    },

    async setRole(role) {
      const roleUsers = {
        registrar: { userId: 1, userName: '张登记', realName: '张登记' },
        auditor: { userId: 3, userName: '王审核', realName: '王审核' },
        reviewer: { userId: 5, userName: '钱复核', realName: '钱复核' },
      }

      const user = roleUsers[role]
      state.currentRole = role
      state.currentUser = {
        ...user,
        role,
      }
      this.notify()
    },

    async init() {
      try {
        const res = await request('/roles')
        if (res.success) {
          state.roles = res.data
        }
      } catch (e) {
        console.error('加载角色列表失败', e)
      }
    },
  }
}

export { request, getUserStore }

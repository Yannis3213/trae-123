import type { UserInfo, Role } from './types.js'
import { api, setToken, getToken } from './api-client.js'

type Listener = () => void

class AuthStore {
  private _user: UserInfo | null = null
  private _token: string | null = null
  private _listeners: Listener[] = []

  constructor() {
    this._token = getToken()
  }

  get user() { return this._user }
  get token() { return this._token }
  get isLoggedIn() { return !!this._token && !!this._user }
  get role(): Role | null { return this._user?.role || null }
  get displayName(): string { return this._user?.displayName || '' }

  subscribe(fn: Listener) {
    this._listeners.push(fn)
    return () => {
      this._listeners = this._listeners.filter(l => l !== fn)
    }
  }

  private notify() {
    this._listeners.forEach(l => l())
  }

  async init() {
    if (this._token) {
      try {
        this._user = await api.auth.me()
        this.notify()
      } catch {
        this._token = null
        setToken(null)
        this.notify()
      }
    }
  }

  async login(username: string, password: string) {
    const result = await api.auth.login(username, password)
    this._token = result.token
    this._user = result.user
    setToken(result.token)
    this.notify()
    return result.user
  }

  async logout() {
    try {
      await api.auth.logout()
    } catch { }
    this._token = null
    this._user = null
    setToken(null)
    this.notify()
  }
}

export const authStore = new AuthStore()

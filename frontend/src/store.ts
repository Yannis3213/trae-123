import { createSignal } from 'solid-js';
import type { User } from './api';

const [user, setUser] = createSignal<User | null>(null);
const [token, setToken] = createSignal<string | null>(localStorage.getItem('auth_token'));

function saveAuth(t: string, u: User) {
  localStorage.setItem('auth_token', t);
  setToken(t);
  setUser(u);
}

function clearAuth() {
  localStorage.removeItem('auth_token');
  setToken(null);
  setUser(null);
}

export const authStore = { user, token, saveAuth, clearAuth, setUser };

const BASE = '/api'

function getAuthHeaders() {
  const user = JSON.parse(localStorage.getItem('currentUser') || 'null')
  if (!user) return {}
  return {
    'X-User-ID': user.id,
    'X-User-Role': user.role,
    'X-User-Name': user.name,
    'Content-Type': 'application/json'
  }
}

export async function apiGet(path) {
  const res = await fetch(BASE + path, {
    headers: { ...getAuthHeaders() }
  })
  return await res.json()
}

export async function apiPost(path, payload, method = 'POST') {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...getAuthHeaders() },
    body: JSON.stringify(payload)
  })
  const text = await res.text()
  try {
    return { status: res.status, data: JSON.parse(text) }
  } catch {
    return { status: res.status, data: text }
  }
}

export async function login(username, password) {
  const res = await fetch(BASE + '/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  })
  return { status: res.status, data: await res.json() }
}

export function setCurrentUser(user) {
  localStorage.setItem('currentUser', JSON.stringify(user))
}

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('currentUser') || 'null')
  } catch {
    return null
  }
}

export function clearCurrentUser() {
  localStorage.removeItem('currentUser')
}

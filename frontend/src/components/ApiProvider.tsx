import { createContext, useContext, useCallback, useState, useEffect } from 'react';

const API_BASE = 'http://localhost:8001/api';

const ApiContext = createContext(null);

export function useApi() {
  const ctx = useContext(ApiContext);
  return ctx.api;
}

export function useCurrentUser() {
  const ctx = useContext(ApiContext);
  return ctx.user;
}

export function useSetCurrentUser() {
  const ctx = useContext(ApiContext);
  return ctx.setCurrentUser;
}

export function ApiProvider({ children }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('currentUser');
      if (raw) {
        setUser(JSON.parse(raw));
      }
    } catch {}

    const handler = (e) => {
      if (e.key !== 'currentUser') return;
      try {
        const raw = localStorage.getItem('currentUser');
        setUser(raw ? JSON.parse(raw) : null);
      } catch {
        setUser(null);
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  const getHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('currentUser') : null;
      const u = raw ? JSON.parse(raw) : null;
      if (u && u.id) {
        headers['X-User-Id'] = String(u.id);
      }
    } catch {}
    return headers;
  }, []);

  const setCurrentUser = useCallback((u) => {
    if (typeof window !== 'undefined') {
      if (u) {
        localStorage.setItem('currentUser', JSON.stringify(u));
      } else {
        localStorage.removeItem('currentUser');
      }
    }
    setUser(u || null);
  }, []);

  const api = useCallback(async (path, options = {}) => {
    const headers = { ...getHeaders(), ...options.headers };
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message || err.error || '请求失败');
    }
    return res.json();
  }, [getHeaders]);

  const ctxValue = {
    api,
    user,
    setCurrentUser,
  };

  return <ApiContext.Provider value={ctxValue}>{children}</ApiContext.Provider>;
}

export default ApiProvider;

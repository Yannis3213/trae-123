import { createContext, useContext, useCallback } from 'react';

const API_BASE = 'http://localhost:8001/api';

const ApiContext = createContext(null);

export function useApi() {
  return useContext(ApiContext);
}

export function ApiProvider({ children }) {
  const getHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('currentUser') : null;
      const user = raw ? JSON.parse(raw) : null;
      if (user && user.id) {
        headers['X-User-Id'] = String(user.id);
      }
    } catch {}
    return headers;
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

  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}

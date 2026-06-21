import { useEffect, useState, type ReactNode } from 'react';

export interface User {
  id: string;
  username: string;
  name: string;
  role: string;
  roleLabel: string;
  storeId: string | null;
}

const STORAGE_KEY = 'replenishment_user';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { setUser(JSON.parse(raw)); } catch {}
    }
  }, []);

  const login = async (username: string, password: string) => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || '登录失败');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    setUser(data);
    return data;
  };

  const switchRole = async (targetUserId: string) => {
    if (!user) throw new Error('未登录');
    const r = await fetch('/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(user) },
      body: JSON.stringify({ targetUserId }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || '切换失败');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    setUser(data);
    return data;
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  };

  return { user, login, switchRole, logout, setUser };
}

export function authHeaders(user: User | null): Record<string, string> {
  if (!user) return {};
  return {
    'x-user-id': user.id,
    'x-user-role': user.role,
    'x-user-name': user.name,
    'x-user-store-id': user.storeId || '',
  };
}

export function statusTagClass(status: string): string {
  const map: Record<string, string> = {
    pending_assignment: 'tag-pending',
    transferred: 'tag-transferred',
    handling: 'tag-handling',
    correction_pending: 'tag-correction',
    approved: 'tag-approved',
    revisit_completed: 'tag-revisit',
    archived: 'tag-archived',
  };
  return map[status] || 'tag-archived';
}

export function urgencyTagClass(urgency: string): string {
  if (urgency === 'high') return 'tag-high';
  if (urgency === 'low') return 'tag-low';
  return 'tag-normal';
}

export function formatTime(s: string): string {
  if (!s) return '';
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function Modal({ open, title, onClose, children, width }: { open: boolean; title: string; onClose: () => void; children: ReactNode; width?: number }) {
  if (!open) return null;
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" style={width ? { width } : undefined} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

import { writable } from 'svelte/store';

function createAuth() {
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('tc_user') : null;
  const { subscribe, set, update } = writable(stored ? JSON.parse(stored) : null);

  return {
    subscribe,
    login: (token, user) => {
      localStorage.setItem('tc_token', token);
      localStorage.setItem('tc_user', JSON.stringify(user));
      set(user);
    },
    logout: () => {
      localStorage.removeItem('tc_token');
      localStorage.removeItem('tc_user');
      set(null);
    },
    getUser: () => {
      const s = localStorage.getItem('tc_user');
      return s ? JSON.parse(s) : null;
    },
    getToken: () => localStorage.getItem('tc_token')
  };
}

export const auth = createAuth();

const ROLE_PERMISSIONS = {
  '疗程卡登记员': ['create', 'update', 'evidence', 'consume', 'view', 'attachment_create', 'attachment_delete', 'archive'],
  '疗程卡审核主管': ['approve', 'reject', 'view', 'note', 'anomaly', 'attachment_create', 'attachment_delete', 'archive'],
  '美容连锁门店复核负责人': ['review', 'view', 'note', 'archive'],
  '门店店长': ['review', 'view', 'note', 'archive']
};

export function can(user, action) {
  if (!user) return false;
  return (ROLE_PERMISSIONS[user.role] || []).includes(action);
}

import { writable } from 'svelte/store';
import type { User, Role } from '$lib/types';
import { browser } from '$app/environment';

const ROLE_USERNAMES: Record<Role, string> = {
  REGISTRAR: 'registrar1',
  AUDITOR: 'auditor1',
  REVIEWER: 'reviewer1'
};

function createUserStore() {
  let initialUser: User | null = null;
  
  if (browser) {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        initialUser = JSON.parse(userStr);
      } catch {
        initialUser = null;
      }
    }
  }

  const { subscribe, set, update } = writable<User | null>(initialUser);

  return {
    subscribe,
    set,
    update,
    
    login(user: User, username: string) {
      set(user);
      if (browser) {
        localStorage.setItem('user', JSON.stringify(user));
        localStorage.setItem('username', username);
        localStorage.setItem('role', user.role);
      }
    },
    
    logout() {
      set(null);
      if (browser) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('username');
        localStorage.removeItem('role');
      }
    },

    switchRole(role: Role) {
      update(u => {
        if (!u) return u;
        
        const roleNames: Record<Role, string> = {
          REGISTRAR: '王登记',
          AUDITOR: '李核保',
          REVIEWER: '张复核'
        };
        
        const username = ROLE_USERNAMES[role];
        
        const newUser: User = {
          ...u,
          role,
          name: roleNames[role]
        };
        
        if (browser) {
          localStorage.setItem('user', JSON.stringify(newUser));
          localStorage.setItem('username', username);
          localStorage.setItem('role', role);
        }
        
        return newUser;
      });
    }
  };
}

export const userStore = createUserStore();

export const roleLabels: Record<Role, string> = {
  REGISTRAR: '登记员',
  AUDITOR: '核保专员',
  REVIEWER: '业务负责人'
};

export const statusLabels: Record<string, string> = {
  PENDING_SUPPLEMENT: '待补正',
  UNDER_REVIEW: '复核中',
  COMPLETED: '办结',
  RETURNED: '退回'
};

export const statusColors: Record<string, string> = {
  PENDING_SUPPLEMENT: 'bg-yellow-100 text-yellow-800',
  UNDER_REVIEW: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  RETURNED: 'bg-red-100 text-red-800'
};

export const priorityLabels: Record<string, string> = {
  low: '低',
  medium: '中',
  high: '高',
  urgent: '紧急'
};

export const priorityColors: Record<string, string> = {
  low: 'bg-gray-100 text-gray-800',
  medium: 'bg-blue-100 text-blue-800',
  high: 'bg-orange-100 text-orange-800',
  urgent: 'bg-red-100 text-red-800'
};

export const evidenceTypeLabels: Record<string, string> = {
  report: '报案材料',
  supplement: '补正附件',
  payout: '赔付材料'
};

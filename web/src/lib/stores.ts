import { writable } from 'svelte/store';
import type { User, WarningStats } from './types';
import { getCurrentUser, getWarningStats } from './utils/api';

function createUserStore() {
  const { subscribe, set, update } = writable<User | null>(null);

  return {
    subscribe,
    set,
    async load() {
      const userId = localStorage.getItem('user_id');
      if (!userId) {
        set(null);
        return null;
      }
      try {
        const res = await getCurrentUser();
        if (res.success && res.data) {
          set(res.data);
          return res.data;
        } else {
          localStorage.removeItem('user_id');
          localStorage.removeItem('user_name');
          localStorage.removeItem('user_role');
          set(null);
          return null;
        }
      } catch {
        set(null);
        return null;
      }
    },
    login(user: User) {
      localStorage.setItem('user_id', user.id);
      localStorage.setItem('user_name', user.name);
      localStorage.setItem('user_role', user.role);
      set(user);
    },
    logout() {
      localStorage.removeItem('user_id');
      localStorage.removeItem('user_name');
      localStorage.removeItem('user_role');
      set(null);
    }
  };
}

export const userStore = createUserStore();

function createWarningStore() {
  const { subscribe, set } = writable<WarningStats>({
    normal: 0,
    approaching: 0,
    overdue: 0
  });

  return {
    subscribe,
    async load() {
      try {
        const res = await getWarningStats();
        if (res.success && res.data) {
          set(res.data);
        }
      } catch {
        // ignore
      }
    },
    reset() {
      set({ normal: 0, approaching: 0, overdue: 0 });
    }
  };
}

export const warningStore = createWarningStore();

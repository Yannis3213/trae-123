import { writable } from 'svelte/store';
import { api } from './api';

function createUserStore() {
  const { subscribe, set, update } = writable(null);

  return {
    subscribe,
    set,
    async fetchCurrent() {
      try {
        const user = await api.get('/auth/me');
        set(user);
        return user;
      } catch (e) {
        set(null);
        return null;
      }
    },
    async login(username, password) {
      const res = await api.post('/auth/login', { username, password });
      set(res.user);
      return res.user;
    },
    async logout() {
      await api.post('/auth/logout');
      set(null);
    },
  };
}

export const user = createUserStore();

function createToastStore() {
  const { subscribe, update } = writable([]);
  let id = 0;

  return {
    subscribe,
    show(message, type = 'info') {
      const currentId = ++id;
      update(items => [...items, { id: currentId, message, type }]);
      setTimeout(() => {
        update(items => items.filter(i => i.id !== currentId));
      }, 3000);
    },
    success(message) { this.show(message, 'success'); },
    error(message) { this.show(message, 'error'); },
    warning(message) { this.show(message, 'warning'); },
    info(message) { this.show(message, 'info'); },
  };
}

export const toast = createToastStore();

function createFilterStore() {
  const { subscribe, set, update } = writable({
    status: '',
    keyword: '',
    supplier_name: '',
    settlement_type: '',
    is_overdue: '',
    page: 1,
    page_size: 20,
  });

  return {
    subscribe,
    set,
    update,
    reset() {
      set({
        status: '',
        keyword: '',
        supplier_name: '',
        settlement_type: '',
        is_overdue: '',
        page: 1,
        page_size: 20,
      });
    },
  };
}

export const filterStore = createFilterStore();

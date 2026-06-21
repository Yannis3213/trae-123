import { writable, derived } from 'svelte/store';
import type { CurrentUser, MetaInfo } from './types';

const storedUser = localStorage.getItem('hr_current_user');
const initialUser: CurrentUser | null = storedUser ? JSON.parse(storedUser) : null;

export const currentUser = writable<CurrentUser | null>(initialUser);

currentUser.subscribe((u) => {
  if (u) localStorage.setItem('hr_current_user', JSON.stringify(u));
  else localStorage.removeItem('hr_current_user');
});

export const metaInfo = writable<MetaInfo | null>(null);

export const isLoggedIn = derived(currentUser, ($u) => $u !== null);

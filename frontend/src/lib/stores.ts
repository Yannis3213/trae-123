import { writable, derived } from 'svelte/store';
import { browser } from '$app/environment';
import type { CurrentUser, MetaInfo } from './types';

let initialUser: CurrentUser | null = null;
if (browser) {
  const storedUser = localStorage.getItem('hr_current_user');
  initialUser = storedUser ? JSON.parse(storedUser) : null;
}

export const currentUser = writable<CurrentUser | null>(initialUser);

currentUser.subscribe((u) => {
  if (browser) {
    if (u) localStorage.setItem('hr_current_user', JSON.stringify(u));
    else localStorage.removeItem('hr_current_user');
  }
});

export const metaInfo = writable<MetaInfo | null>(null);

export const isLoggedIn = derived(currentUser, ($u) => $u !== null);

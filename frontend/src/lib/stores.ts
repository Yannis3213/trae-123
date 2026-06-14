import { writable } from 'svelte/store';
import type { LoginResponse, Role } from '$lib/types';

export const currentUser = writable<LoginResponse | null>(null);
export const currentRole = writable<Role>('rental_specialist');
export const currentUsername = writable<string>('');

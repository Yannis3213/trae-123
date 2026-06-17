import { writable } from 'svelte/store';
import { api } from '$lib/api/client.js';

function createAuth() {
	const userStr = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
	const tokenStr = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
	
	const initialUser = userStr ? JSON.parse(userStr) : null;
	const initialToken = tokenStr || null;
	
	const { subscribe, set, update } = writable({
		user: initialUser,
		token: initialToken,
		isAuthenticated: !!initialToken
	});

	return {
		subscribe,
		
		async login(username, password) {
			const data = await api.login(username, password);
			localStorage.setItem('token', data.token);
			localStorage.setItem('user', JSON.stringify(data.user));
			set({
				user: data.user,
				token: data.token,
				isAuthenticated: true
			});
			return data;
		},
		
		logout() {
			localStorage.removeItem('token');
			localStorage.removeItem('user');
			set({
				user: null,
				token: null,
				isAuthenticated: false
			});
		},
		
		async checkAuth() {
			try {
				const user = await api.getMe();
				return true;
			} catch (e) {
				this.logout();
				return false;
			}
		},
		
		getUser() {
			const userStr = localStorage.getItem('user');
			return userStr ? JSON.parse(userStr) : null;
		},
		
		getRole() {
			const user = this.getUser();
			return user ? user.role : null;
		}
	};
}

export const auth = createAuth();

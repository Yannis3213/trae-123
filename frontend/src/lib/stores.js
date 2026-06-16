import { writable } from 'svelte/store';

function createAuthStore() {
	const initialUser = typeof localStorage !== 'undefined'
		? JSON.parse(localStorage.getItem('current_user') || 'null')
		: null;

	const { subscribe, set, update } = writable({
		user: initialUser,
		isAuthenticated: !!initialUser,
		token: typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') || '' : ''
	});

	return {
		subscribe,
		login: (user, token) => {
			localStorage.setItem('current_user', JSON.stringify(user));
			localStorage.setItem('auth_token', token);
			set({ user, isAuthenticated: true, token });
		},
		logout: () => {
			localStorage.removeItem('current_user');
			localStorage.removeItem('auth_token');
			set({ user: null, isAuthenticated: false, token: '' });
		},
		setUser: (user) => update(state => ({ ...state, user }))
	};
}

function createConstantsStore() {
	const { subscribe, set } = writable({
		user_roles: [],
		form_statuses: [],
		warning_levels: [],
		business_types: [],
		evidence_types: []
	});

	return {
		subscribe,
		set
	};
}

export const auth = createAuthStore();
export const constants = createConstantsStore();

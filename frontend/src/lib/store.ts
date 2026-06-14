import { writable, derived, get } from 'svelte/store';
import { USERS } from './types';

export interface CurrentUser {
	id: string;
	name: string;
	role: string;
}

const ROLE_KEY = 'mp_current_role';
const USER_KEY = 'mp_current_user';

function storedRole(): string {
	if (typeof localStorage !== 'undefined') {
		return localStorage.getItem(ROLE_KEY) || 'registrant';
	}
	return 'registrant';
}

function storedUser(): CurrentUser {
	if (typeof localStorage !== 'undefined') {
		const raw = localStorage.getItem(USER_KEY);
		if (raw) {
			try { return JSON.parse(raw); } catch { /* ignore */ }
		}
	}
	return USERS.registrant[0];
}

export const currentRole = writable<string>(storedRole());
export const currentUser = writable<CurrentUser>(storedUser());

if (typeof localStorage !== 'undefined') {
	currentRole.subscribe((v) => localStorage.setItem(ROLE_KEY, v));
	currentUser.subscribe((v) => localStorage.setItem(USER_KEY, JSON.stringify(v)));
}

export function switchRole(role: string) {
	const users = USERS[role] || USERS.registrant;
	const user = users[0];
	currentRole.set(role);
	currentUser.set({ id: user.id, name: user.name, role: user.role });
}

export function switchUser(user: CurrentUser) {
	currentRole.set(user.role);
	currentUser.set(user);
}

export const moduleConfig = derived([currentRole], ([$role]) => {
	const configs = {
		registrant: {
			label: '媒介计划单登记',
			queueLabel: '我的待登记/补正队列',
			actions: ['submit', 'correct'],
			statusFilter: 'draft,pending_correction'
		},
		auditor: {
			label: '过程核验',
			queueLabel: '我的待核验队列',
			actions: ['audit', 'reject_to_correct'],
			statusFilter: 'under_review'
		},
		reviewer: {
			label: '复核归档',
			queueLabel: '我的待复核队列',
			actions: ['review', 'reject_to_audit'],
			statusFilter: 'under_review'
		}
	};
	return (configs as any)[$role] || configs.registrant;
});

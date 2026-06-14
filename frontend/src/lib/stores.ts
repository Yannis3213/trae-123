import { writable, derived } from 'svelte/store';
import { api } from './api';
import type { User, Role, Check, BatchResult, CheckStatus } from './types';

function createAuthStore() {
	const { subscribe, set, update } = writable<{
		user: User | null;
		token: string | null;
		loading: boolean;
	}>({
		user: null,
		token: null,
		loading: true
	});

	const ROLE_ACCOUNT_MAP: Record<Role, { username: string; password: string }> = {
		advisor: { username: 'advisor1', password: 'demo123' },
		compliance: { username: 'compliance1', password: 'demo123' },
		manager: { username: 'manager1', password: 'demo123' }
	};

	return {
		subscribe,
		async init() {
			const token = api.getToken();
			if (token) {
				try {
					const user = await api.auth.me();
					update(s => ({ ...s, user, token, loading: false }));
				} catch {
					api.removeToken();
					update(s => ({ ...s, user: null, token: null, loading: false }));
				}
			} else {
				update(s => ({ ...s, loading: false }));
			}
		},
		async login(username: string, password: string) {
			const res = await api.auth.login(username, password);
			api.setToken(res.token);
			update(s => ({ ...s, user: res.user, token: res.token }));
			checksStore.reset();
			batchStore.reset();
			return res.user;
		},
		logout() {
			api.removeToken();
			update(s => ({ ...s, user: null, token: null }));
			checksStore.reset();
			batchStore.reset();
		},
		async setRole(role: Role) {
			const account = ROLE_ACCOUNT_MAP[role];
			if (!account) return;
			const res = await api.auth.login(account.username, account.password);
			api.setToken(res.token);
			update(s => ({ ...s, user: res.user, token: res.token }));
			checksStore.reset();
			batchStore.reset();
		}
	};
}

export const authStore = createAuthStore();

export const isAuthenticated = derived(authStore, $auth => !!$auth.token);
export const currentUser = derived(authStore, $auth => $auth.user);
export const currentRole = derived(authStore, $auth => $auth.user?.role ?? null);

function createChecksStore() {
	const { subscribe, set, update } = writable<{
		checks: Check[];
		total: number;
		groups: { pending_correction: number; under_review: number; completed: number };
		loading: boolean;
		error: string | null;
		selectedIds: Set<string>;
		filters: {
			status?: CheckStatus;
			keyword?: string;
			startDate?: string;
			endDate?: string;
			page: number;
			size: number;
		};
	}>({
		checks: [],
		total: 0,
		groups: { pending_correction: 0, under_review: 0, completed: 0 },
		loading: false,
		error: null,
		selectedIds: new Set(),
		filters: { page: 1, size: 20 }
	});

	async function fetchChecks() {
		update(s => ({ ...s, loading: true, error: null }));
		try {
			const [listRes, groupsRes] = await Promise.all([
				api.checks.list({
					status: derived_store_filters().status,
					keyword: derived_store_filters().keyword,
					startDate: derived_store_filters().startDate,
					endDate: derived_store_filters().endDate,
					page: derived_store_filters().page,
					size: derived_store_filters().size
				}),
				api.checks.groups()
			]);
			const groups = listRes.groups || groupsRes;
			update(s => ({
				...s,
				checks: listRes.data,
				total: listRes.total,
				groups: {
					pending_correction: groups.pendingCorrection,
					under_review: groups.underReview,
					completed: groups.completed
				},
				loading: false
			}));
		} catch (e: unknown) {
			update(s => ({
				...s,
				error: e instanceof Error ? e.message : '加载失败',
				loading: false
			}));
		}
	}

	function derived_store_filters() {
		let current: { filters: { status?: CheckStatus; keyword?: string; startDate?: string; endDate?: string; page: number; size: number } } = {
			filters: { page: 1, size: 20 }
		};
		subscribe(s => { current = s; })();
		return current.filters;
	}

	return {
		subscribe,
		fetchChecks,
		setFilters(filters: Partial<{ status?: CheckStatus; keyword?: string; startDate?: string; endDate?: string; page: number; size: number }>) {
			update(s => ({ ...s, filters: { ...s.filters, ...filters }, selectedIds: new Set() }));
			fetchChecks();
		},
		toggleSelect(id: string) {
			update(s => {
				const next = new Set(s.selectedIds);
				if (next.has(id)) next.delete(id);
				else next.add(id);
				return { ...s, selectedIds: next };
			});
		},
		selectAll() {
			update(s => {
				const next = new Set(s.checks.map(c => c.id));
				return { ...s, selectedIds: next };
			});
		},
		clearSelection() {
			update(s => ({ ...s, selectedIds: new Set() }));
		},
		reset() {
			set({
				checks: [],
				total: 0,
				groups: { pending_correction: 0, under_review: 0, completed: 0 },
				loading: false,
				error: null,
				selectedIds: new Set(),
				filters: { page: 1, size: 20 }
			});
		}
	};
}

export const checksStore = createChecksStore();

export const selectedCount = derived(checksStore, $s => $s.selectedIds.size);

function createBatchStore() {
	const { subscribe, set, update } = writable<{
		result: BatchResult | null;
		loading: boolean;
		error: string | null;
	}>({
		result: null,
		loading: false,
		error: null
	});

	return {
		subscribe,
		setLoading(v: boolean) {
			update(s => ({ ...s, loading: v }));
		},
		setResult(r: BatchResult) {
			update(s => ({ ...s, result: r, loading: false, error: null }));
		},
		setError(e: string) {
			update(s => ({ ...s, error: e, loading: false }));
		},
		reset() {
			set({ result: null, loading: false, error: null });
		}
	};
}

export const batchStore = createBatchStore();

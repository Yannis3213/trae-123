import { browser } from '$app/environment';
import type { Check, ProcessingRecord, BatchResult, LedgerBatch, LedgerImportResponse, User } from './types';
import { toCheckDetail } from './types';

const TOKEN_KEY = 'auth_token';

function getToken(): string | null {
	if (!browser) return null;
	return localStorage.getItem(TOKEN_KEY);
}

function setToken(token: string): void {
	if (!browser) return;
	localStorage.setItem(TOKEN_KEY, token);
}

function removeToken(): void {
	if (!browser) return;
	localStorage.removeItem(TOKEN_KEY);
}

function toCamelCase(obj: any): any {
	if (obj === null || obj === undefined) return obj;
	if (Array.isArray(obj)) return obj.map(toCamelCase);
	if (typeof obj !== 'object') return obj;
	const result: any = {};
	for (const [key, value] of Object.entries(obj)) {
		const camelKey = key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
		result[camelKey] = toCamelCase(value);
	}
	return result;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
	const token = getToken();
	const headers: Record<string, string> = {
		'Content-Type': 'application/json',
		...(options.headers as Record<string, string> || {})
	};

	if (token) {
		headers['Authorization'] = `Bearer ${token}`;
	}

	const res = await fetch(`/api${path}`, {
		...options,
		headers
	});

	if (res.status === 401) {
		removeToken();
		if (browser) {
			window.location.href = '/';
		}
		throw new Error('未授权，请重新登录');
	}

	if (!res.ok) {
		const body = await res.json().catch(() => ({ message: '请求失败' }));
		throw new Error(body.message || `请求失败: ${res.status}`);
	}

	const raw = await res.json();
	return toCamelCase(raw) as T;
}

export const api = {
	setToken,
	removeToken,
	getToken,

	auth: {
		login(username: string, password: string) {
			return request<{ user: User & { token: string } }>('/auth/login', {
				method: 'POST',
				body: JSON.stringify({ username, password })
			});
		},
		me() {
			return request<User & { token: string }>('/auth/me');
		}
	},

	checks: {
		list(params?: { status?: string; role?: string; page?: number; size?: number; keyword?: string; startDate?: string; endDate?: string }) {
			const query = new URLSearchParams();
			if (params) {
				Object.entries(params).forEach(([k, v]) => {
					if (v !== undefined && v !== '') query.set(k, String(v));
				});
			}
			const qs = query.toString();
			return request<Check[]>(`/checks${qs ? '?' + qs : ''}`);
		},
		get(id: string) {
			return request<Check>(`/checks/${id}`);
		},
		getDetail(id: string) {
			return request<Check>(`/checks/${id}/detail`).then(raw => toCheckDetail(raw));
		},
		create(data: Partial<Check>) {
			return request<Check>('/checks', {
				method: 'POST',
				body: JSON.stringify(data)
			});
		},
		submit(id: string, version: number, data: { checkConclusion: string; supplementaryMaterials: string }) {
			return request<Check>(`/checks/${id}/submit`, {
				method: 'PATCH',
				body: JSON.stringify({ version, check_conclusion: data.checkConclusion, supplementary_materials: data.supplementaryMaterials })
			});
		},
		review(id: string, version: number, data: { opinion: string; passed: boolean }) {
			return request<Check>(`/checks/${id}/review`, {
				method: 'PATCH',
				body: JSON.stringify({ version, review_opinion: data.opinion, passed: data.passed })
			});
		},
		confirm(id: string, version: number, data: { opinion: string; passed: boolean }) {
			return request<Check>(`/checks/${id}/confirm`, {
				method: 'PATCH',
				body: JSON.stringify({ version, confirm_opinion: data.opinion, passed: data.passed })
			});
		},
		returnCheck(id: string, version: number, data: { reason: string }) {
			return request<Check>(`/checks/${id}/return`, {
				method: 'PATCH',
				body: JSON.stringify({ version, remark: data.reason })
			});
		},
		groups() {
			return request<{ pending_correction: number; under_review: number; completed: number }>('/checks/groups');
		},
		records(id: string) {
			return request<ProcessingRecord[]>(`/audit/records/${id}`);
		}
	},

	batch: {
		submit(items: Array<{ checkId: string; version: number; checkConclusion: string; supplementaryMaterials?: string }>) {
			return request<BatchResult>('/batch/submit', {
				method: 'POST',
				body: JSON.stringify({ items: items.map(i => ({
					check_id: i.checkId,
					version: i.version,
					check_conclusion: i.checkConclusion,
					supplementary_materials: i.supplementaryMaterials
				})) })
			});
		},
		review(items: Array<{ checkId: string; version: number; reviewOpinion: string; pass: boolean }>) {
			return request<BatchResult>('/batch/review', {
				method: 'POST',
				body: JSON.stringify({ items: items.map(i => ({
					check_id: i.checkId,
					version: i.version,
					review_opinion: i.reviewOpinion,
					pass: i.pass
				})) })
			});
		},
		confirm(items: Array<{ checkId: string; version: number; confirmOpinion: string; pass: boolean }>) {
			return request<BatchResult>('/batch/confirm', {
				method: 'POST',
				body: JSON.stringify({ items: items.map(i => ({
					check_id: i.checkId,
					version: i.version,
					confirm_opinion: i.confirmOpinion,
					pass: i.pass
				})) })
			});
		}
	},

	attachments: {
		upload(formData: FormData) {
			const token = getToken();
			const headers: Record<string, string> = {};
			if (token) headers['Authorization'] = `Bearer ${token}`;
			return fetch('/api/attachments', {
				method: 'POST',
				headers,
				body: formData
			}).then(res => {
				if (!res.ok) throw new Error('上传失败');
				return res.json().then(toCamelCase) as Promise<import('./types').Attachment>;
			});
		},
		delete(id: string) {
			return request<void>(`/attachments/${id}`, { method: 'DELETE' });
		}
	},

	ledger: {
		import(data: { batchNo: string; source: string; records: Array<{ checkId: string; offlineData: string; differenceNote?: string }> }) {
			return request<LedgerImportResponse>('/ledger/import', {
				method: 'POST',
				body: JSON.stringify({
					batch_no: data.batchNo,
					source: data.source,
					records: data.records.map(r => ({
						check_id: r.checkId,
						offline_data: r.offlineData,
						difference_note: r.differenceNote
					}))
				})
			});
		},
		batches() {
			return request<LedgerBatch[]>('/ledger/batches');
		},
		batchDetail(id: string) {
			return request<LedgerBatch>(`/ledger/batches/${id}`);
		},
		batchMappings(batchId: string) {
			return request<import('./types').LedgerMapping[]>(`/ledger/batches/${batchId}/mappings`);
		},
		backfill(batchNo: string, records: Array<{ checkId: string; offlineData: string }>) {
			return request<BatchResult>('/ledger/backfill', {
				method: 'POST',
				body: JSON.stringify({
					batch_no: batchNo,
					records: records.map(r => ({
						check_id: r.checkId,
						offline_data: r.offlineData
					}))
				})
			});
		}
	}
};

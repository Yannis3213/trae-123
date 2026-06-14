import type { ApiResponse } from './types';

const BASE_URL = '/api';

async function request<T>(
	url: string,
	method: string = 'GET',
	body?: unknown,
	params?: Record<string, unknown>
): Promise<ApiResponse<T>> {
	let fullUrl = BASE_URL + url;

	if (params && Object.keys(params).length > 0) {
		const qs = new URLSearchParams();
		for (const [k, v] of Object.entries(params)) {
			if (v !== undefined && v !== null && v !== '') {
				qs.append(k, String(v));
			}
		}
		const query = qs.toString();
		if (query) fullUrl += '?' + query;
	}

	const headers: Record<string, string> = {
		'Accept': 'application/json'
	};

	let fetchBody: BodyInit | undefined;
	if (body !== undefined) {
		headers['Content-Type'] = 'application/json';
		fetchBody = JSON.stringify(body);
	}

	try {
		const res = await fetch(fullUrl, {
			method,
			headers,
			body: fetchBody
		});

		const text = await res.text();
		let data: ApiResponse<T>;
		try {
			data = JSON.parse(text) as ApiResponse<T>;
		} catch {
			data = {
				success: false,
				message: text || `HTTP ${res.status} ${res.statusText}`,
				data: null,
				error_type: 'unknown'
			};
		}

		if (!res.ok && !data.message) {
			data.message = `HTTP ${res.status} ${res.statusText}`;
		}
		return data;
	} catch (err) {
		return {
			success: false,
			message: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
			data: null,
			error_type: 'network'
		};
	}
}

export const api = {
	health: () => request<{ status: string; time: string }>('/health'),

	listMediaPlans: (params: {
		status?: string;
		role?: string;
		user_id?: string;
		keyword?: string;
		client_name?: string;
		page?: number;
		page_size?: number;
	}) => request<any>('/media-plans', 'GET', undefined, params),

	getMediaPlan: (id: string) => request<any>(`/media-plans/${id}`),

	createMediaPlan: (data: any) => request<any>('/media-plans', 'POST', data),

	updateMediaPlan: (id: string, data: any) => request<any>(`/media-plans/${id}`, 'PUT', data),

	processMediaPlan: (id: string, data: any) => request<any>(`/media-plans/${id}/process`, 'POST', data),

	getAuditTrail: (id: string) => request<any>(`/media-plans/${id}/audit`),

	batchImport: (data: any) => request<any>('/media-plans/batch/import', 'POST', data),

	batchProcess: (data: any) => request<any>('/media-plans/batch/process', 'POST', data),

	getBatchResult: (batchId: string) => request<any>(`/media-plans/batch/${batchId}`),

	getAttachment: (id: string) => request<any>(`/attachments/${id}`)
};

export default api;

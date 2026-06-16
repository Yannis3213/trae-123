export const API_BASE_URL = 'http://localhost:8010/api';

export async function apiRequest(endpoint, options = {}) {
	const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

	const headers = {
		'Content-Type': 'application/json',
		...options.headers
	};

	const authToken = localStorage.getItem('auth_token');
	if (authToken) {
		headers['Authorization'] = `Bearer ${authToken}`;
	}

	const response = await fetch(url, {
		...options,
		headers,
		credentials: 'include'
	});

	const data = await response.json().catch(() => ({}));

	if (!response.ok) {
		throw new Error(data.message || `请求失败: ${response.status}`);
	}

	return data;
}

export const api = {
	login: (username, password) =>
		apiRequest('/auth/login', {
			method: 'POST',
			body: JSON.stringify({ username, password })
		}),

	logout: () => apiRequest('/auth/logout', { method: 'POST' }),

	getCurrentUser: () => apiRequest('/auth/me'),

	getForms: (params = {}) => {
		const query = new URLSearchParams(params).toString();
		return apiRequest(`/forms?${query}`);
	},

	getForm: (id) => apiRequest(`/forms/${id}`),

	createForm: (data) =>
		apiRequest('/forms', {
			method: 'POST',
			body: JSON.stringify(data)
		}),

	updateForm: (id, data) =>
		apiRequest(`/forms/${id}`, {
			method: 'PUT',
			body: JSON.stringify(data)
		}),

	updateFormStatus: (id, data) =>
		apiRequest(`/forms/${id}/status`, {
			method: 'POST',
			body: JSON.stringify(data)
		}),

	addEvidence: (formId, data) =>
		apiRequest(`/forms/${formId}/evidences`, {
			method: 'POST',
			body: JSON.stringify(data)
		}),

	updateEvidence: (id, data) =>
		apiRequest(`/evidences/${id}`, {
			method: 'PUT',
			body: JSON.stringify(data)
		}),

	getFormRecords: (id) => apiRequest(`/forms/${id}/records`),

	getMonthlyQueue: (params = {}) => {
		const query = new URLSearchParams(params).toString();
		return apiRequest(`/queue/monthly?${query}`);
	},

	getConstants: () => apiRequest('/constants')
};

export const statusColors = {
	pending_assignment: 'bg-yellow-100 text-yellow-800 border-yellow-300',
	processing: 'bg-blue-100 text-blue-800 border-blue-300',
	pending_review: 'bg-purple-100 text-purple-800 border-purple-300',
	returned_for_correction: 'bg-orange-100 text-orange-800 border-orange-300',
	missing_materials: 'bg-red-100 text-red-800 border-red-300',
	timeout: 'bg-red-100 text-red-800 border-red-500',
	status_conflict: 'bg-pink-100 text-pink-800 border-pink-300',
	closed: 'bg-green-100 text-green-800 border-green-300'
};

export const warningColors = {
	normal: 'bg-gray-100 text-gray-800',
	attention: 'bg-yellow-100 text-yellow-800',
	warning: 'bg-orange-100 text-orange-800',
	critical: 'bg-red-100 text-red-800'
};

export const rolePermissions = {
	dispatcher: {
		canCreate: true,
		canCorrect: true,
		canProcess: false,
		canReview: false,
		canSupervise: false
	},
	registrar: {
		canCreate: true,
		canCorrect: true,
		canProcess: false,
		canReview: false,
		canSupervise: false
	},
	officer: {
		canCreate: false,
		canCorrect: false,
		canProcess: true,
		canReview: false,
		canSupervise: false
	},
	reviewer: {
		canCreate: false,
		canCorrect: false,
		canProcess: true,
		canReview: true,
		canSupervise: false
	},
	supervisor: {
		canCreate: false,
		canCorrect: false,
		canProcess: false,
		canReview: false,
		canSupervise: true
	}
};

export const statusFlowMap = {
	pending_assignment: ['processing'],
	processing: ['pending_review', 'returned_for_correction', 'missing_materials', 'timeout', 'status_conflict'],
	pending_review: ['closed', 'returned_for_correction', 'missing_materials', 'timeout', 'status_conflict'],
	returned_for_correction: ['processing'],
	missing_materials: ['processing'],
	timeout: ['processing'],
	status_conflict: ['processing', 'closed'],
	closed: []
};

export const statusRequiresException = {
	returned_for_correction: true,
	missing_materials: true,
	timeout: true,
	status_conflict: true
};

export const statusExceptionHints = {
	returned_for_correction: '请填写退回补正的具体原因和需要补充的材料',
	missing_materials: '请详细描述缺少哪些材料，便于登记员补充',
	timeout: '请填写超时的原因和处理说明',
	status_conflict: '请描述状态冲突的具体情况，如编号重复、信息不一致等'
};

export function formatDate(dateStr) {
	if (!dateStr) return '-';
	const date = new Date(dateStr);
	return date.toLocaleString('zh-CN', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});
}

export function formatDateOnly(dateStr) {
	if (!dateStr) return '-';
	const date = new Date(dateStr);
	return date.toLocaleDateString('zh-CN', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	});
}

export function maskIdCard(idCard) {
	if (!idCard || idCard.length < 8) return idCard;
	return idCard.substring(0, 6) + '********' + idCard.substring(14);
}

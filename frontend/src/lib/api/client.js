const API_BASE = '/api';

async function request(path, options = {}) {
	const token = localStorage.getItem('token');
	
	const headers = {
		'Content-Type': 'application/json',
		...options.headers
	};
	
	if (token) {
		headers['Authorization'] = `Bearer ${token}`;
	}
	
	const response = await fetch(`${API_BASE}${path}`, {
		...options,
		headers
	});
	
	if (response.status === 401) {
		localStorage.removeItem('token');
		localStorage.removeItem('user');
		window.location.href = '/login';
		throw new Error('未授权');
	}
	
	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		throw new Error(data.error || '请求失败');
	}
	
	return response.json();
}

export const api = {
	login: (username, password) => 
		request('/login', {
			method: 'POST',
			body: JSON.stringify({ username, password })
		}),
	
	getMe: () => request('/me'),
	
	getRegistrations: (params = {}) => {
		const query = new URLSearchParams(params).toString();
		return request(`/registrations${query ? '?' + query : ''}`);
	},
	
	getRegistrationsByLine: (line, urgency = '') => {
		const query = urgency ? `?urgency=${urgency}` : '';
		return request(`/registrations/line/${line}${query}`);
	},
	
	getRegistration: (id) => request(`/registrations/${id}`),
	
	createRegistration: (data) => 
		request('/registrations', {
			method: 'POST',
			body: JSON.stringify(data)
		}),
	
	updateRegistration: (id, data) =>
		request(`/registrations/${id}`, {
			method: 'PUT',
			body: JSON.stringify(data)
		}),
	
	deleteRegistration: (id) =>
		request(`/registrations/${id}`, {
			method: 'DELETE'
		}),
	
	batchUpdate: (ids, action, remark = '', evidenceFiles = [], exceptionReason = '') =>
		request('/registrations/batch-update', {
			method: 'POST',
			body: JSON.stringify({ ids, action, remark, evidence_files: evidenceFiles, exception_reason: exceptionReason })
		}),
	
	getStatistics: () => request('/statistics'),
	
	getAuditLogs: (registrationId = '') => {
		const query = registrationId ? `?registration_id=${registrationId}` : '';
		return request(`/audit-logs${query}`);
	},

	getEvidenceFiles: (registrationId = '', type = '') => {
		let query = [];
		if (type) query.push(`type=${type}`);
		const queryStr = query.length ? '?' + query.join('&') : '';
		const path = registrationId ? `/evidence-files/registration/${registrationId}` : '/evidence-files';
		return request(`${path}${queryStr}`);
	},

	getBatchOperations: (action = '') => {
		const query = action ? `?action=${action}` : '';
		return request(`/batch-operations${query}`);
	},

	getBatchResults: (batchId = '', registrationId = '') => {
		let query = [];
		if (registrationId) query.push(`registration_id=${registrationId}`);
		const queryStr = query.length ? '?' + query.join('&') : '';
		const path = batchId ? `/batch-results/operation/${batchId}` : '/batch-results';
		return request(`${path}${queryStr}`);
	}
};

export const roleLabels = {
	registration_clerk: '赛事报名登记员',
	audit_supervisor: '赛事报名审核主管',
	venue_reviewer: '体育场馆复核负责人'
};

export const statusLabels = {
	pending_dispatch: '待派发',
	processing: '处理中',
	closed: '已关闭'
};

export const lineLabels = {
	registration: '赛事报名单登记',
	verification: '过程核验',
	archiving: '复核归档'
};

export const urgencyLabels = {
	normal: '正常',
	approaching: '临期',
	overdue: '逾期'
};

export const actionLabels = {
	'创建报名单': '创建报名单',
	'dispatch': '派发',
	'verify_team': '队伍审核通过',
	'verify_schedule': '赛程发布',
	'request_correction': '发起补正',
	'resolve_correction': '处理补正',
	'submit_for_review': '提交复核',
	'archive': '归档',
	'dispatch(批量)': '批量派发',
	'archive(批量)': '批量归档'
};

export const evidenceTypeLabels = {
	registration: '报名材料',
	team_audit: '队伍审核',
	schedule: '赛程发布',
	correction: '补正材料',
	other: '其他材料'
};

export const batchStatusLabels = {
	pending: '待处理',
	processing: '处理中',
	success: '成功',
	partial: '部分成功',
	failed: '失败',
	skipped: '已跳过'
};

import type { LoginRequest, LoginResponse, RentBillCreate, RentBill, RentBillListItem, ProcessAction, BatchProcessRequest, BatchProcessResponse, BillStats, AttachmentCreate, AuditNoteCreate } from '$lib/types';
import { currentUsername, currentRole } from '$lib/stores';

let _username = '';
let _role = '';

currentUsername.subscribe(v => _username = v);
currentRole.subscribe(v => _role = v);

function headers(): Record<string, string> {
	return {
		'Content-Type': 'application/json',
		'X-Current-User': _username,
		'X-Current-Role': _role
	};
}

export async function apiLogin(data: LoginRequest): Promise<LoginResponse> {
	const res = await fetch('/api/login', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(data)
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '登录失败');
	}
	return res.json();
}

export async function fetchBills(params?: Record<string, string>): Promise<RentBillListItem[]> {
	const qs = params ? '?' + new URLSearchParams(params).toString() : '';
	const res = await fetch(`/api/bills${qs}`, { headers: headers() });
	if (!res.ok) throw new Error('获取账单列表失败');
	return res.json();
}

export async function fetchBill(id: number): Promise<RentBill> {
	const res = await fetch(`/api/bills/${id}`, { headers: headers() });
	if (!res.ok) throw new Error('获取账单详情失败');
	return res.json();
}

export async function fetchStats(): Promise<BillStats> {
	const res = await fetch('/api/bills/stats', { headers: headers() });
	if (!res.ok) throw new Error('获取统计失败');
	return res.json();
}

export async function createBill(data: RentBillCreate): Promise<RentBill> {
	const res = await fetch('/api/bills', {
		method: 'POST',
		headers: headers(),
		body: JSON.stringify(data)
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '创建账单失败');
	}
	return res.json();
}

export async function processBill(billId: number, data: ProcessAction): Promise<RentBill> {
	const res = await fetch(`/api/bills/${billId}/process`, {
		method: 'POST',
		headers: headers(),
		body: JSON.stringify(data)
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '处理账单失败');
	}
	return res.json();
}

export async function batchProcess(data: BatchProcessRequest): Promise<BatchProcessResponse> {
	const res = await fetch('/api/bills/batch-process', {
		method: 'POST',
		headers: headers(),
		body: JSON.stringify(data)
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '批量处理失败');
	}
	return res.json();
}

export async function addAttachment(billId: number, data: AttachmentCreate) {
	const res = await fetch(`/api/bills/${billId}/attachments`, {
		method: 'POST',
		headers: headers(),
		body: JSON.stringify(data)
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '添加附件失败');
	}
	return res.json();
}

export async function addAuditNote(billId: number, data: AuditNoteCreate) {
	const res = await fetch(`/api/bills/${billId}/audit-notes`, {
		method: 'POST',
		headers: headers(),
		body: JSON.stringify(data)
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '添加审计备注失败');
	}
	return res.json();
}

export async function overduePush(billId: number) {
	const res = await fetch(`/api/bills/${billId}/overdue-push`, {
		method: 'PUT',
		headers: headers()
	});
	if (!res.ok) {
		const err = await res.json();
		throw new Error(err.detail || '逾期推进失败');
	}
	return res.json();
}

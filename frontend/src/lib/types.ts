export interface MediaPlan {
	id: string;
	plan_no: string;
	client_name: string;
	brand_name: string;
	campaign_name: string;
	media_channels: string;
	budget: number;
	plan_date: string;
	status: string;
	version: number;
	current_handler: string;
	current_handler_role: string;
	registrant_id: string;
	registrant_name: string;
	auditor_id?: string | null;
	auditor_name?: string | null;
	reviewer_id?: string | null;
	reviewer_name?: string | null;
	correction_reason?: string | null;
	reject_opinion?: string | null;
	evidence_required: boolean;
	time_limit?: string | null;
	remark?: string | null;
	created_at: string;
	updated_at: string;
}

export interface ProcessingRecord {
	id: string;
	plan_id: string;
	action: string;
	action_display: string;
	operator_id: string;
	operator_name: string;
	operator_role: string;
	from_status: string;
	to_status: string;
	version: number;
	correction_reason?: string | null;
	reject_opinion?: string | null;
	remark?: string | null;
	processed_at: string;
}

export interface AuditNote {
	id: string;
	plan_id: string;
	operator_id: string;
	operator_name: string;
	operator_role: string;
	note_type: string;
	content: string;
	exception_type?: string | null;
	created_at: string;
}

export interface Attachment {
	id: string;
	plan_id: string;
	file_name: string;
	file_type: string;
	file_size: number;
	evidence_description?: string | null;
	uploaded_by: string;
	uploaded_at: string;
}

export interface ExceptionRecord {
	id: string;
	plan_id?: string | null;
	batch_id?: string | null;
	exception_type: string;
	exception_type_display: string;
	description: string;
	operator_id: string;
	operator_name: string;
	resolved: boolean;
	created_at: string;
	resolved_at?: string | null;
}

export interface Statistics {
	total: number;
	draft: number;
	pending_correction: number;
	under_review: number;
	completed: number;
	overdue: number;
	my_queue: number;
}

export interface PaginatedResult<T> {
	items: T[];
	total: number;
	page: number;
	page_size: number;
	total_pages: number;
	statistics: Statistics;
}

export interface ApiResponse<T> {
	success: boolean;
	message: string;
	data?: T | null;
	error_type?: string | null;
}

export const STATUS_MAP: Record<string, string> = {
	draft: '草稿',
	pending_correction: '待补正',
	under_review: '复核中',
	completed: '办结',
	rejected: '已退回',
	overdue: '已逾期'
};

export const STATUS_COLORS: Record<string, string> = {
	draft: '#6b7280',
	pending_correction: '#f59e0b',
	under_review: '#3b82f6',
	completed: '#10b981',
	rejected: '#ef4444',
	overdue: '#dc2626'
};

export const ROLE_MAP: Record<string, string> = {
	registrant: '媒介计划登记员',
	auditor: '媒介计划审核主管',
	reviewer: '广告代理公司复核负责人'
};

export const ROLE_SHORT: Record<string, string> = {
	registrant: '登记员',
	auditor: '审核主管',
	reviewer: '复核负责人'
};

export const EXCEPTION_TYPE_MAP: Record<string, string> = {
	material: '材料问题',
	permission: '权限问题',
	time_limit: '时限问题',
	status: '状态问题',
	version: '版本问题',
	duplicate: '重复提交',
	validation: '参数校验',
	database: '系统错误',
	not_found: '资源不存在'
};

export const USERS: Record<string, { id: string; name: string; role: string }[]> = {
	registrant: [
		{ id: 'reg001', name: '张三', role: 'registrant' },
		{ id: 'reg002', name: '赵六', role: 'registrant' }
	],
	auditor: [
		{ id: 'aud001', name: '李四', role: 'auditor' },
		{ id: 'aud002', name: '孙七', role: 'auditor' }
	],
	reviewer: [
		{ id: 'rev001', name: '王五', role: 'reviewer' },
		{ id: 'rev002', name: '周八', role: 'reviewer' }
	]
};

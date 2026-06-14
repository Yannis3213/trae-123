export type Role = 'advisor' | 'compliance' | 'manager';

export type CheckStatus = 'pending_correction' | 'under_review' | 'completed';

export interface User {
	id: string;
	username: string;
	name: string;
	role: Role;
}

export interface Check {
	id: string;
	abnormalTradeId: string;
	abnormalType: string;
	customerName: string;
	customerCode: string;
	tradeDetail: string;
	tradeTime: string;
	abnormalAmount: number;
	status: CheckStatus;
	currentHandlerId: string;
	currentHandlerRole: Role;
	version: number;
	deadline: string;
	checkConclusion: string | null;
	supplementaryMaterials: string | null;
	submittedAt: string | null;
	submittedBy: string | null;
	reviewOpinion: string | null;
	reviewPassed: number | null;
	reviewedAt: string | null;
	reviewedBy: string | null;
	confirmOpinion: string | null;
	confirmPassed: number | null;
	confirmedAt: string | null;
	confirmedBy: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface RegistrationForm {
	checkConclusion: string;
	supplementaryMaterials: string;
	submittedAt: string | null;
	submittedBy: string | null;
}

export interface ReviewForm {
	reviewOpinion: string;
	passed: boolean | null;
	reviewedAt: string | null;
	reviewedBy: string | null;
}

export interface ConfirmForm {
	confirmOpinion: string;
	passed: boolean | null;
	confirmedAt: string | null;
	confirmedBy: string | null;
}

export interface Attachment {
	id: string;
	checkId: string;
	fileName: string;
	fileType: string;
	fileSize: number;
	category: 'abnormal_material' | 'registration_evidence' | 'review_evidence' | 'confirm_evidence';
	uploadedBy: string;
	uploadedAt: string;
}

export interface ProcessingRecord {
	id: string;
	checkId: string;
	action: 'create' | 'submit' | 'review_pass' | 'review_reject' | 'confirm_pass' | 'confirm_reject' | 'return' | 'abnormal_stop';
	operatorId: string;
	operatorRole: Role;
	remark: string;
	createdAt: string;
}

export interface AbnormalReason {
	id: string;
	checkId: string;
	reason: string;
	category: 'missing_material' | 'timeout' | 'missing_evidence' | 'status_conflict' | 'version_conflict';
	createdAt: string;
}

export interface CheckDetail extends Check {
	registrationForm: RegistrationForm | null;
	reviewForm: ReviewForm | null;
	confirmForm: ConfirmForm | null;
	attachments: Attachment[];
	records: ProcessingRecord[];
	abnormalReasons: AbnormalReason[];
}

export function toCheckDetail(raw: Check): CheckDetail {
	return {
		...raw,
		registrationForm: raw.checkConclusion ? {
			checkConclusion: raw.checkConclusion,
			supplementaryMaterials: raw.supplementaryMaterials || '',
			submittedAt: raw.submittedAt,
			submittedBy: raw.submittedBy,
		} : null,
		reviewForm: raw.reviewOpinion ? {
			reviewOpinion: raw.reviewOpinion,
			passed: raw.reviewPassed === 1 ? true : raw.reviewPassed === 0 ? false : null,
			reviewedAt: raw.reviewedAt,
			reviewedBy: raw.reviewedBy,
		} : null,
		confirmForm: raw.confirmOpinion ? {
			confirmOpinion: raw.confirmOpinion,
			passed: raw.confirmPassed === 1 ? true : raw.confirmPassed === 0 ? false : null,
			confirmedAt: raw.confirmedAt,
			confirmedBy: raw.confirmedBy,
		} : null,
		attachments: (raw as any).attachments || [],
		records: (raw as any).records || [],
		abnormalReasons: (raw as any).abnormalReasons || [],
	};
}

export type AbnormalReasonCategory = 'missing_material' | 'timeout' | 'missing_evidence' | 'status_conflict' | 'version_conflict' | 'wrong_role' | 'wrong_handler';

export interface BatchResultItem {
	checkId: string;
	reason?: string;
	category?: AbnormalReasonCategory;
}

export interface BatchResult {
	total: number;
	success: number;
	failed: number;
	errors: BatchResultItem[];
}

export interface LedgerBatch {
	id: string;
	batchNo: string;
	source: string;
	importedAt: string;
	recordCount: number;
	conflictCount: number;
	differenceCount: number;
}

export interface LedgerDifference {
	field: string;
	onlineValue: string;
	offlineValue: string;
}

export interface LedgerConflict {
	type: 'duplicate_backfill' | 'online_offline_conflict' | 'overwrite_request';
	description: string;
	checkId: string;
}

export interface LedgerBatchDetail extends LedgerBatch {
	mappings: LedgerMapping[];
}

export interface LedgerMapping {
	id: string;
	checkId: string;
	batchId: string;
	offlineData: string;
	differenceNote: string | null;
}

export interface LedgerImportResponse {
	batch: LedgerBatch;
	conflicts: string[];
	differences: string[];
}

export interface CheckListResponse {
	checks: Check[];
	total: number;
	groups: {
		pending_correction: number;
		under_review: number;
		completed: number;
	};
}

export interface LoginResponse {
	token: string;
	user: User;
}

export const ROLE_LABELS: Record<Role, string> = {
	advisor: '理财顾问',
	compliance: '合规专员',
	manager: '营业部经理'
};

export const STATUS_LABELS: Record<CheckStatus, string> = {
	pending_correction: '待补正',
	under_review: '复核中',
	completed: '办结'
};

export const ACTION_LABELS: Record<ProcessingRecord['action'], string> = {
	create: '创建',
	submit: '提交',
	review_pass: '复核通过',
	review_reject: '复核退回',
	confirm_pass: '确认通过',
	confirm_reject: '确认退回',
	return: '退回补正',
	abnormal_stop: '异常中止'
};

export const ATTACHMENT_CATEGORY_LABELS: Record<Attachment['category'], string> = {
	abnormal_material: '异常交易材料',
	registration_evidence: '核查登记证据',
	review_evidence: '复核证据',
	confirm_evidence: '确认证据'
};

export const ABNORMAL_CATEGORY_LABELS: Record<AbnormalReason['category'], string> = {
	missing_material: '缺少材料',
	timeout: '超时',
	missing_evidence: '缺少证据',
	status_conflict: '状态冲突',
	version_conflict: '版本冲突',
	wrong_role: '越权操作',
	wrong_handler: '非当前处理人'
};

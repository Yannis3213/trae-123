export type BillStatus = 'pending_correction' | 'processing' | 'under_review' | 'completed' | 'rejected';
export type DueStatus = 'normal' | 'approaching' | 'overdue';
export type BillType = 'rent' | 'utility' | 'penalty' | 'other';
export type Role = 'rental_specialist' | 'maintenance_coordinator' | 'store_manager';

export interface LoginRequest {
	username: string;
	password: string;
}

export interface LoginResponse {
	username: string;
	display_name: string;
	role: Role;
}

export interface Attachment {
	id: number;
	bill_id: number;
	filename: string;
	file_type: string;
	evidence_type: string | null;
	uploaded_by: string | null;
	uploaded_at: string;
}

export interface ProcessingRecord {
	id: number;
	bill_id: number;
	handler_name: string;
	handler_role: Role;
	action: string;
	from_status: BillStatus | null;
	to_status: BillStatus | null;
	remark: string | null;
	anomaly_reason: string | null;
	version_at_action: number;
	node_deadline: string | null;
	created_at: string;
}

export interface AuditNote {
	id: number;
	bill_id: number;
	author_name: string;
	author_role: Role;
	content: string;
	created_at: string;
}

export interface RentBill {
	id: number;
	bill_no: string;
	tenant_name: string;
	room_no: string;
	bill_type: BillType;
	amount: number;
	period_start: string;
	period_end: string;
	due_date: string;
	status: BillStatus;
	due_status: DueStatus;
	current_handler: string | null;
	current_handler_role: Role | null;
	version: number;
	evidence_contract: boolean;
	evidence_payment: boolean;
	evidence_receipt: boolean;
	evidence_identity: boolean;
	anomaly_reason: string | null;
	node_deadline: string | null;
	entered_status_at: string;
	timeout_responsible: string | null;
	created_at: string;
	updated_at: string;
	attachments?: Attachment[];
	processing_records?: ProcessingRecord[];
	audit_notes?: AuditNote[];
}

export interface RentBillListItem {
	id: number;
	bill_no: string;
	tenant_name: string;
	room_no: string;
	bill_type: BillType;
	amount: number;
	period_start: string;
	period_end: string;
	due_date: string;
	status: BillStatus;
	due_status: DueStatus;
	current_handler: string | null;
	current_handler_role: Role | null;
	version: number;
	anomaly_reason: string | null;
	node_deadline: string | null;
	entered_status_at: string;
	timeout_responsible: string | null;
	created_at: string;
	updated_at: string;
}

export interface ProcessAction {
	bill_id: number;
	action: string;
	to_status: BillStatus;
	remark?: string | null;
	anomaly_reason?: string | null;
	version: number;
	evidence_contract?: boolean | null;
	evidence_payment?: boolean | null;
	evidence_receipt?: boolean | null;
	evidence_identity?: boolean | null;
}

export interface BatchProcessResultItem {
	bill_id: number;
	bill_no: string;
	success: boolean;
	reason?: string | null;
	new_status?: BillStatus | null;
	new_version?: number | null;
}

export interface BatchProcessResponse {
	total: number;
	success_count: number;
	fail_count: number;
	results: BatchProcessResultItem[];
}

export interface BillStats {
	total: number;
	pending_correction: number;
	processing: number;
	under_review: number;
	completed: number;
	rejected: number;
	normal: number;
	approaching: number;
	overdue: number;
}

export interface RentBillCreate {
	tenant_name: string;
	room_no: string;
	bill_type: BillType;
	amount: number;
	period_start: string;
	period_end: string;
	due_date: string;
	evidence_contract?: boolean;
	evidence_payment?: boolean;
	evidence_receipt?: boolean;
	evidence_identity?: boolean;
}

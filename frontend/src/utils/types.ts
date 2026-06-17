export interface User {
  id: string;
  username: string;
  role: UserRole;
  display_name: string;
}

export type UserRole = 'check_in_agent' | 'baggage_supervisor' | 'station_manager';

export type OrderStatus = 'pending_verification' | 'verification_failed' | 'verification_completed';

export type ServiceType = 'special_passenger' | 'service_reservation' | 'arrival_transfer';

export type Priority = 'high' | 'medium' | 'low';

export type ActionPhase = 'correction' | 'processing' | 'review' | 'reject';

export interface SpecialServiceOrder {
  id: string;
  order_no: string;
  passenger_name: string;
  passenger_id: string;
  flight_no: string;
  flight_date: string;
  service_type: ServiceType;
  priority: Priority;
  deadline: string;
  status: OrderStatus;
  current_handler: string;
  current_handler_role: string;
  responsible_person: string;
  abnormal_tags: string[];
  import_source: string;
  online_data: Record<string, any>;
  import_data: Record<string, any>;
  difference_fields: string[];
  result: string | null;
  reject_reason: string | null;
  audit_remark: string | null;
  last_action_phase: string | null;
  last_action_by: string | null;
  last_action_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OrderAttachment {
  id: string;
  order_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface AuditLog {
  id: string;
  order_id: string;
  operator: string;
  operator_role: string;
  operator_id: string;
  action: string;
  action_phase: string | null;
  old_status: string | null;
  new_status: string | null;
  old_handler: string | null;
  new_handler: string | null;
  remark: string | null;
  reject_reason: string | null;
  process_result: string | null;
  difference_fields_snapshot: { difference_fields?: string[]; [key: string]: any } | string[] | string | null;
  created_at: string;
}

export interface BatchResultItem {
  order_id: string;
  order_no: string;
  status: string;
  message: string;
  reject_reason: string | null;
  process_result: string | null;
  difference_fields: string[];
  operator: string;
  operator_role: string;
  action_phase: string;
}

export interface BatchResult {
  batch_id: string;
  batch_no: string;
  total: number;
  success: number;
  failed: number;
  operator: string;
  operator_role: string;
  action_phase: string;
  created_at: string;
  items: BatchResultItem[];
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface OrderListResponse {
  list: SpecialServiceOrder[];
  total: number;
  page: number;
  page_size: number;
}

export interface Statistics {
  total: number;
  pending: number;
  failed: number;
  completed: number;
}

export interface OrderDetailResponse {
  order: SpecialServiceOrder;
  attachments: OrderAttachment[];
  audit_logs: AuditLog[];
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_verification: '待核验',
  verification_failed: '核验失败',
  verification_completed: '核验完成',
};

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  special_passenger: '特殊旅客',
  service_reservation: '服务预约',
  arrival_transfer: '到达交接',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  check_in_agent: '值机员',
  baggage_supervisor: '行李主管',
  station_manager: '站点经理',
};

export const ACTION_PHASE_LABELS: Record<ActionPhase, string> = {
  correction: '补正',
  processing: '办理',
  review: '复核',
  reject: '退回',
};

export function canDoOrderAction(
  role: UserRole | undefined,
  orderStatus: OrderStatus | undefined,
  handlerRole: string | undefined,
  action: ActionPhase
): boolean {
  if (!role || !orderStatus) return false;
  const handlerMatch = !handlerRole || handlerRole === role;
  switch (action) {
    case 'correction':
      return role === 'check_in_agent'
        && handlerMatch
        && (orderStatus === 'verification_failed' || orderStatus === 'pending_verification');
    case 'processing':
      return role === 'baggage_supervisor'
        && handlerMatch
        && orderStatus === 'pending_verification';
    case 'review':
      return role === 'station_manager'
        && handlerMatch
        && orderStatus === 'pending_verification';
    case 'reject':
      return (role === 'baggage_supervisor' || role === 'station_manager')
        && handlerMatch
        && orderStatus === 'pending_verification';
    default:
      return false;
  }
}

export interface BatchOperationItem {
  id: string;
  batch_id: string;
  order_id: string;
  order_no: string;
  status: string;
  message: string;
  reject_reason: string | null;
  process_result: string | null;
  difference_fields: string[] | string | null;
  operator: string;
  operator_role: string;
  action_phase: string;
  created_at: string;
}

export interface BatchOperationRecord {
  id: string;
  batch_no: string;
  operator: string;
  operator_role: string;
  action_phase: string;
  new_status: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  remark: string | null;
  created_at: string;
  items: BatchOperationItem[];
}

export interface DiffSnapshot {
  difference_fields: string[];
  online_data: Record<string, any>;
  import_data: Record<string, any>;
  snapshots?: Array<Record<string, any>>;
}

export function getAllowedActionsForRole(
  role: UserRole | undefined,
  orders: SpecialServiceOrder[] = []
): ActionPhase[] {
  if (!role) return [];
  const actions = new Set<ActionPhase>();
  const sampleOrders = orders.length > 0 ? orders : [null as any];
  for (const order of sampleOrders) {
    if (order && order.status && order.current_handler_role) {
      (['correction', 'processing', 'review', 'reject'] as ActionPhase[]).forEach(a => {
        if (canDoOrderAction(role, order.status, order.current_handler_role, a)) actions.add(a);
      });
    } else {
      if (role === 'check_in_agent') actions.add('correction');
      if (role === 'baggage_supervisor') { actions.add('processing'); actions.add('reject'); }
      if (role === 'station_manager') { actions.add('review'); actions.add('reject'); }
    }
  }
  return Array.from(actions);
}

export function parseDifferenceFields(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as string[];
  if (typeof raw === 'object') {
    const arr = raw.difference_fields;
    return Array.isArray(arr) ? (arr as string[]) : [];
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as string[];
      if (parsed && typeof parsed === 'object') {
        const arr = (parsed as any).difference_fields;
        return Array.isArray(arr) ? (arr as string[]) : [];
      }
      return [];
    } catch {
      return [];
    }
  }
  return [];
}

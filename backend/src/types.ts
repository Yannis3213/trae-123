export type Role = 
  | 'registrar'
  | 'audit_supervisor' 
  | 'review_leader'
  | 'dispatch_customer_service'
  | 'service_supervisor'
  | 'city_manager';

export type OrderStatus = 
  | 'pending_dispatch'
  | 'processing'
  | 'closed'
  | 'returned_for_correction'
  | 'reviewing'
  | 'completed';

export type OrderCategory = 
  | 'customer_appointment'
  | 'service_dispatch'
  | 'completion_followup';

export type ExceptionType = 
  | 'none'
  | 'material_shortage'
  | 'timeout'
  | 'returned_correction'
  | 'status_conflict';

export interface User {
  id: number;
  username: string;
  password_hash: string;
  name: string;
  role: Role;
  city?: string;
  created_at: string;
}

export interface Order {
  id: number;
  order_no: string;
  title: string;
  category: OrderCategory;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  service_type: string;
  appointment_time: string;
  amount: number;
  is_overdue: number;
  exception_type: ExceptionType;
  exception_reason?: string;
  review_opinion?: string;
  correction_note?: string;
  registrar_id: number;
  audit_supervisor_id?: number;
  review_leader_id?: number;
  dispatch_customer_service_id?: number;
  service_supervisor_id?: number;
  city_manager_id?: number;
  city: string;
  created_at: string;
  updated_at: string;
  closed_at?: string;
}

export interface OperationLog {
  id: number;
  order_id: number;
  user_id: number;
  user_name: string;
  user_role: Role;
  action: string;
  description: string;
  from_status?: OrderStatus;
  to_status?: OrderStatus;
  created_at: string;
}

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: number;
  created_at: string;
}

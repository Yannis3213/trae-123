export interface User {
  id: number;
  username: string;
  full_name: string;
  role: string;
  phone?: string;
  department?: string;
}

export interface AppointmentData {
  appointment_date?: string;
  appointment_time?: string;
  appointment_equipment?: string;
  appointment_workers?: number;
  appointment_notes?: string;
}

export interface WarehousingData {
  grade_superior?: number;
  grade_normal?: number;
  grade_inferior?: number;
  warehouse_no?: string;
  warehousing_notes?: string;
}

export interface HandoverData {
  buyer_name?: string;
  sale_weight?: number;
  sale_unit_price?: number;
  handover_notes?: string;
}

export interface HarvestRecord {
  id: number;
  record_no: string;
  title: string;
  crop_type: string;
  field_name: string;
  acreage: number;
  priority: string;
  field_manager: number;
  agri_tech?: number | null;
  director?: number | null;
  current_role: string;
  status: string;
  deadline: string;
  created_at: string;
  updated_at: string;

  appointment_booked: boolean;
  appointment_verified: boolean;
  warehousing_completed: boolean;
  warehousing_verified: boolean;
  handover_completed: boolean;
  handover_verified: boolean;

  appointment_date?: string | null;
  appointment_time?: string | null;
  appointment_equipment?: string | null;
  appointment_workers: number;
  appointment_notes?: string | null;

  grade_superior: number;
  grade_normal: number;
  grade_inferior: number;
  warehouse_no?: string | null;
  warehousing_notes?: string | null;

  buyer_name?: string | null;
  sale_weight: number;
  sale_unit_price: number;
  handover_notes?: string | null;

  evidence_urls: string[];

  field_manager_user?: User | null;
  agri_tech_user?: User | null;
  director_user?: User | null;
}

export interface OperationLog {
  id: number;
  harvest_record_id: number;
  operator_id?: number | null;
  operator_name: string;
  operator_role: string;
  action: string;
  description?: string | null;
  evidence_urls: string[];
  created_at: string;
}

export interface ExceptionLog {
  id: number;
  harvest_record_id: number;
  reporter_id?: number | null;
  reporter_name: string;
  reporter_role: string;
  reason: string;
  stage: string;
  evidence_urls: string[];
  resolved: boolean;
  resolved_by?: string | null;
  resolved_at?: string | null;
  resolution?: string | null;
  created_at: string;
}

export interface Statistics {
  total: number;
  pending: number;
  exception: number;
  completed: number;
  overdue: number;
  upcoming: number;
  by_priority: Record<string, number>;
  by_crop: Record<string, number>;
  by_status: Record<string, number>;
}

export type StatusType = "待签收" | "异常回传" | "签收完成";
export type RoleType = "田间管理员" | "农技员" | "合作社主任";

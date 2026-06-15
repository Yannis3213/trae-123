export interface User {
  id: number;
  username: string;
  real_name: string;
  role: string;
  role_display: string;
  department: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface OrderItem {
  id: number;
  order_no: string;
  elder_name: string;
  elder_id_card: string;
  room_no: string;
  nursing_level: string;
  status: string;
  status_display: string;
  version: number;
  source: string;
  batch_no: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Statistics {
  total: number;
  draft: number;
  pending_audit: number;
  pending_verify: number;
  returned: number;
  archived: number;
}

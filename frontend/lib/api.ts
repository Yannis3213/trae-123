import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    if (res.data && res.data.code !== 200) {
      return Promise.reject(new Error(res.data.message || '请求失败'));
    }
    return res.data;
  },
  (err) => {
    if (err.response?.status === 401) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (!window.location.pathname.startsWith('/login')) {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(err);
  }
);

export default api;

export interface UserInfo {
  id: number;
  username: string;
  display_name: string;
  role: 'registrar' | 'auditor' | 'reviewer';
  role_name: string;
  department: string;
}

export interface Evidence {
  type: string;
  url?: string;
  note?: string;
}

export interface AuditTrail {
  id: number;
  operator: string;
  operator_role: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  remark: string | null;
  evidence: Evidence[];
  created_at: string;
}

export interface Appeal {
  id: number;
  appeal_no: string;
  order_id: number;
  order_no: string;
  submitter: string;
  submitter_role: string;
  appeal_reason: string;
  appeal_status: '待受理' | '已受理' | '驳回补正' | '申诉通过';
  acceptor: string | null;
  reject_reason: string | null;
  resubmit_count: number;
  evidence: Evidence[];
  created_at: string;
  updated_at: string;
}

export interface GuestOrder {
  id: number;
  order_no: string;
  guest_name: string;
  id_card: string;
  phone: string;
  room_no: string;
  room_type: string;
  check_in_date: string | null;
  check_out_date: string | null;
  planned_check_in: string | null;
  planned_check_out: string | null;
  total_amount: number;
  paid_amount: number;
  status: '待确认' | '异常' | '已复查';
  current_handler: string;
  version: number;
  audit_remark: string;
  booking_confirmed: boolean;
  check_in_registered: boolean;
  check_out_settled: boolean;
  booking_evidence: Evidence[];
  check_in_evidence: Evidence[];
  check_out_evidence: Evidence[];
  abnormal_reason: string | null;
  overdue_days: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  audit_trails?: AuditTrail[];
  appeals?: Appeal[];
}

export interface BatchResult {
  id: number;
  batch_no: string;
  operator: string;
  operator_role: string;
  action: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  details: { success_ids: number[]; fails: { id: number; reason: string }[] };
  created_at: string;
}

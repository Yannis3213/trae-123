const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8002/api';

function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('lt_token');
}

function setAuth(token, user) {
  localStorage.setItem('lt_token', token);
  localStorage.setItem('lt_user', JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem('lt_token');
  localStorage.removeItem('lt_user');
}

function getUser() {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('lt_user');
  return raw ? JSON.parse(raw) : null;
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    throw new Error((data && data.error) || `请求失败: ${res.status}`);
  }
  return data;
}

export const api = {
  login: (username, password) =>
    request('/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => request('/me'),

  getStats: () => request('/borrow-stats'),
  listRecords: (status = 'all', keyword = '') => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (keyword) params.set('keyword', keyword);
    const qs = params.toString();
    return request(`/borrow-records${qs ? '?' + qs : ''}`);
  },
  getRecord: (id) => request(`/borrow-records/${id}`),
  getAuditTrails: (id) => request(`/borrow-records/${id}/audit-trails`),
  createRecord: (data) =>
    request('/borrow-records', { method: 'POST', body: JSON.stringify(data) }),
  requestCorrect: (data) =>
    request('/borrow-records/request-correct', { method: 'POST', body: JSON.stringify(data) }),
  correct: (data) =>
    request('/borrow-records/correct', { method: 'POST', body: JSON.stringify(data) }),
  process: (data) =>
    request('/borrow-records/process', { method: 'POST', body: JSON.stringify(data) }),
  recheck: (data) =>
    request('/borrow-records/recheck', { method: 'POST', body: JSON.stringify(data) }),
  archive: (data) =>
    request('/borrow-records/archive', { method: 'POST', body: JSON.stringify(data) }),

  trace: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/borrow-trace${qs ? '?' + qs : ''}`);
  },
};

export const auth = {
  setAuth,
  clearAuth,
  getUser,
  getToken,
};

export const STATUS_LABEL = {
  pending_registration: '待登记（信息不齐停在原队列）',
  registered: '已登记',
  pending_correction: '待补正（信息不齐停在原队列）',
  under_review: '核验中',
  reviewed: '已核验',
  pending_recheck: '待复核',
  archived: '已归档',
  rejected: '已退回',
};

export const STATUS_COLOR = {
  pending_registration: 'bg-gray-100 text-gray-800 border-gray-300',
  registered: 'bg-blue-100 text-blue-800 border-blue-300',
  pending_correction: 'bg-amber-100 text-amber-800 border-amber-300',
  under_review: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  reviewed: 'bg-green-100 text-green-800 border-green-300',
  pending_recheck: 'bg-purple-100 text-purple-800 border-purple-300',
  archived: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  rejected: 'bg-red-100 text-red-800 border-red-300',
};

export const ACTION_LABEL = {
  register: '借阅记录登记',
  request_correct: '发起补正（借阅登记员）',
  correct: '完成补正（借阅登记员）',
  process: '办理核验（借阅审核主管）',
  recheck: '复核（图书馆复核负责人）',
  archive: '归档（图书馆复核负责人）',
  reject: '退回/拦截',
};

export const ROLE_LABEL = {
  registrar: '借阅登记员',
  reviewer: '借阅审核主管',
  archivist: '图书馆复核负责人',
};

export const FIELD_LABEL = {
  reader_card_no: '读者证号',
  reader_name: '读者姓名',
  book_isbn: '图书ISBN',
  book_title: '图书题名',
  borrow_date: '借阅日期',
  due_date: '应还日期',
  return_date: '实际归还日期',
  overdue_days: '逾期天数',
  overdue_fee: '逾期费用（元）',
  overdue_fee_paid_proof: '逾期费用缴纳凭证',
  evidence: '证据',
  exception_reason: '异常原因',
  remark: '备注',
};

export function detectMissingFields(data = {}) {
  const missing = [];
  const requiredBase = ['reader_card_no', 'reader_name', 'book_isbn', 'book_title', 'borrow_date', 'due_date', 'return_date'];
  requiredBase.forEach(k => {
    const v = data[k];
    if (v === undefined || v === null || v === '') missing.push(k);
  });
  const overdueDays = Number(data.overdue_days);
  if (overdueDays > 0) {
    const fee = data.overdue_fee;
    if (fee === undefined || fee === null || fee === '' || Number(fee) <= 0) {
      missing.push('overdue_fee');
    }
    const proof = data.overdue_fee_paid_proof;
    if (proof === undefined || proof === null || proof === '') {
      missing.push('overdue_fee_paid_proof');
    }
  }
  return missing;
}

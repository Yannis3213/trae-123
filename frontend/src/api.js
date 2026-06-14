export const API_BASE = 'http://localhost:8105';

export async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const userId = localStorage.getItem('currentUserId');
  if (userId) headers['X-User-Id'] = userId;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }

  if (!res.ok) {
    const err = new Error(data?.error || `请求失败 (${res.status})`);
    err.code = data?.code;
    err.details = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const STATUS_LABELS = {
  draft: '待提交',
  submitted: '已提交',
  returned: '已退回',
  resubmitted: '重新提交',
  dept_confirmed: '部门已确认',
  approved: '审批通过',
  rejected: '已驳回',
  effective: '已生效',
};

export const STATUS_COLORS = {
  draft: '#8c8c8c',
  submitted: '#1677ff',
  returned: '#ff4d4f',
  resubmitted: '#fa8c16',
  dept_confirmed: '#722ed1',
  approved: '#13c2c2',
  rejected: '#ff4d4f',
  effective: '#52c41a',
};

export const ROLE_LABELS = {
  requester: '报销专员',
  accountant: '费用会计',
  manager: '财务经理',
};

export const PRIORITY_LABELS = {
  low: '低',
  normal: '普通',
  high: '高',
  urgent: '紧急',
};

export const PRIORITY_COLORS = {
  low: '#8c8c8c',
  normal: '#1677ff',
  high: '#fa8c16',
  urgent: '#ff4d4f',
};

export const EXCEPTION_LABELS = {
  missing_attachment: '缺材料',
  overdue: '已逾期',
  resubmitted_multi: '多次退回',
  version_conflict: '版本冲突',
  permission_denied: '越权操作',
  status_conflict: '状态冲突',
  duplicate_submit: '重复提交',
};

export const STATUS_DESCRIPTIONS = [
  { value: 'draft', label: '待提交', desc: '单据刚创建或被退回修改后，发起人尚未提交。报销专员可补充材料、修改内容后提交。' },
  { value: 'returned', label: '已退回', desc: '单据被费用会计或财务经理退回，需要发起人补充材料或修改内容。退回原因会记录在审计轨迹中。' },
  { value: 'resubmitted', label: '重新提交', desc: '发起人对退回的单据进行修改后再次提交。系统会自动递增版本号并记录退回历史。' },
];

export function formatDateTime(str) {
  if (!str) return '-';
  return str.replace('T', ' ').slice(0, 19);
}

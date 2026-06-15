export const ROLE_NAMES = {
  registrar: '贷后跟进登记员',
  supervisor: '贷后跟进审核主管',
  reviewer: '小贷公司复核负责人',
  credit_officer: '信贷员',
  risk_auditor: '风控审核员',
};

export const STATUS_NAMES = {
  draft: '草稿',
  pending_audit: '待审核',
  pending_correction: '待补正',
  under_review: '复核中',
  completed: '办结',
};

export const FOLLOWUP_TYPE_NAMES = {
  return_visit: '贷后回访',
  risk_warning: '风险预警',
  collection: '催收跟进',
};

export const URGENCY_NAMES = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export const URGENCY_COLORS = {
  normal: 'bg-green-100 text-green-800 border border-green-200',
  approaching: 'bg-yellow-100 text-yellow-800 border border-yellow-200',
  overdue: 'bg-red-100 text-red-800 border border-red-200',
};

export const STATUS_COLORS = {
  draft: 'bg-gray-100 text-gray-700 border border-gray-200',
  pending_audit: 'bg-blue-100 text-blue-800 border border-blue-200',
  pending_correction: 'bg-orange-100 text-orange-800 border border-orange-200',
  under_review: 'bg-purple-100 text-purple-800 border border-purple-200',
  completed: 'bg-green-100 text-green-800 border border-green-200',
};

export const AVAILABLE_TOKENS = [
  { name: '张明（贷后跟进登记员）', token: 'token-registrar' },
  { name: '李华（贷后跟进审核主管）', token: 'token-supervisor' },
  { name: '王芳（小贷公司复核负责人）', token: 'token-reviewer' },
  { name: '陈勇（信贷员）', token: 'token-credit' },
  { name: '赵静（风控审核员）', token: 'token-risk' },
];

export const STATUS_MAP: Record<string, string> = {
  pending_verify: '待核验',
  verify_failed: '核验失败',
  verify_passed: '核验完成',
};

export const STATUS_CLASS_MAP: Record<string, string> = {
  pending_verify: 'status-pending',
  verify_failed: 'status-failed',
  verify_passed: 'status-passed',
};

export const ROLE_MAP: Record<string, string> = {
  ticket_staff: '票务专员',
  dispatcher: '现场调度',
  manager: '景区经理',
};

export const COMPLAINT_TYPE_MAP: Record<string, string> = {
  服务态度: '服务态度',
  设施问题: '设施问题',
  安全隐患: '安全隐患',
  价格投诉: '价格投诉',
  环境卫生: '环境卫生',
  服务质量: '服务质量',
};

export const PRIORITY_MAP: Record<string, string> = {
  low: '低',
  normal: '普通',
  high: '高',
  urgent: '紧急',
};

export const PRIORITY_CLASS_MAP: Record<string, string> = {
  low: 'bg-zinc-100 text-zinc-700',
  normal: 'bg-blue-100 text-blue-700',
  high: 'bg-amber-100 text-amber-700',
  urgent: 'bg-red-100 text-red-700',
};

export const EXCEPTION_TYPE_MAP: Record<string, string> = {
  missing_evidence: '缺证据',
  overdue: '逾期',
  return: '退回',
  conflict: '冲突',
};

export const ACTION_TYPE_MAP: Record<string, string> = {
  create: '创建',
  correct: '补正',
  process: '处理',
  review_pass: '复核通过',
  review_fail: '复核未通过',
  return: '退回',
  visit: '闭环回访',
};

export const STATUS_MAP = {
  pending_assign: { label: '待分派', type: 'info', color: '#909399' },
  assigned: { label: '已转办', type: 'warning', color: '#e6a23c' },
  in_progress: { label: '处理中', type: 'primary', color: '#409eff' },
  pending_review: { label: '待复核', type: 'warning', color: '#f56c6c' },
  reviewed: { label: '已回访', type: 'success', color: '#67c23a' },
  returned: { label: '已退回', type: 'danger', color: '#f56c6c' },
  completed: { label: '已归档', type: 'success', color: '#909399' }
}

export const ROLE_MAP = {
  buyer: '采购员',
  store_manager: '门店主管',
  area_supervisor: '区域督导'
}

export const OVERDUE_MAP = {
  normal: { label: '正常', type: 'success' },
  warning: { label: '临期', type: 'warning' },
  overdue: { label: '逾期', type: 'danger' }
}

export const ACTION_MAP = {
  create: '创建',
  assign: '分派',
  process: '处理',
  submit: '提交复核',
  review: '复核',
  return: '退回',
  archive: '归档',
  correct: '补正'
}

export const EVIDENCE_TYPE_MAP = {
  register: '登记',
  process: '过程',
  review: '复核',
  correction: '补正'
}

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

export const ROLE_COLOR_MAP = {
  buyer: '#409eff',
  store_manager: '#e6a23c',
  area_supervisor: '#67c23a'
}

export const OVERDUE_MAP = {
  normal: { label: '正常', type: 'success' },
  warning: { label: '临期', type: 'warning' },
  overdue: { label: '逾期', type: 'danger' }
}

export const ACTION_MAP = {
  create: '创建',
  assign: '分派',
  process: '办理',
  submit: '提交复核',
  review: '复核',
  return: '退回补正',
  archive: '归档',
  correct: '补正办理',
  evidence: '补充证据'
}

export const ACTION_COLOR_MAP = {
  create: '#909399',
  assign: '#409eff',
  process: '#67c23a',
  submit: '#e6a23c',
  review: '#67c23a',
  return: '#f56c6c',
  archive: '#909399',
  correct: '#67c23a',
  evidence: '#409eff'
}

export const EVIDENCE_TYPE_MAP = {
  register: '登记',
  process: '过程',
  review: '复核',
  correction: '补正',
  archive: '归档'
}

export const EVIDENCE_COLOR_MAP = {
  register: '#909399',
  process: '#409eff',
  review: '#67c23a',
  correction: '#f56c6c',
  archive: '#909399'
}

export const CATEGORY_OPTIONS = [
  '生鲜水果', '肉禽蛋品', '蔬菜', '水产海鲜', '熟食烘焙',
  '乳品饮料', '休闲食品', '粮油调味', '酒水饮料', '日用百货', '综合'
]

export const PROMOTION_TYPE_OPTIONS = [
  '打折促销', '满减活动', '买赠活动', '限时特价', '第二件半价',
  '组合套餐', '会员专享价', '全场促销', '买一送一', '满99减30', '满200减50'
]

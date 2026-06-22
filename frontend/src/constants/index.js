export const EVIDENCE_TYPES = {
  REFUND_EVIDENCE: 'refund_evidence',
  WAREHOUSE_VERIFY: 'warehouse_verify',
  CUSTOMER_VISIT: 'customer_visit'
};

export const EVIDENCE_TYPE_META = {
  refund_evidence: {
    label: '售后退款凭证',
    shortLabel: '退款凭证缺口'
  },
  warehouse_verify: {
    label: '仓库核实照片',
    shortLabel: '仓库核实缺口'
  },
  customer_visit: {
    label: '客服回访记录',
    shortLabel: '客服回访缺口'
  }
};

export const STATUS_MAP = {
  pending_receipt: '待签收',
  processing: '处理中',
  pending_review: '待复核',
  exception_return: '异常回传',
  completed: '已完成',
  archived: '已归档'
};

export const WARNING_LEVEL_MAP = {
  overdue: '逾期',
  urgent: '紧急',
  normal: '正常'
};

export const MONTH_END_FILTER_STORAGE_KEY = 'month_end_filter_state';

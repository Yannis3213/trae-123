export const EVIDENCE_TYPES = {
  REFUND: 'refund_evidence',
  WAREHOUSE: 'warehouse_verify',
  CUSTOMER: 'customer_visit'
};

export const EVIDENCE_TYPE_META = {
  [EVIDENCE_TYPES.REFUND]: {
    label: '退款凭证',
    labelWithGap: '退款凭证缺口',
    color: '#67c23a'
  },
  [EVIDENCE_TYPES.WAREHOUSE]: {
    label: '仓库核实',
    labelWithGap: '仓库核实缺口',
    color: '#409eff'
  },
  [EVIDENCE_TYPES.CUSTOMER]: {
    label: '客服回访',
    labelWithGap: '客服回访缺口',
    color: '#e6a23c'
  }
};

export const STATUS_MAP = {
  pending_receipt: '待签收',
  processing: '处理中',
  pending_review: '待复核',
  completed: '已完成',
  exception_return: '异常回传',
  archived: '已归档'
};

export const WARNING_LEVEL_MAP = {
  normal: '正常',
  urgent: '紧急',
  overdue: '逾期'
};

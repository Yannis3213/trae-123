export const API_BASE_URL = 'http://localhost:8008/api';
export const FRONTEND_PORT = 3008;
export const BACKEND_PORT = 8008;

export const ROLES = {
  EXCEPTION_REGISTRAR: 'exception_registrar',
  AUDIT_SUPERVISOR: 'audit_supervisor',
  REVIEW_MANAGER: 'review_manager',
  CUSTOMER_SERVICE: 'customer_service',
  DISPATCH_SUPERVISOR: 'dispatch_supervisor',
  OPERATIONS_MANAGER: 'operations_manager'
} as const;

export const ROLE_NAMES: Record<string, string> = {
  [ROLES.EXCEPTION_REGISTRAR]: '运输异常登记员',
  [ROLES.AUDIT_SUPERVISOR]: '运输异常审核主管',
  [ROLES.REVIEW_MANAGER]: '货运物流公司复核负责人',
  [ROLES.CUSTOMER_SERVICE]: '客服专员',
  [ROLES.DISPATCH_SUPERVISOR]: '调度主管',
  [ROLES.OPERATIONS_MANAGER]: '运营经理'
};

export const STATUS = {
  PENDING_DISPATCH: 'pending_dispatch',
  PROCESSING: 'processing',
  CLOSED: 'closed',
  RETURNED: 'returned'
} as const;

export const STATUS_NAMES: Record<string, string> = {
  [STATUS.PENDING_DISPATCH]: '待派发',
  [STATUS.PROCESSING]: '处理中',
  [STATUS.CLOSED]: '已关闭',
  [STATUS.RETURNED]: '已退回'
};

export const STATUS_COLORS: Record<string, string> = {
  [STATUS.PENDING_DISPATCH]: 'orange',
  [STATUS.PROCESSING]: 'blue',
  [STATUS.CLOSED]: 'green',
  [STATUS.RETURNED]: 'red'
};

export const EXCEPTION_TYPES = {
  DAMAGE: 'damage',
  LOSS: 'loss',
  DELAY: 'delay',
  MISMATCH: 'mismatch',
  OTHER: 'other'
} as const;

export const EXCEPTION_TYPE_NAMES: Record<string, string> = {
  [EXCEPTION_TYPES.DAMAGE]: '货物破损',
  [EXCEPTION_TYPES.LOSS]: '货物丢失',
  [EXCEPTION_TYPES.DELAY]: '运输延误',
  [EXCEPTION_TYPES.MISMATCH]: '单货不符',
  [EXCEPTION_TYPES.OTHER]: '其他异常'
};

export const EXCEPTION_LEVELS = {
  NORMAL: 'normal',
  URGENT: 'urgent',
  CRITICAL: 'critical'
} as const;

export const EXCEPTION_LEVEL_NAMES: Record<string, string> = {
  [EXCEPTION_LEVELS.NORMAL]: '普通',
  [EXCEPTION_LEVELS.URGENT]: '紧急',
  [EXCEPTION_LEVELS.CRITICAL]: '严重'
};

export const EXCEPTION_LEVEL_COLORS: Record<string, string> = {
  [EXCEPTION_LEVELS.NORMAL]: 'default',
  [EXCEPTION_LEVELS.URGENT]: 'orange',
  [EXCEPTION_LEVELS.CRITICAL]: 'red'
};

export const EVIDENCE_STAGES = {
  DETENTION: 'detention',
  LIABILITY: 'liability',
  REMEDY: 'remedy'
} as const;

export const EVIDENCE_STAGE_NAMES: Record<string, string> = {
  [EVIDENCE_STAGES.DETENTION]: '异常滞留',
  [EVIDENCE_STAGES.LIABILITY]: '责任登记',
  [EVIDENCE_STAGES.REMEDY]: '补救跟踪'
};

export const DUE_STATUS = {
  NORMAL: 'normal',
  WARNING: 'warning',
  OVERDUE: 'overdue'
} as const;

export const DUE_STATUS_NAMES: Record<string, string> = {
  [DUE_STATUS.NORMAL]: '正常',
  [DUE_STATUS.WARNING]: '临期',
  [DUE_STATUS.OVERDUE]: '逾期'
};

export const DUE_STATUS_COLORS: Record<string, string> = {
  [DUE_STATUS.NORMAL]: 'green',
  [DUE_STATUS.WARNING]: 'orange',
  [DUE_STATUS.OVERDUE]: 'red'
};

export const ACTIONS = {
  CREATE: 'create',
  DISPATCH: 'dispatch',
  PROCESS: 'process',
  SUPPLEMENT: 'supplement',
  RETURN: 'return',
  REVIEW: 'review',
  CLOSE: 'close',
  REOPEN: 'reopen'
} as const;

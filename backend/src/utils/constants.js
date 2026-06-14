const PORT = 8008;
const FRONTEND_PORT = 3008;
const CORS_WHITELIST = [
  `http://localhost:${FRONTEND_PORT}`,
  `http://127.0.0.1:${FRONTEND_PORT}`
];

const ROLES = {
  EXCEPTION_REGISTRAR: 'exception_registrar',
  AUDIT_SUPERVISOR: 'audit_supervisor',
  REVIEW_MANAGER: 'review_manager',
  CUSTOMER_SERVICE: 'customer_service',
  DISPATCH_SUPERVISOR: 'dispatch_supervisor',
  OPERATIONS_MANAGER: 'operations_manager'
};

const ROLE_NAMES = {
  [ROLES.EXCEPTION_REGISTRAR]: '运输异常登记员',
  [ROLES.AUDIT_SUPERVISOR]: '运输异常审核主管',
  [ROLES.REVIEW_MANAGER]: '货运物流公司复核负责人',
  [ROLES.CUSTOMER_SERVICE]: '客服专员',
  [ROLES.DISPATCH_SUPERVISOR]: '调度主管',
  [ROLES.OPERATIONS_MANAGER]: '运营经理'
};

const STATUS = {
  PENDING_DISPATCH: 'pending_dispatch',
  PROCESSING: 'processing',
  CLOSED: 'closed',
  RETURNED: 'returned'
};

const STATUS_NAMES = {
  [STATUS.PENDING_DISPATCH]: '待派发',
  [STATUS.PROCESSING]: '处理中',
  [STATUS.CLOSED]: '已关闭',
  [STATUS.RETURNED]: '已退回'
};

const EXCEPTION_TYPES = {
  DAMAGE: 'damage',
  LOSS: 'loss',
  DELAY: 'delay',
  MISMATCH: 'mismatch',
  OTHER: 'other'
};

const EXCEPTION_TYPE_NAMES = {
  [EXCEPTION_TYPES.DAMAGE]: '货物破损',
  [EXCEPTION_TYPES.LOSS]: '货物丢失',
  [EXCEPTION_TYPES.DELAY]: '运输延误',
  [EXCEPTION_TYPES.MISMATCH]: '单货不符',
  [EXCEPTION_TYPES.OTHER]: '其他异常'
};

const EXCEPTION_LEVELS = {
  NORMAL: 'normal',
  URGENT: 'urgent',
  CRITICAL: 'critical'
};

const EXCEPTION_LEVEL_NAMES = {
  [EXCEPTION_LEVELS.NORMAL]: '普通',
  [EXCEPTION_LEVELS.URGENT]: '紧急',
  [EXCEPTION_LEVELS.CRITICAL]: '严重'
};

const EVIDENCE_STAGES = {
  DETENTION: 'detention',
  LIABILITY: 'liability',
  REMEDY: 'remedy'
};

const EVIDENCE_STAGE_NAMES = {
  [EVIDENCE_STAGES.DETENTION]: '异常滞留',
  [EVIDENCE_STAGES.LIABILITY]: '责任登记',
  [EVIDENCE_STAGES.REMEDY]: '补救跟踪'
};

const ACTIONS = {
  CREATE: 'create',
  DISPATCH: 'dispatch',
  PROCESS: 'process',
  SUPPLEMENT: 'supplement',
  RETURN: 'return',
  REVIEW: 'review',
  CLOSE: 'close',
  REOPEN: 'reopen'
};

const DUE_STATUS = {
  NORMAL: 'normal',
  WARNING: 'warning',
  OVERDUE: 'overdue'
};

const WARNING_DAYS = 2;

const STATUS_TRANSITIONS = {
  [STATUS.PENDING_DISPATCH]: [STATUS.PROCESSING, STATUS.RETURNED],
  [STATUS.PROCESSING]: [STATUS.CLOSED, STATUS.RETURNED],
  [STATUS.RETURNED]: [STATUS.PROCESSING, STATUS.PENDING_DISPATCH],
  [STATUS.CLOSED]: []
};

const ROLE_PERMISSIONS = {
  [ROLES.EXCEPTION_REGISTRAR]: ['create', 'view', 'supplement', 'view_own_queue'],
  [ROLES.AUDIT_SUPERVISOR]: ['view', 'dispatch', 'process', 'return', 'view_all_queue'],
  [ROLES.REVIEW_MANAGER]: ['view', 'review', 'close', 'view_all_queue'],
  [ROLES.CUSTOMER_SERVICE]: ['view', 'view_customer_queue'],
  [ROLES.DISPATCH_SUPERVISOR]: ['view', 'view_dispatch_queue'],
  [ROLES.OPERATIONS_MANAGER]: ['view', 'view_all_queue', 'statistics']
};

module.exports = {
  PORT,
  FRONTEND_PORT,
  CORS_WHITELIST,
  ROLES,
  ROLE_NAMES,
  STATUS,
  STATUS_NAMES,
  EXCEPTION_TYPES,
  EXCEPTION_TYPE_NAMES,
  EXCEPTION_LEVELS,
  EXCEPTION_LEVEL_NAMES,
  EVIDENCE_STAGES,
  EVIDENCE_STAGE_NAMES,
  ACTIONS,
  DUE_STATUS,
  WARNING_DAYS,
  STATUS_TRANSITIONS,
  ROLE_PERMISSIONS
};

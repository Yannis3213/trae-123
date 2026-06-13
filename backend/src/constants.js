const ROLES = {
  REGISTRAR: 'registrar',
  AUDITOR: 'auditor',
  REVIEWER: 'reviewer',
};

const ROLE_NAMES = {
  registrar: '仪器借用登记员',
  auditor: '仪器借用审核主管',
  reviewer: '高校实验室复核负责人',
};

const STATUS = {
  PENDING_REGISTRAR_SUBMIT: 'pending_registrar_submit',
  PENDING_AUDITOR_VERIFY: 'pending_auditor_verify',
  PENDING_REGISTRAR_CORRECT: 'pending_registrar_correct',
  PENDING_REVIEWER_REVIEW: 'pending_reviewer_review',
  PENDING_REGISTRAR_USAGE: 'pending_registrar_usage',
  PENDING_AUDITOR_RETURN: 'pending_auditor_return',
  PENDING_REVIEWER_ARCHIVE: 'pending_reviewer_archive',
  VERIFY_FAILED: 'verify_failed',
  VERIFY_COMPLETED: 'verify_completed',
  ARCHIVED: 'archived',
};

const STATUS_NAMES = {
  pending_registrar_submit: '待提交',
  pending_auditor_verify: '待核验',
  pending_registrar_correct: '待补正',
  pending_reviewer_review: '待核验',
  pending_registrar_usage: '待核验',
  pending_auditor_return: '待核验',
  pending_reviewer_archive: '待核验',
  verify_failed: '核验失败',
  verify_completed: '核验完成',
  archived: '已归档',
};

const DISPLAY_STATUS = {
  pending_registrar_submit: '待核验',
  pending_auditor_verify: '待核验',
  pending_registrar_correct: '核验失败',
  pending_reviewer_review: '待核验',
  pending_registrar_usage: '待核验',
  pending_auditor_return: '待核验',
  pending_reviewer_archive: '待核验',
  verify_failed: '核验失败',
  verify_completed: '核验完成',
  archived: '核验完成',
};

const WARNING_LEVELS = {
  NORMAL: 'normal',
  WARNING: 'warning',
  OVERDUE: 'overdue',
};

const WARNING_NAMES = {
  normal: '正常',
  warning: '临期',
  overdue: '逾期',
};

const STAGES = {
  BORROW: 'borrow',
  USAGE: 'usage',
  RETURN: 'return',
};

const STAGE_NAMES = {
  borrow: '仪器借用',
  usage: '使用登记',
  return: '归还验收',
};

const STAGE_REQUIRED_ATTACHMENTS = {
  borrow: '借用申请单',
  usage: '使用登记记录',
  return: '归还验收凭证',
};

const ACTIONS = {
  SUBMIT: 'submit',
  VERIFY_PASS: 'verify_pass',
  VERIFY_FAIL: 'verify_fail',
  CORRECT: 'correct',
  RESUBMIT: 'resubmit',
  REVIEW_PASS: 'review_pass',
  REVIEW_FAIL: 'review_fail',
  SUBMIT_USAGE: 'submit_usage',
  SUBMIT_RETURN: 'submit_return',
  ARCHIVE: 'archive',
  REJECT_ARCHIVE: 'reject_archive',
};

const ACTION_NAMES = {
  submit: '提交借用单',
  verify_pass: '核验通过',
  verify_fail: '核验失败',
  correct: '补正修改',
  resubmit: '重新提交',
  review_pass: '复核通过',
  review_fail: '复核退回',
  submit_usage: '提交使用记录',
  submit_return: '提交归还验收',
  archive: '复核归档',
  reject_archive: '退回补正',
};

const ROLE_ALLOWED_ACTIONS = {
  registrar: ['submit', 'correct', 'resubmit', 'submit_usage'],
  auditor: ['verify_pass', 'verify_fail', 'submit_return'],
  reviewer: ['review_pass', 'review_fail', 'archive', 'reject_archive'],
};

const STATE_TRANSITIONS = {
  pending_registrar_submit: {
    submit: { to: 'pending_auditor_verify', handler: 'auditor' },
  },
  pending_auditor_verify: {
    verify_pass: { to: 'pending_reviewer_review', handler: 'reviewer' },
    verify_fail: { to: 'pending_registrar_correct', handler: 'registrar' },
  },
  pending_registrar_correct: {
    correct: { to: 'pending_registrar_correct', handler: 'registrar' },
    resubmit: { to: 'pending_auditor_verify', handler: 'auditor' },
  },
  pending_reviewer_review: {
    review_pass: { to: 'pending_registrar_usage', handler: 'registrar' },
    review_fail: { to: 'pending_registrar_correct', handler: 'registrar' },
  },
  pending_registrar_usage: {
    submit_usage: { to: 'pending_auditor_return', handler: 'auditor' },
  },
  pending_auditor_return: {
    submit_return: { to: 'pending_reviewer_archive', handler: 'reviewer' },
  },
  pending_reviewer_archive: {
    archive: { to: 'archived', handler: null },
    reject_archive: { to: 'pending_registrar_correct', handler: 'registrar' },
  },
};

function isTransitionAllowed(fromStatus, action, role) {
  const transitions = STATE_TRANSITIONS[fromStatus];
  if (!transitions || !transitions[action]) return false;
  const allowed = ROLE_ALLOWED_ACTIONS[role] || [];
  return allowed.includes(action);
}

function getNextStatus(fromStatus, action) {
  const transitions = STATE_TRANSITIONS[fromStatus];
  if (!transitions || !transitions[action]) return null;
  return transitions[action];
}

function getVisibleStatusesByRole(role) {
  switch (role) {
    case 'registrar':
      return [
        'pending_registrar_submit',
        'pending_registrar_correct',
        'pending_registrar_usage',
      ];
    case 'auditor':
      return [
        'pending_auditor_verify',
        'pending_auditor_return',
      ];
    case 'reviewer':
      return [
        'pending_reviewer_review',
        'pending_reviewer_archive',
        'pending_auditor_verify',
        'pending_auditor_return',
      ];
    default:
      return [];
  }
}

module.exports = {
  ROLES,
  ROLE_NAMES,
  STATUS,
  STATUS_NAMES,
  DISPLAY_STATUS,
  WARNING_LEVELS,
  WARNING_NAMES,
  STAGES,
  STAGE_NAMES,
  STAGE_REQUIRED_ATTACHMENTS,
  ACTIONS,
  ACTION_NAMES,
  ROLE_ALLOWED_ACTIONS,
  STATE_TRANSITIONS,
  isTransitionAllowed,
  getNextStatus,
  getVisibleStatusesByRole,
};

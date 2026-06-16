export const ACTION_TYPES = {
  CREATE: '创建校准单',
  SUPPLEMENT: '补齐材料',
  RESUBMIT: '重新提交',
  MODIFY: '修改校准单',
  START_PROCESS: '开始办理',
  MARK_EXCEPTION: '标记异常',
  SUBMIT_REVIEW: '提交复核',
  CONFIRM_CLOSE: '确认收口',
  MARK_REVIEWED: '标记已复查',
  REASSIGN: '责任人变更',
  RETURN: '退回补正',
  ADD_USAGE: '添加使用记录',
  ADD_EXCEPTION: '添加异常原因',
  BATCH_EXCEPTION: '批量标记异常',
} as const;

export type ActionType = typeof ACTION_TYPES[keyof typeof ACTION_TYPES];

export const ALL_ACTION_VALUES: string[] = Object.values(ACTION_TYPES);

export const SUPPLEMENTABLE_ALERT_LEVELS: string[] = ['退回补正', '缺材料', '逾期'];

export type CalibrationStatus = '待确认' | '异常' | '已复查';

export const ROLE_TRANSITIONS: Record<string, Record<CalibrationStatus, CalibrationStatus[]>> = {
  collector: { '待确认': ['异常'], '异常': [], '已复查': [] },
  engineer: { '待确认': ['异常', '已复查'], '异常': ['已复查'], '已复查': [] },
  director: { '待确认': ['异常', '已复查'], '异常': ['待确认', '已复查'], '已复查': [] },
};

export const PROCESS_RECORD_ACTIONS: string[] = [ACTION_TYPES.START_PROCESS];
export const EXCEPTION_ACTIONS: string[] = [ACTION_TYPES.ADD_EXCEPTION];
export const USAGE_RECORD_ACTIONS: string[] = [ACTION_TYPES.ADD_USAGE];
export const CALIBRATION_MODIFY_ACTIONS: string[] = [ACTION_TYPES.SUPPLEMENT, ACTION_TYPES.RESUBMIT, ACTION_TYPES.MODIFY];

export function getActionDisabledReason(role: string, status: string, alertLevel: string, action: string): string | null {
  switch (action) {
    case ACTION_TYPES.CREATE:
      if (role !== 'collector') return '只有收样员可以创建校准单';
      return null;

    case ACTION_TYPES.SUPPLEMENT:
      if (role !== 'collector') return '仅收样员可操作';
      if (status === '已复查') return '已复查的校准单不可修改';
      if (!SUPPLEMENTABLE_ALERT_LEVELS.includes(alertLevel)) return `当前预警等级"${alertLevel}"无需补齐，仅退回补正/缺材料/逾期可补正`;
      return null;

    case ACTION_TYPES.RESUBMIT:
      if (role !== 'collector') return '仅收样员可操作';
      if (status === '已复查') return '已复查的校准单不可修改';
      if (!SUPPLEMENTABLE_ALERT_LEVELS.includes(alertLevel)) return `当前预警等级"${alertLevel}"不可重新提交，仅退回补正/缺材料/逾期可操作`;
      return null;

    case ACTION_TYPES.MODIFY:
      if (role !== 'collector') return '仅收样员可操作';
      if (status === '已复查') return '已复查的校准单不可修改';
      if (!SUPPLEMENTABLE_ALERT_LEVELS.includes(alertLevel) && status !== '待确认') return `当前预警等级"${alertLevel}"不允许修改`;
      return null;

    case ACTION_TYPES.START_PROCESS:
      if (role !== 'engineer') return '仅检测工程师可操作';
      if (status === '已复查') return '已复查的校准单不可办理';
      if (status !== '待确认' && status !== '异常') return '只能对待确认或异常状态的校准单办理';
      return null;

    case ACTION_TYPES.ADD_USAGE:
      if (role !== 'engineer') return '仅检测工程师可操作';
      if (status === '已复查') return '已复查的校准单不可添加使用记录';
      if (status !== '待确认' && status !== '异常') return '只能对待确认或异常状态的校准单添加使用记录';
      return null;

    case ACTION_TYPES.ADD_EXCEPTION:
      if (role !== 'engineer' && role !== 'director') return '仅检测工程师或实验室主任可操作';
      if (status === '已复查') return '已复查的校准单不可添加异常原因';
      if (status !== '待确认' && status !== '异常') return '只能对待确认或异常状态的校准单添加异常原因';
      return null;

    case ACTION_TYPES.MARK_EXCEPTION:
      if (role !== 'engineer') return '仅检测工程师可操作';
      if (status !== '待确认') return '只能对待确认状态的校准单标记异常';
      return null;

    case ACTION_TYPES.SUBMIT_REVIEW:
      if (role !== 'engineer') return '仅检测工程师可操作';
      if (status !== '异常') return '只能对异常状态的校准单提交复核';
      return null;

    case ACTION_TYPES.CONFIRM_CLOSE:
      if (role !== 'director') return '仅实验室主任可操作';
      if (status === '已复查') return '已复查的校准单不可操作';
      return null;

    case ACTION_TYPES.RETURN:
      if (role !== 'director') return '仅实验室主任可操作';
      if (status === '已复查') return '已复查的校准单不可退回';
      return null;

    case ACTION_TYPES.MARK_REVIEWED:
      if (role !== 'director') return '仅实验室主任可操作';
      if (status !== '异常') return '只能对异常状态的校准单标记已复查';
      return null;

    case ACTION_TYPES.BATCH_EXCEPTION:
      if (role !== 'engineer' && role !== 'director') return '仅检测工程师或实验室主任可操作';
      return null;

    default:
      return '未知的操作类型';
  }
}

export interface DisabledReasons {
  supplement: string | null;
  resubmit: string | null;
  modify: string | null;
  process: string | null;
  addUsage: string | null;
  addException: string | null;
  markException: string | null;
  submitReview: string | null;
  confirmClose: string | null;
  returnForm: string | null;
  markReviewed: string | null;
}

export function getDisabledReasons(role: string, status: string, alertLevel: string): DisabledReasons {
  return {
    supplement: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.SUPPLEMENT),
    resubmit: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.RESUBMIT),
    modify: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.MODIFY),
    process: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.START_PROCESS),
    addUsage: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.ADD_USAGE),
    addException: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.ADD_EXCEPTION),
    markException: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.MARK_EXCEPTION),
    submitReview: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.SUBMIT_REVIEW),
    confirmClose: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.CONFIRM_CLOSE),
    returnForm: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.RETURN),
    markReviewed: getActionDisabledReason(role, status, alertLevel, ACTION_TYPES.MARK_REVIEWED),
  };
}

export function getActionHint(role: string, status: string, alertLevel: string): string | null {
  if (status === '已复查') return '已复查完成，不可操作';

  const reasons = getDisabledReasons(role, status, alertLevel);
  const roleActions: Record<string, string[]> = {
    collector: ['supplement', 'resubmit'],
    engineer: ['process', 'addUsage', 'addException', 'markException', 'submitReview'],
    director: ['addException', 'confirmClose', 'returnForm', 'markReviewed'],
  };

  const actions = roleActions[role] || [];
  const allDisabled = actions.every((key) => reasons[key as keyof DisabledReasons] !== null);
  if (!allDisabled) return null;

  const firstReason = actions
    .map((key) => reasons[key as keyof DisabledReasons])
    .find((r) => r !== null);
  return firstReason || '当前状态不可操作';
}

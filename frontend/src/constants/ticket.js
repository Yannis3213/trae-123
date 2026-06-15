export const TICKET_STATUS = {
  PENDING_DISPATCH: 'pending_dispatch',
  PROCESSING: 'processing',
  REVIEW: 'review',
  CLOSED: 'closed',
  RETURNED_FOR_CORRECTION: 'returned_for_correction',
}

export const TICKET_STATUS_NAME = {
  [TICKET_STATUS.PENDING_DISPATCH]: '待派发',
  [TICKET_STATUS.PROCESSING]: '处理中',
  [TICKET_STATUS.REVIEW]: '复核中',
  [TICKET_STATUS.CLOSED]: '已关闭',
  [TICKET_STATUS.RETURNED_FOR_CORRECTION]: '退回补正',
}

export const TICKET_STATUS_COLOR = {
  [TICKET_STATUS.PENDING_DISPATCH]: 'gold',
  [TICKET_STATUS.PROCESSING]: 'blue',
  [TICKET_STATUS.REVIEW]: 'purple',
  [TICKET_STATUS.CLOSED]: 'green',
  [TICKET_STATUS.RETURNED_FOR_CORRECTION]: 'orange',
}

export const PROCESSING_STAGE = {
  REGISTRATION: 'registration',
  DISPATCHED: 'dispatched',
  INSPECTION: 'inspection',
  CITY_MANAGER_CONFIRM: 'city_manager_confirm',
  REVIEW: 'review',
  ARCHIVED: 'archived',
}

export const PROCESSING_STAGE_NAME = {
  [PROCESSING_STAGE.REGISTRATION]: '登记阶段',
  [PROCESSING_STAGE.DISPATCHED]: '已派发',
  [PROCESSING_STAGE.INSPECTION]: '督导核查',
  [PROCESSING_STAGE.CITY_MANAGER_CONFIRM]: '城市经理确认',
  [PROCESSING_STAGE.REVIEW]: '复核归档',
  [PROCESSING_STAGE.ARCHIVED]: '已归档',
}

export const TICKET_ACTIONS = {
  ACCEPT: 'accept',
  INSPECT: 'inspect',
  SUBMIT_TO_CITY_MANAGER: 'submit_to_city_manager',
  CITY_MANAGER_CONFIRM: 'city_manager_confirm',
  REVIEW_ARCHIVE: 'review_archive',
  REVIEW_REJECT: 'review_reject',
  CLOSE: 'close',
  RETURN: 'return',
  REOPEN: 'reopen',
  DISPATCH: 'dispatch',
}

export const TICKET_ACTION_NAME = {
  [TICKET_ACTIONS.ACCEPT]: '接单处理',
  [TICKET_ACTIONS.INSPECT]: '证据核查',
  [TICKET_ACTIONS.SUBMIT_TO_CITY_MANAGER]: '提交城市经理确认',
  [TICKET_ACTIONS.CITY_MANAGER_CONFIRM]: '城市经理确认',
  [TICKET_ACTIONS.REVIEW_ARCHIVE]: '复核归档',
  [TICKET_ACTIONS.REVIEW_REJECT]: '复核驳回',
  [TICKET_ACTIONS.CLOSE]: '关闭工单',
  [TICKET_ACTIONS.RETURN]: '退回补正',
  [TICKET_ACTIONS.REOPEN]: '重新打开',
  [TICKET_ACTIONS.DISPATCH]: '派单',
}

export const USER_ROLES = {
  REGISTRAR: 'complaint_registrar',
  SUPERVISOR: 'complaint_supervisor',
  REVIEWER: 'platform_reviewer',
  DISPATCH: 'dispatch_customer_service',
  INSPECTOR: 'service_inspector',
  CITY_MANAGER: 'city_manager',
}

export const USER_ROLE_NAME = {
  [USER_ROLES.REGISTRAR]: '投诉登记员',
  [USER_ROLES.SUPERVISOR]: '投诉审核主管',
  [USER_ROLES.REVIEWER]: '平台复核负责人',
  [USER_ROLES.DISPATCH]: '派单客服',
  [USER_ROLES.INSPECTOR]: '服务督导',
  [USER_ROLES.CITY_MANAGER]: '城市经理',
}

export const BATCH_ACTIONS = {
  DISPATCH: 'dispatch',
  CLOSE: 'close',
  RETURN: 'return',
}

export const BATCH_ACTION_NAME = {
  [BATCH_ACTIONS.DISPATCH]: '批量派单',
  [BATCH_ACTIONS.CLOSE]: '批量关闭',
  [BATCH_ACTIONS.RETURN]: '批量退回',
}

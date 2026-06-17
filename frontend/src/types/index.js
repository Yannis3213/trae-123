export const UserRole = {
  REIMBURSEMENT_STAFF: 'reimbursement_staff',
  COST_ACCOUNTANT: 'cost_accountant',
  FINANCE_MANAGER: 'finance_manager'
}

export const UserRoleLabel = {
  [UserRole.REIMBURSEMENT_STAFF]: '报销专员',
  [UserRole.COST_ACCOUNTANT]: '费用会计',
  [UserRole.FINANCE_MANAGER]: '财务经理'
}

export const PaymentStatus = {
  PENDING_ASSIGNMENT: 'pending_assignment',
  TRANSFERRED: 'transferred',
  REVISITED: 'revisited'
}

export const PaymentStatusLabel = {
  [PaymentStatus.PENDING_ASSIGNMENT]: '待分派',
  [PaymentStatus.TRANSFERRED]: '已转办',
  [PaymentStatus.REVISITED]: '已回访'
}

export const PaymentStatusType = {
  [PaymentStatus.PENDING_ASSIGNMENT]: 'warning',
  [PaymentStatus.TRANSFERRED]: 'primary',
  [PaymentStatus.REVISITED]: 'success'
}

export const ProcessStage = {
  PAYMENT_APPLICATION: 'payment_application',
  CONTRACT_MATCHING: 'contract_matching',
  BANK_WRITE_BACK: 'bank_write_back'
}

export const ProcessStageLabel = {
  [ProcessStage.PAYMENT_APPLICATION]: '付款申请',
  [ProcessStage.CONTRACT_MATCHING]: '合同匹配',
  [ProcessStage.BANK_WRITE_BACK]: '银企回写'
}

export const ActionType = {
  RECTIFY: 'rectify',
  PROCESS: 'process',
  REVIEW: 'review',
  ASSIGN: 'assign',
  TRANSFER: 'transfer',
  REVISIT: 'revisit',
  RETURN: 'return'
}

export const ActionTypeLabel = {
  [ActionType.RECTIFY]: '补正',
  [ActionType.PROCESS]: '办理',
  [ActionType.REVIEW]: '复核',
  [ActionType.ASSIGN]: '分派',
  [ActionType.TRANSFER]: '转办',
  [ActionType.REVISIT]: '回访',
  [ActionType.RETURN]: '退回'
}

export const ActionTypeColor = {
  [ActionType.RECTIFY]: 'warning',
  [ActionType.PROCESS]: 'primary',
  [ActionType.REVIEW]: 'success',
  [ActionType.ASSIGN]: 'primary',
  [ActionType.TRANSFER]: 'primary',
  [ActionType.REVISIT]: 'success',
  [ActionType.RETURN]: 'warning'
}

export const ImportResultStatus = {
  SUCCESS: 'success',
  FAILED: 'failed',
  PARTIAL: 'partial'
}

export const ImportResultStatusLabel = {
  [ImportResultStatus.SUCCESS]: '全部成功',
  [ImportResultStatus.FAILED]: '全部失败',
  [ImportResultStatus.PARTIAL]: '部分成功'
}

export const ImportResultStatusType = {
  [ImportResultStatus.SUCCESS]: 'success',
  [ImportResultStatus.FAILED]: 'danger',
  [ImportResultStatus.PARTIAL]: 'warning'
}

export const StageOrder = [
  ProcessStage.PAYMENT_APPLICATION,
  ProcessStage.CONTRACT_MATCHING,
  ProcessStage.BANK_WRITE_BACK
]

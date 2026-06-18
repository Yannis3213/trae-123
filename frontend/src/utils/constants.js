export const STATUS_MAP = {
  pending_verify: { label: '待核验', color: 'blue' },
  verify_failed: { label: '核验失败', color: 'red' },
  verify_completed: { label: '核验完成', color: 'green' },
}

export const STAGE_MAP = {
  booking: { label: '捕捞预约', color: 'geekblue' },
  sorting: { label: '分拣入库', color: 'purple' },
  sales: { label: '销售交接', color: 'cyan' },
}

export const ROLE_MAP = {
  pond_admin: { label: '塘口管理员' },
  water_engineer: { label: '水质工程师' },
  base_manager: { label: '基地负责人' },
}

export const ACTION_MAP = {
  submit: { label: '提交', type: 'default' },
  verify_pass: { label: '核验通过', type: 'primary' },
  verify_fail: { label: '核验失败', type: 'primary', danger: true },
  return: { label: '退回', type: 'default', danger: true },
  correct: { label: '补正', type: 'warning' },
  resubmit: { label: '重新提交', type: 'primary' },
  confirm: { label: '确认完成', type: 'primary' },
}

export const SOURCE_MAP = {
  online: { label: '线上录入' },
  import: { label: '批量导入' },
}

export const STATUS_OPTIONS = Object.entries(STATUS_MAP).map(([value, { label }]) => ({ value, label }))
export const STAGE_OPTIONS = Object.entries(STAGE_MAP).map(([value, { label }]) => ({ value, label }))
export const SOURCE_OPTIONS = Object.entries(SOURCE_MAP).map(([value, { label }]) => ({ value, label }))
export const ROLE_OPTIONS = Object.entries(ROLE_MAP).map(([value, { label }]) => ({ value, label }))

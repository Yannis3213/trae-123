export const STATUS = {
  PENDING_RECTIFY: '待补正',
  IN_PROGRESS: '办理中',
  UNDER_REVIEW: '复核中',
  COMPLETED: '已办结',
  ARCHIVED: '已归档'
}

export const STATUS_TEXT = {
  [STATUS.PENDING_RECTIFY]: '待补正',
  [STATUS.IN_PROGRESS]: '办理中',
  [STATUS.UNDER_REVIEW]: '复核中',
  [STATUS.COMPLETED]: '已办结',
  [STATUS.ARCHIVED]: '已归档'
}

export const STATUS_COLOR = {
  [STATUS.PENDING_RECTIFY]: 'warning',
  [STATUS.IN_PROGRESS]: 'processing',
  [STATUS.UNDER_REVIEW]: 'gold',
  [STATUS.COMPLETED]: 'success',
  [STATUS.ARCHIVED]: 'default'
}

export const ROLE = {
  CSM: 'CSM客户成功经理',
  CONSULTANT: 'DELIVERY交付顾问',
  LEADER: 'LEADER客户成功负责人'
}

export const ROLE_TEXT = {
  [ROLE.CSM]: 'CSM客户成功经理',
  [ROLE.CONSULTANT]: 'DELIVERY交付顾问',
  [ROLE.LEADER]: 'LEADER客户成功负责人'
}

export const PRIORITY = {
  HIGH: '高',
  MEDIUM: '中',
  LOW: '低'
}

export const PRIORITY_TEXT = {
  [PRIORITY.HIGH]: '高',
  [PRIORITY.MEDIUM]: '中',
  [PRIORITY.LOW]: '低'
}

export const PRIORITY_COLOR = {
  [PRIORITY.HIGH]: 'red',
  [PRIORITY.MEDIUM]: 'orange',
  [PRIORITY.LOW]: 'blue'
}

export const DEMO_ACCOUNTS = [
  { username: 'csm01', password: '123456', role: ROLE.CSM, name: '张三' },
  { username: 'delivery01', password: '123456', role: ROLE.CONSULTANT, name: '李四' },
  { username: 'leader01', password: '123456', role: ROLE.LEADER, name: '王五' }
]

export const STEP_STATUS = {
  WAIT: 'wait',
  PROCESS: 'process',
  FINISH: 'finish',
  ERROR: 'error'
}

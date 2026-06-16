const TOKEN_KEY = 'test_report_token'
const USER_KEY = 'test_report_user'

export const setToken = (token) => {
  localStorage.setItem(TOKEN_KEY, token)
}

export const getToken = () => {
  return localStorage.getItem(TOKEN_KEY)
}

export const removeToken = () => {
  localStorage.removeItem(TOKEN_KEY)
}

export const setUser = (user) => {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export const getUser = () => {
  const userStr = localStorage.getItem(USER_KEY)
  return userStr ? JSON.parse(userStr) : null
}

export const removeUser = () => {
  localStorage.removeItem(USER_KEY)
}

export const logout = () => {
  removeToken()
  removeUser()
}

export const isAuthenticated = () => {
  return !!getToken()
}

export const hasPermission = (action, stage) => {
  const user = getUser()
  if (!user) return false

  const rolePermissions = {
    sampler: {
      allowed_actions: ['创建报告单', '补正后重新提交'],
      allowed_stages: ['登记']
    },
    supervisor: {
      allowed_actions: ['派发任务'],
      allowed_stages: ['登记']
    },
    tester: {
      allowed_actions: ['录入检测数据', '补正后重新提交'],
      allowed_stages: ['实验检测']
    },
    checker: {
      allowed_actions: ['复核通过', '退回补正'],
      allowed_stages: ['数据复核']
    },
    issuer: {
      allowed_actions: ['出具报告'],
      allowed_stages: ['报告出具']
    },
    reviewer: {
      allowed_actions: ['派发任务', '复核通过', '退回补正', '出具报告'],
      allowed_stages: ['登记', '实验检测', '数据复核', '报告出具']
    }
  }

  const config = rolePermissions[user.role]
  if (!config) return false

  if (action && !config.allowed_actions.includes(action)) {
    return false
  }

  if (stage && !config.allowed_stages.includes(stage)) {
    return false
  }

  return true
}

export const getRoleName = (role) => {
  const roleNames = {
    sampler: '采样员',
    supervisor: '检测主管',
    reviewer: '项目负责人',
    tester: '实验检测员',
    checker: '数据复核员',
    issuer: '报告出具员'
  }
  return roleNames[role] || role
}

export const getStatusText = (status) => {
  const statusMap = {
    '待派发': '待派发',
    '处理中': '处理中',
    '已关闭': '已关闭'
  }
  return statusMap[status] || status
}

export const getStageText = (stage) => {
  const stageMap = {
    '登记': '登记',
    '实验检测': '实验检测',
    '数据复核': '数据复核',
    '报告出具': '报告出具'
  }
  return stageMap[stage] || stage || '未开始'
}

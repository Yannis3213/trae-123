export const CONFIG = {
  PORT: 8008,
  HOST: '0.0.0.0',
  JWT_SECRET: 'saas-cs-secret-key-2024',
  JWT_EXPIRES_IN: '24h',
  CORS_ORIGINS: ['http://localhost:3008', 'http://127.0.0.1:3008'],
  DB_PATH: './data/app.db',
  UPLOAD_DIR: './uploads'
}

export const ROLES = {
  CSM: 'csm',
  CONSULTANT: 'consultant',
  LEADER: 'leader'
}

export const ROLE_LABELS = {
  [ROLES.CSM]: '客户成功经理',
  [ROLES.CONSULTANT]: '交付顾问',
  [ROLES.LEADER]: '客户成功负责人'
}

export const STATUS = {
  PENDING_VERIFY: 'pending_verify',
  VERIFY_FAILED: 'verify_failed',
  VERIFY_DONE: 'verify_done'
}

export const STATUS_LABELS = {
  [STATUS.PENDING_VERIFY]: '待核验',
  [STATUS.VERIFY_FAILED]: '核验失败',
  [STATUS.VERIFY_DONE]: '核验完成'
}

export const MODULE_KEYS = {
  FEEDBACK: 'feedback',
  REVIEW: 'review',
  VISIT: 'visit'
}

export const MODULE_LABELS = {
  [MODULE_KEYS.FEEDBACK]: '需求反馈',
  [MODULE_KEYS.REVIEW]: '产品评审',
  [MODULE_KEYS.VISIT]: '发布回访'
}

export const STATUS_FLOW = {
  [ROLES.CSM]: {
    from: [STATUS.PENDING_VERIFY, STATUS.VERIFY_FAILED],
    to: STATUS.PENDING_VERIFY,
    nextRole: ROLES.CONSULTANT
  },
  [ROLES.CONSULTANT]: {
    from: [STATUS.PENDING_VERIFY, STATUS.VERIFY_FAILED],
    to: STATUS.PENDING_VERIFY,
    nextRole: ROLES.LEADER
  },
  [ROLES.LEADER]: {
    from: [STATUS.PENDING_VERIFY],
    to: STATUS.VERIFY_DONE,
    nextRole: null
  }
}

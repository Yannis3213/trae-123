export const CONFIG = {
  PORT: 8009,
  CORS_ORIGIN: 'http://localhost:3009',
  JWT_SECRET: 'dish-verification-secret-key-2024',
  JWT_EXPIRES_IN: '24h',
  DB_PATH: './backend/data/dish_verification.db',
  UPLOAD_PATH: './backend/uploads',
  PASSWORD_SALT: 10,
} as const;

export const STATUS_TRANSITIONS: Record<string, { 
  to: string; 
  allowedRoles: string[];
  requiredEvidence?: string[];
}> = {
  'DRAFT_SUBMIT': {
    to: 'PENDING_VERIFY',
    allowedRoles: ['STORE_MANAGER'],
    requiredEvidence: ['dish_name', 'dish_category'],
  },
  'PENDING_SUBMIT_SUBMIT': {
    to: 'PENDING_VERIFY',
    allowedRoles: ['STORE_MANAGER'],
    requiredEvidence: ['dish_name', 'dish_category'],
  },
  'PENDING_VERIFY_VERIFY': {
    to: 'PENDING_REVIEW',
    allowedRoles: ['QC_SPECIALIST'],
    requiredEvidence: ['MENU', 'PRICE'],
  },
  'PENDING_VERIFY_REJECT': {
    to: 'REJECTED',
    allowedRoles: ['QC_SPECIALIST'],
  },
  'REJECTED_SUBMIT': {
    to: 'PENDING_VERIFY',
    allowedRoles: ['STORE_MANAGER'],
  },
  'PENDING_REVIEW_REVIEW': {
    to: 'ARCHIVED',
    allowedRoles: ['OPERATIONS_MANAGER'],
    requiredEvidence: ['MENU', 'PRICE', 'STORE'],
  },
  'PENDING_REVIEW_REJECT': {
    to: 'REJECTED',
    allowedRoles: ['OPERATIONS_MANAGER'],
  },
};

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  PENDING_SUBMIT: '待提交',
  PENDING_VERIFY: '待核验',
  VERIFIED: '核验通过',
  PENDING_REVIEW: '待复核',
  ARCHIVED: '已归档',
  REJECTED: '已退回',
  EXCEPTION: '异常',
};

export const PRIORITY_LABELS: Record<string, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  URGENT: '紧急',
};

export const ROLE_LABELS: Record<string, string> = {
  STORE_MANAGER: '门店店长',
  QC_SPECIALIST: '品控专员',
  OPERATIONS_MANAGER: '营运经理',
};

export enum ReceiptStatus {
  DRAFT = 'DRAFT',
  PENDING_SIGN = 'PENDING_SIGN',
  EXCEPTION_RETURN = 'EXCEPTION_RETURN',
  SIGN_COMPLETED = 'SIGN_COMPLETED',
  ARCHIVED = 'ARCHIVED'
}

export const StatusMap: Record<string, { label: string; type: string; color: string }> = {
  [ReceiptStatus.DRAFT]: { label: '草稿', type: 'info', color: '#909399' },
  [ReceiptStatus.PENDING_SIGN]: { label: '待签收', type: 'primary', color: '#1d4ed8' },
  [ReceiptStatus.EXCEPTION_RETURN]: { label: '异常回传', type: 'danger', color: '#dc2626' },
  [ReceiptStatus.SIGN_COMPLETED]: { label: '签收完成', type: 'success', color: '#16a34a' },
  [ReceiptStatus.ARCHIVED]: { label: '归档', type: 'info', color: '#6b7280' }
}

export enum Priority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export const PriorityMap: Record<string, { label: string; type: string; color: string }> = {
  [Priority.LOW]: { label: '低', type: 'info', color: '#909399' },
  [Priority.MEDIUM]: { label: '中', type: 'primary', color: '#3b82f6' },
  [Priority.HIGH]: { label: '高', type: 'warning', color: '#f97316' },
  [Priority.URGENT]: { label: '紧急', type: 'danger', color: '#dc2626' }
}

export enum ExceptionTag {
  MISSING_MATERIALS = 'MISSING_MATERIALS',
  TIMEOUT = 'TIMEOUT',
  RETURNED_CORRECTION = 'RETURNED_CORRECTION',
  STATUS_CONFLICT = 'STATUS_CONFLICT',
  OTHER = 'OTHER'
}

export const ExceptionTagMap: Record<string, { label: string; type: string; color: string }> = {
  [ExceptionTag.MISSING_MATERIALS]: { label: '缺材料', type: 'warning', color: '#e6a23c' },
  [ExceptionTag.TIMEOUT]: { label: '超时逾期', type: 'danger', color: '#f56c6c' },
  [ExceptionTag.RETURNED_CORRECTION]: { label: '退回补正', type: 'danger', color: '#dc2626' },
  [ExceptionTag.STATUS_CONFLICT]: { label: '状态冲突', type: 'warning', color: '#f97316' },
  [ExceptionTag.OTHER]: { label: '其他', type: 'info', color: '#909399' }
}

export enum Role {
  WINDOW_CLERK = 'WINDOW_CLERK',
  APPROVAL_OFFICER = 'APPROVAL_OFFICER',
  HALL_MANAGER = 'HALL_MANAGER'
}

export const RoleMap: Record<string, { label: string; desc: string; username: string; password: string }> = {
  [Role.WINDOW_CLERK]: { 
    label: '窗口受理员', 
    desc: '负责单据提交、补正重提',
    username: 'clerk01',
    password: '123456'
  },
  [Role.APPROVAL_OFFICER]: { 
    label: '审批科员', 
    desc: '负责签收、异常回传处理',
    username: 'officer01',
    password: '123456'
  },
  [Role.HALL_MANAGER]: { 
    label: '大厅负责人', 
    desc: '负责归档确认、全流程管理',
    username: 'manager01',
    password: '123456'
  }
}

export enum BatchStatus {
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS',
  FAILED = 'FAILED'
}

export const BatchStatusMap: Record<string, { label: string; type: string; color: string }> = {
  [BatchStatus.PROCESSING]: { label: '处理中', type: 'warning', color: '#e6a23c' },
  [BatchStatus.COMPLETED]: { label: '全部成功', type: 'success', color: '#67c23a' },
  [BatchStatus.PARTIAL_SUCCESS]: { label: '部分成功', type: 'warning', color: '#f97316' },
  [BatchStatus.FAILED]: { label: '全部失败', type: 'danger', color: '#f56c6c' }
}

export const CertificateTypes = [
  '居民身份证',
  '户口簿',
  '结婚证',
  '离婚证',
  '不动产权证',
  '营业执照',
  '驾驶证',
  '护照',
  '社保卡',
  '出生医学证明'
]

import { defineStore } from 'pinia'
import { ref } from 'vue'

export const APPLICATION_STATUS = {
  PENDING_SUBMIT: 'pending_submit',
  PENDING_ACCEPT: 'pending_accept',
  ACCEPTED: 'accepted',
  VERIFIED: 'verified',
  ARCHIVED: 'archived',
  RETURNED: 'returned',
  REJECTED: 'rejected'
}

export const STATUS_LABELS = {
  [APPLICATION_STATUS.PENDING_SUBMIT]: '待提交',
  [APPLICATION_STATUS.PENDING_ACCEPT]: '待接单',
  [APPLICATION_STATUS.ACCEPTED]: '处理中',
  [APPLICATION_STATUS.VERIFIED]: '已核验',
  [APPLICATION_STATUS.ARCHIVED]: '已归档',
  [APPLICATION_STATUS.RETURNED]: '已退回',
  [APPLICATION_STATUS.REJECTED]: '已驳回'
}

export const STATUS_LIST = [
  { value: APPLICATION_STATUS.PENDING_SUBMIT, label: STATUS_LABELS[APPLICATION_STATUS.PENDING_SUBMIT] },
  { value: APPLICATION_STATUS.PENDING_ACCEPT, label: STATUS_LABELS[APPLICATION_STATUS.PENDING_ACCEPT] },
  { value: APPLICATION_STATUS.ACCEPTED, label: STATUS_LABELS[APPLICATION_STATUS.ACCEPTED] },
  { value: APPLICATION_STATUS.VERIFIED, label: STATUS_LABELS[APPLICATION_STATUS.VERIFIED] },
  { value: APPLICATION_STATUS.ARCHIVED, label: STATUS_LABELS[APPLICATION_STATUS.ARCHIVED] },
  { value: APPLICATION_STATUS.RETURNED, label: STATUS_LABELS[APPLICATION_STATUS.RETURNED] },
  { value: APPLICATION_STATUS.REJECTED, label: STATUS_LABELS[APPLICATION_STATUS.REJECTED] }
]

export const EXCEPTION_TYPES = [
  { value: 'material', label: '材料缺失' },
  { value: 'permission', label: '权限问题' },
  { value: 'time', label: '时间冲突' },
  { value: 'status', label: '状态异常' }
]

export const PRIORITY = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low'
}

export const PRIORITY_LABELS = {
  [PRIORITY.HIGH]: '高',
  [PRIORITY.MEDIUM]: '中',
  [PRIORITY.LOW]: '低'
}

const mockApplications = []

export const useApplicationStore = defineStore('application', () => {
  const applications = ref([...mockApplications])
  const currentApplication = ref(null)
  const selectedIds = ref([])
  const pagination = ref({
    page: 1,
    pageSize: 10,
    total: 0
  })

  const setCurrent = (app) => {
    currentApplication.value = app
  }

  const clearSelection = () => {
    selectedIds.value = []
  }

  return {
    applications,
    currentApplication,
    selectedIds,
    pagination,
    setCurrent,
    clearSelection
  }
})

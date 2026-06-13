import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const APPLICATION_STATUS = {
  DRAFT: 'draft',
  PENDING_ACCEPT: 'pending_accept',
  ACCEPTED: 'accepted',
  VERIFIED: 'verified',
  ARCHIVED: 'archived',
  RETURNED: 'returned',
  REJECTED: 'rejected'
}

export const STATUS_LABELS = {
  [APPLICATION_STATUS.DRAFT]: '草稿',
  [APPLICATION_STATUS.PENDING_ACCEPT]: '待接单',
  [APPLICATION_STATUS.ACCEPTED]: '处理中',
  [APPLICATION_STATUS.VERIFIED]: '已核验',
  [APPLICATION_STATUS.ARCHIVED]: '已归档',
  [APPLICATION_STATUS.RETURNED]: '已退回',
  [APPLICATION_STATUS.REJECTED]: '已驳回'
}

export const STATUS_LIST = [
  { value: APPLICATION_STATUS.DRAFT, label: STATUS_LABELS[APPLICATION_STATUS.DRAFT] },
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

const mockApplications = [
  {
    id: 'MA20240001',
    studentName: '李明',
    grade: '三年级',
    className: '3班',
    course: '数学',
    type: 'leave_makeup',
    reason: '生病请假',
    priority: PRIORITY.HIGH,
    status: APPLICATION_STATUS.PENDING_ACCEPT,
    owner: '张老师',
    deadline: '2024-06-20',
    createTime: '2024-06-10 09:30:00',
    leaveHours: 4,
    makeupHours: 4,
    verified: false,
    parentConfirmed: false
  },
  {
    id: 'MA20240002',
    studentName: '王小花',
    grade: '五年级',
    className: '1班',
    course: '英语',
    type: 'hour_writeoff',
    reason: '转校核销',
    priority: PRIORITY.MEDIUM,
    status: APPLICATION_STATUS.ACCEPTED,
    owner: '李老师',
    deadline: '2024-06-18',
    createTime: '2024-06-09 14:20:00',
    leaveHours: 0,
    makeupHours: 8,
    verified: true,
    parentConfirmed: false
  },
  {
    id: 'MA20240003',
    studentName: '赵强',
    grade: '二年级',
    className: '2班',
    course: '语文',
    type: 'leave_makeup',
    reason: '家庭原因请假',
    priority: PRIORITY.LOW,
    status: APPLICATION_STATUS.VERIFIED,
    owner: '王老师',
    deadline: '2024-06-25',
    createTime: '2024-06-08 10:15:00',
    leaveHours: 2,
    makeupHours: 2,
    verified: true,
    parentConfirmed: true
  },
  {
    id: 'MA20240004',
    studentName: '陈思雨',
    grade: '四年级',
    className: '4班',
    course: '物理',
    type: 'hour_writeoff',
    reason: '退课核销剩余课时',
    priority: PRIORITY.HIGH,
    status: APPLICATION_STATUS.PENDING_ACCEPT,
    owner: '张老师',
    deadline: '2024-06-15',
    createTime: '2024-06-11 16:45:00',
    leaveHours: 0,
    makeupHours: 12,
    verified: false,
    parentConfirmed: false
  }
]

export const useApplicationStore = defineStore('application', () => {
  const applications = ref([...mockApplications])
  const currentApplication = ref(null)
  const selectedIds = ref([])
  const filters = ref({
    keyword: '',
    owner: '',
    priority: '',
    status: '',
    deadlineRange: []
  })
  const pagination = ref({
    page: 1,
    pageSize: 10,
    total: mockApplications.length
  })

  const filteredApplications = computed(() => {
    let result = [...applications.value]
    if (filters.value.keyword) {
      const kw = filters.value.keyword.toLowerCase()
      result = result.filter(a =>
        a.id.toLowerCase().includes(kw) ||
        a.studentName.toLowerCase().includes(kw) ||
        a.course.toLowerCase().includes(kw)
      )
    }
    if (filters.value.owner) {
      result = result.filter(a => a.owner === filters.value.owner)
    }
    if (filters.value.priority) {
      result = result.filter(a => a.priority === filters.value.priority)
    }
    if (filters.value.status) {
      result = result.filter(a => a.status === filters.value.status)
    }
    return result
  })

  const statistics = computed(() => ({
    total: applications.value.length,
    pending_accept: applications.value.filter(a => a.status === APPLICATION_STATUS.PENDING_ACCEPT).length,
    accepted: applications.value.filter(a => a.status === APPLICATION_STATUS.ACCEPTED).length,
    archived: applications.value.filter(a => a.status === APPLICATION_STATUS.ARCHIVED).length,
    warning: applications.value.filter(a => {
      const daysLeft = Math.ceil((new Date(a.deadline) - new Date()) / (1000 * 60 * 60 * 24))
      return daysLeft <= 2 && !['archived', 'rejected'].includes(a.status)
    }).length
  }))

  const setCurrent = (app) => {
    currentApplication.value = app
  }

  const updateStatus = (id, status) => {
    const idx = applications.value.findIndex(a => a.id === id)
    if (idx !== -1) {
      applications.value[idx].status = status
    }
  }

  const toggleSelection = (id) => {
    const idx = selectedIds.value.indexOf(id)
    if (idx === -1) {
      selectedIds.value.push(id)
    } else {
      selectedIds.value.splice(idx, 1)
    }
  }

  const clearSelection = () => {
    selectedIds.value = []
  }

  const setFilters = (newFilters) => {
    filters.value = { ...filters.value, ...newFilters }
    pagination.value.page = 1
  }

  const addApplication = (app) => {
    applications.value.unshift({
      ...app,
      id: `MA${Date.now()}`,
      createTime: new Date().toLocaleString('zh-CN')
    })
    pagination.value.total = applications.value.length
  }

  return {
    applications,
    currentApplication,
    selectedIds,
    filters,
    pagination,
    filteredApplications,
    statistics,
    setCurrent,
    updateStatus,
    toggleSelection,
    clearSelection,
    setFilters,
    addApplication
  }
})

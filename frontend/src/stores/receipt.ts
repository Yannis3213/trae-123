import { defineStore } from 'pinia'
import { ref, reactive, computed } from 'vue'
import { ReceiptStatus, Priority, ExceptionTag } from '@/utils/constants'

export interface ReceiptFilter {
  keyword: string
  status: ReceiptStatus | ''
  priority: Priority | ''
  exceptionTag: ExceptionTag | ''
  deadlineStart: string
  deadlineEnd: string
  responsiblePerson: string
  currentHandler: string
  batchNo: string
  page: number
  pageSize: number
}

export const useReceiptStore = defineStore('receipt', () => {
  const filters = reactive<ReceiptFilter>({
    keyword: '',
    status: '',
    priority: '',
    exceptionTag: '',
    deadlineStart: '',
    deadlineEnd: '',
    responsiblePerson: '',
    currentHandler: '',
    batchNo: '',
    page: 1,
    pageSize: 10
  })

  const selectedIds = ref<string[]>([])
  const listLoading = ref(false)
  const batchLoading = ref(false)

  const hasSelection = computed(() => selectedIds.value.length > 0)
  const selectionCount = computed(() => selectedIds.value.length)

  function resetFilters() {
    filters.keyword = ''
    filters.status = ''
    filters.priority = ''
    filters.exceptionTag = ''
    filters.deadlineStart = ''
    filters.deadlineEnd = ''
    filters.responsiblePerson = ''
    filters.currentHandler = ''
    filters.batchNo = ''
    filters.page = 1
  }

  function setFilters(partial: Partial<ReceiptFilter>) {
    Object.assign(filters, partial)
  }

  function syncFromQuery(query: Record<string, any>) {
    if (query.keyword) filters.keyword = String(query.keyword)
    if (query.status) filters.status = query.status as ReceiptStatus
    if (query.priority) filters.priority = query.priority as Priority
    if (query.exceptionTag) filters.exceptionTag = query.exceptionTag as ExceptionTag
    if (query.deadlineStart) filters.deadlineStart = String(query.deadlineStart)
    if (query.deadlineEnd) filters.deadlineEnd = String(query.deadlineEnd)
    if (query.responsiblePerson) filters.responsiblePerson = String(query.responsiblePerson)
    if (query.currentHandler) filters.currentHandler = String(query.currentHandler)
    if (query.batchNo) filters.batchNo = String(query.batchNo)
    if (query.page) filters.page = Number(query.page)
    if (query.pageSize) filters.pageSize = Number(query.pageSize)
  }

  function toQueryParams(): Record<string, string> {
    const params: Record<string, string> = {}
    if (filters.keyword) params.keyword = filters.keyword
    if (filters.status) params.status = filters.status
    if (filters.priority) params.priority = filters.priority
    if (filters.exceptionTag) params.exceptionTag = filters.exceptionTag
    if (filters.deadlineStart) params.deadlineStart = filters.deadlineStart
    if (filters.deadlineEnd) params.deadlineEnd = filters.deadlineEnd
    if (filters.responsiblePerson) params.responsiblePerson = filters.responsiblePerson
    if (filters.currentHandler) params.currentHandler = filters.currentHandler
    if (filters.batchNo) params.batchNo = filters.batchNo
    if (filters.page > 1) params.page = String(filters.page)
    if (filters.pageSize !== 10) params.pageSize = String(filters.pageSize)
    return params
  }

  function toggleSelection(id: string) {
    const idx = selectedIds.value.indexOf(id)
    if (idx >= 0) {
      selectedIds.value.splice(idx, 1)
    } else {
      selectedIds.value.push(id)
    }
  }

  function setSelection(ids: string[]) {
    selectedIds.value = ids
  }

  function clearSelection() {
    selectedIds.value = []
  }

  return {
    filters,
    selectedIds,
    listLoading,
    batchLoading,
    hasSelection,
    selectionCount,
    resetFilters,
    setFilters,
    syncFromQuery,
    toQueryParams,
    toggleSelection,
    setSelection,
    clearSelection
  }
})

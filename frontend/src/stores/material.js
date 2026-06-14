import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'

export const useMaterialStore = defineStore('material', () => {
  const filters = reactive({
    status: '',
    caseNo: '',
    batchNo: '',
    startTime: '',
    endTime: ''
  })

  const pagination = reactive({
    page: 1,
    pageSize: 10,
    total: 0
  })

  const selectedIds = ref([])

  function setFilters(newFilters) {
    Object.assign(filters, newFilters)
    pagination.page = 1
  }

  function resetFilters() {
    filters.status = ''
    filters.caseNo = ''
    filters.batchNo = ''
    filters.startTime = ''
    filters.endTime = ''
    pagination.page = 1
  }

  function setPagination(page, pageSize) {
    pagination.page = page
    pagination.pageSize = pageSize
  }

  function setTotal(total) {
    pagination.total = total
  }

  function setSelectedIds(ids) {
    selectedIds.value = ids
  }

  return {
    filters,
    pagination,
    selectedIds,
    setFilters,
    resetFilters,
    setPagination,
    setTotal,
    setSelectedIds
  }
})

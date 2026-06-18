import { defineStore } from 'pinia'
import type { GuideDispatch, DispatchListParams, DispatchListResponse, BatchResult, DispatchStatus, ExpiryStatus, StatsData } from '~/types'

export const useDispatchStore = defineStore('dispatch', {
  state: () => ({
    list: [] as GuideDispatch[],
    total: 0,
    currentPage: 1,
    pageSize: 20,
    loading: false,
    needRefresh: false,
    filters: {
      status: undefined as DispatchStatus | undefined,
      expiry_status: undefined as ExpiryStatus | undefined,
      guide_name: '',
      group_no: '',
      date_from: '',
      date_to: ''
    },
    selectedIds: [] as number[],
    batchResults: [] as BatchResult[],
    showBatchModal: false,
    batchLoading: false
  }),

  getters: {
    isAllSelected: (state) => state.list.length > 0 && state.selectedIds.length === state.list.length,
    hasSelected: (state) => state.selectedIds.length > 0,
    listParams(): DispatchListParams {
      const params: DispatchListParams = {
        page: this.currentPage,
        page_size: this.pageSize
      }
      if (this.filters.status) params.status = this.filters.status
      if (this.filters.expiry_status) params.expiry_status = this.filters.expiry_status
      if (this.filters.guide_name) params.guide_name = this.filters.guide_name
      if (this.filters.group_no) params.group_no = this.filters.group_no
      if (this.filters.date_from) params.date_from = this.filters.date_from
      if (this.filters.date_to) params.date_to = this.filters.date_to
      return params
    }
  },

  actions: {
    async loadDispatches() {
      await this.fetchList()
    },

    async refreshIfNeeded() {
      if (this.needRefresh || this.list.length === 0) {
        this.needRefresh = false
        await this.fetchList()
      }
    },

    markNeedRefresh() {
      this.needRefresh = true
    },

    async fetchList() {
      this.loading = true
      try {
        const { useApi } = await import('~/composables/useApi')
        const api = useApi()
        const res = await api.get<DispatchListResponse>('/dispatches', this.listParams as any)
        this.list = res.data
        this.total = res.total
      } catch {
        this.list = []
        this.total = 0
      } finally {
        this.loading = false
      }
    },

    async batchSubmit() {
      await this._batchAction('/dispatches/batch-submit', { ids: this.selectedIds })
    },

    async batchReturn() {
      const reason = prompt('请输入退回原因')
      if (reason === null) return
      await this._batchAction('/dispatches/batch-return', { ids: this.selectedIds, reason })
    },

    async _batchAction(url: string, body: any) {
      if (this.selectedIds.length === 0) return
      this.batchLoading = true
      try {
        const { useApi } = await import('~/composables/useApi')
        const api = useApi()
        const res = await api.post<{ results: BatchResult[] }>(url, body)
        this.batchResults = res.results
        this.showBatchModal = true
        this.selectedIds = []
        await this.fetchList()
      } catch {
        this.batchResults = []
      } finally {
        this.batchLoading = false
      }
    },

    toggleSelect(id: number) {
      const idx = this.selectedIds.indexOf(id)
      if (idx >= 0) {
        this.selectedIds.splice(idx, 1)
      } else {
        this.selectedIds.push(id)
      }
    },

    toggleSelectAll() {
      if (this.isAllSelected) {
        this.selectedIds = []
      } else {
        this.selectedIds = this.list.map((d) => d.id)
      }
    },

    resetFilters() {
      this.filters = {
        status: undefined,
        expiry_status: undefined,
        guide_name: '',
        group_no: '',
        date_from: '',
        date_to: ''
      }
      this.currentPage = 1
    },

    setPage(page: number) {
      this.currentPage = page
    }
  }
})

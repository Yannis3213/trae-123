import { defineStore } from 'pinia'
import type { BillingChange, Attachment, ProcessingRecord, AuditTrail, ExceptionReason, BatchResultDetail } from '~/types'

export const useBillingStore = defineStore('billing', {
  state: () => ({
    items: [] as BillingChange[],
    currentItem: null as (BillingChange | null),
    attachments: [] as Attachment[],
    processingRecords: [] as ProcessingRecord[],
    auditTrails: [] as AuditTrail[],
    exceptionReasons: [] as ExceptionReason[],
    statistics: null as any,
    expirationStats: [] as any[],
    batchResults: [] as BatchResultDetail[],
    loading: false,
    total: 0,
    refreshTrigger: 0
  }),

  actions: {
    async fetchList(params: Record<string, any> = {}) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const query = new URLSearchParams(params).toString()
        const response = await $fetch<any>(`${config.public.apiBase}/billing-changes?${query}`, {
          headers: {
            'Authorization': `Bearer ${auth.token}`
          }
        })
        this.items = response.items
        this.total = response.total
        return response
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async fetchDetail(id: string) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const response = await $fetch<any>(`${config.public.apiBase}/billing-changes/${id}`, {
          headers: {
            'Authorization': `Bearer ${auth.token}`
          }
        })
        this.currentItem = response.billing_change
        this.attachments = response.attachments
        this.processingRecords = response.processing_records
        this.exceptionReasons = response.exception_reasons
        return response
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async create(data: any) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const result = await $fetch(`${config.public.apiBase}/billing-changes`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body: data
        })
        this.refreshTrigger++
        return result
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async verify(id: string, data: { pass: boolean; comments: string; version: number }) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const result = await $fetch<any>(`${config.public.apiBase}/billing-changes/${id}/verify`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body: data
        })
        this.refreshTrigger++
        return result
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async review(id: string, data: { pass: boolean; comments: string; version: number }) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const result = await $fetch<any>(`${config.public.apiBase}/billing-changes/${id}/review`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body: data
        })
        this.refreshTrigger++
        return result
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async returnBilling(id: string, data: { comments: string; version: number }) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const result = await $fetch<any>(`${config.public.apiBase}/billing-changes/${id}/return`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body: data
        })
        this.refreshTrigger++
        return result
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async batchVerify(ids: string[], pass: boolean, comments: string, versionMap?: Record<string, number>) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const body: Record<string, any> = { ids, pass, comments }
        if (versionMap && Object.keys(versionMap).length > 0) {
          body.version_map = versionMap
        }
        const response = await $fetch<any>(`${config.public.apiBase}/billing-changes/batch-verify`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body
        })
        this.batchResults = response.results
        this.refreshTrigger++
        return response
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async batchReview(ids: string[], pass: boolean, comments: string, versionMap?: Record<string, number>) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const body: Record<string, any> = { ids, pass, comments }
        if (versionMap && Object.keys(versionMap).length > 0) {
          body.version_map = versionMap
        }
        const response = await $fetch<any>(`${config.public.apiBase}/billing-changes/batch-review`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body
        })
        this.batchResults = response.results
        this.refreshTrigger++
        return response
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async batchExpiration(ids: string[], comments: string, versionMap?: Record<string, number>) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const body: Record<string, any> = { ids, pass: true, comments }
        if (versionMap && Object.keys(versionMap).length > 0) {
          body.version_map = versionMap
        }
        const response = await $fetch<any>(`${config.public.apiBase}/billing-changes/batch-expiration`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${auth.token}`
          },
          body
        })
        this.batchResults = response.results
        this.refreshTrigger++
        return response
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async fetchAuditTrails(id: string) {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const trails = await $fetch<AuditTrail[]>(`${config.public.apiBase}/billing-changes/${id}/audit-trails`, {
          headers: {
            'Authorization': `Bearer ${auth.token}`
          }
        })
        this.auditTrails = trails
        return trails
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async fetchStatistics() {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const stats = await $fetch<any>(`${config.public.apiBase}/billing-changes/statistics`, {
          headers: {
            'Authorization': `Bearer ${auth.token}`
          }
        })
        this.statistics = stats
        return stats
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    },

    async fetchExpirationStats() {
      this.loading = true
      try {
        const auth = useAuthStore()
        const config = useRuntimeConfig()
        const stats = await $fetch<any[]>(`${config.public.apiBase}/billing-changes/expiration-stats`, {
          headers: {
            'Authorization': `Bearer ${auth.token}`
          }
        })
        const converted = stats.map((s: any) => ({
          ...s,
          type: s.group,
          name: s.group === 'expired' ? '逾期' : s.group === 'soon' ? '临期' : '正常'
        }))
        this.expirationStats = converted
        return converted
      } catch (error: any) {
        throw error
      } finally {
        this.loading = false
      }
    }
  }
})

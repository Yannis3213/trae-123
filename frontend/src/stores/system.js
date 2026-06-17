import { defineStore } from 'pinia'
import { getSystemInfo, getStorageItem, setStorageItem, removeStorageItem } from '@/api'

const STORAGE_KEY_SYSTEM = 'system_info'
const FALLBACK_SYSTEM = {
  system_name: '财务共享中心-批量导入后校验付款申请单系统',
  system_code: 'fsc_payment_verify',
  role_default_status: {
    reimbursement_staff: 'pending_assignment',
    cost_accountant: 'transferred',
    finance_manager: 'revisited'
  },
  role_description: {
    reimbursement_staff: '报销专员 - 初始队列',
    cost_accountant: '费用会计 - 中段处理',
    finance_manager: '财务经理 - 最终复核'
  },
  statuses: {
    pending_assignment: '待分派',
    transferred: '已转办',
    revisited: '已回访'
  }
}

const parseCached = () => {
  try {
    const raw = getStorageItem(STORAGE_KEY_SYSTEM)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (data && data.system_name && data.role_default_status) return data
  } catch (_) {}
  return null
}

export const useSystemStore = defineStore('system', {
  state: () => {
    const cached = parseCached() || FALLBACK_SYSTEM
    return {
      systemName: cached.system_name,
      systemCode: cached.system_code,
      roleDefaultStatus: cached.role_default_status || {},
      roleDescription: cached.role_description || {},
      statuses: cached.statuses || {},
      loaded: !!parseCached()
    }
  },
  getters: {
    shortName: (state) => {
      const n = state.systemName || ''
      const idx = n.indexOf('-')
      return idx > 0 ? n.substring(0, idx) : n
    },
    subTitle: (state) => {
      const n = state.systemName || ''
      const idx = n.indexOf('-')
      return idx > 0 ? n.substring(idx + 1) : ''
    },
    statusLabel: (state) => (key) => state.statuses?.[key] || key || '',
    roleDefault: (state) => (role) =>
      state.roleDefaultStatus?.[role] || 'pending_assignment',
    roleDesc: (state) => (role) =>
      state.roleDescription?.[role] || role || ''
  },
  actions: {
    async ensureLoaded(force = false) {
      if (this.loaded && !force) return this.$state
      try {
        const data = await getSystemInfo()
        this.systemName = data.system_name
        this.systemCode = data.system_code
        this.roleDefaultStatus = data.role_default_status || {}
        this.roleDescription = data.role_description || {}
        this.statuses = data.statuses || {}
        this.loaded = true
        setStorageItem(STORAGE_KEY_SYSTEM, JSON.stringify(data))
      } catch (err) {
        // 网络异常时使用缓存或兜底值
        if (!this.loaded) {
          const fb = FALLBACK_SYSTEM
          this.systemName = fb.system_name
          this.systemCode = fb.system_code
          this.roleDefaultStatus = fb.role_default_status
          this.roleDescription = fb.role_description
          this.statuses = fb.statuses
        }
      }
      return this.$state
    },
    clearCache() {
      this.loaded = false
      removeStorageItem(STORAGE_KEY_SYSTEM)
    }
  }
})

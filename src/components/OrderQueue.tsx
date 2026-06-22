import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus, FileText, Filter, ChevronLeft, ChevronRight } from 'lucide-react'
import { useOrderStore } from '@/store/order'
import { useAuthStore } from '@/store/auth'
import StatusBadge, { STATUS_BORDER_COLORS } from '@/components/StatusBadge'
import BatchActionBar from '@/components/BatchActionBar'
import OrderCreateModal from '@/components/OrderCreateModal'
import EvidenceDrawer from '@/components/EvidenceDrawer'
import RoleGuard from '@/components/RoleGuard'
import AbnormalSamples from '@/components/AbnormalSamples'
import { api } from '@/api/client'
import type { EvidenceSummary, FailureType } from '@/types'

const STATUS_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'pending_verify', label: '待核验' },
  { value: 'verify_failed', label: '核验失败' },
  { value: 'verify_passed', label: '核验完成' },
  { value: 'reviewed', label: '已复核' },
  { value: 'archived', label: '已归档' },
]

const FAILURE_TYPE_OPTIONS = [
  { value: '', label: '全部失败类型' },
  { value: 'missing_material', label: '缺材料' },
  { value: 'overdue', label: '逾期' },
  { value: 'returned', label: '退回' },
  { value: 'concurrent_conflict', label: '并发冲突' },
]

const ABNORMAL_TAGS = [
  { value: 'missing_material', label: '缺材料', color: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
  { value: 'overdue', label: '逾期', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
  { value: 'returned', label: '退回', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  { value: 'concurrent_conflict', label: '并发冲突', color: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
]

const FAILURE_TYPE_LABELS: Record<FailureType, { label: string; className: string }> = {
  missing_material: { label: '缺材料', className: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
  overdue: { label: '逾期', className: 'bg-red-500/20 text-red-400 border-red-500/30' },
  returned: { label: '退回', className: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  concurrent_conflict: { label: '并发冲突', className: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
}

export default function OrderQueue() {
  const {
    orders, total, filters, page, pageSize, selectedIds, loading,
    fetchOrders, setFilter, toggleSelect, toggleSelectAll, clearSelection, setPage,
  } = useOrderStore()
  const canAction = useAuthStore((s) => s.canAction)
  const navigate = useNavigate()

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [evidenceDrawerOpen, setEvidenceDrawerOpen] = useState(false)
  const [evidenceOrderId, setEvidenceOrderId] = useState<number | null>(null)
  const [evidences, setEvidences] = useState<EvidenceSummary[]>([])
  const [evidenceLoading, setEvidenceLoading] = useState(false)

  useEffect(() => {
    fetchOrders()
  }, [filters, page])

  const openEvidence = async (orderId: number) => {
    setEvidenceOrderId(orderId)
    setEvidenceDrawerOpen(true)
    setEvidenceLoading(true)
    try {
      const res = await api.getEvidence(orderId)
      setEvidences(res)
    } catch {
      setEvidences([])
    } finally {
      setEvidenceLoading(false)
    }
  }

  const totalPages = Math.ceil(total / pageSize)
  const selectableOrders = orders.filter(o => !o.is_demo)
  const allSelected = selectableOrders.length > 0 && selectableOrders.every(o => selectedIds.has(o.id))

  const handleToggleSelectAll = () => {
    const selectableIds = selectableOrders.map(o => o.id)
    if (allSelected) {
      clearSelection()
    } else {
      useOrderStore.setState({ selectedIds: new Set(selectableIds) })
    }
  }

  const handleToggleSelect = (id: number, isDemo: boolean | undefined) => {
    if (isDemo) return
    toggleSelect(id)
  }

  return (
    <div className="pb-16">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-white">采购单队列</h1>
        <RoleGuard allowedRoles={['registrar']}>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm px-4 py-2 rounded-lg flex items-center gap-1.5 transition-colors"
          >
            <Plus size={16} />
            新建采购单
          </button>
        </RoleGuard>
      </div>

      <AbnormalSamples />

      <div className="bg-gray-800 rounded-xl p-4 mb-4 border border-gray-700">
        <div className="flex items-center gap-3 flex-wrap mb-3">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-gray-400" />
            <select
              value={filters.status}
              onChange={(e) => setFilter('status', e.target.value)}
              className="bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={filters.failure_type}
              onChange={(e) => setFilter('failure_type', e.target.value)}
              className="bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {FAILURE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={filters.supplier}
              onChange={(e) => setFilter('supplier', e.target.value)}
              className="w-full bg-gray-900 border border-gray-600 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="搜索供应商..."
            />
          </div>
          <input
            type="date"
            value={filters.date_from}
            onChange={(e) => setFilter('date_from', e.target.value)}
            className="bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <span className="text-gray-500 text-sm">至</span>
          <input
            type="date"
            value={filters.date_to}
            onChange={(e) => setFilter('date_to', e.target.value)}
            className="bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div className="flex items-center gap-2 pt-2 border-t border-gray-700">
          <span className="text-xs text-gray-400 shrink-0">异常样例：</span>
          <div className="flex items-center gap-2 flex-wrap">
            {ABNORMAL_TAGS.map((tag) => (
              <button
                key={tag.value}
                onClick={() => setFilter('failure_type', filters.failure_type === tag.value ? '' : tag.value)}
                className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                  filters.failure_type === tag.value
                    ? tag.color + ' ring-1 ring-offset-0'
                    : 'bg-gray-700/50 text-gray-400 border-gray-600 hover:bg-gray-700 hover:text-gray-300'
                }`}
              >
                {tag.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-500">
          <FileText size={48} className="mb-3 opacity-30" />
          <p>暂无采购单数据</p>
        </div>
      ) : (
        <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700">
                {(canAction('batch_verify') || canAction('batch_archive')) && (
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={handleToggleSelectAll}
                      className="rounded bg-gray-700 border-gray-600 text-emerald-500 focus:ring-emerald-500"
                    />
                  </th>
                )}
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3">采购单号</th>
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3">供应商</th>
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3">金额</th>
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3">状态</th>
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3">提交人</th>
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3">创建时间</th>
                <th className="text-left text-xs font-medium text-gray-400 px-4 py-3 w-12"></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr
                  key={order.id}
                  className={`border-l-4 ${STATUS_BORDER_COLORS[order.status]} border-b border-gray-700/50 hover:bg-gray-700/30 cursor-pointer transition-colors relative ${order.is_demo ? 'opacity-75' : ''}`}
                  onClick={() => navigate(`/orders/${order.id}`)}
                >
                  {order.is_demo && (
                    <td
                      colSpan={canAction('batch_verify') || canAction('batch_archive') ? 8 : 7}
                      className="absolute top-0 right-0 p-1 pointer-events-none"
                    >
                      <span className="absolute top-1 right-2 text-xs bg-gray-600/80 text-gray-300 px-1.5 py-0.5 rounded">
                        只读样例
                      </span>
                    </td>
                  )}
                  {(canAction('batch_verify') || canAction('batch_archive')) && (
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(order.id)}
                        onChange={() => handleToggleSelect(order.id, order.is_demo)}
                        disabled={order.is_demo}
                        className="rounded bg-gray-700 border-gray-600 text-emerald-500 focus:ring-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3 text-sm text-white font-mono">{order.order_no}</td>
                  <td className="px-4 py-3 text-sm text-gray-300">{order.supplier_name}</td>
                  <td className="px-4 py-3 text-sm text-emerald-400 font-medium">¥{order.amount.toFixed(2)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={order.status} size="sm" />
                      {order.failure_type && (
                        <span className={`inline-flex items-center rounded-full font-medium text-xs px-2 py-0.5 border ${FAILURE_TYPE_LABELS[order.failure_type].className}`}>
                          {FAILURE_TYPE_LABELS[order.failure_type].label}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-400">{order.created_by_name}</td>
                  <td className="px-4 py-3 text-sm text-gray-400">{new Date(order.created_at).toLocaleString('zh-CN')}</td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => openEvidence(order.id)}
                      className="text-gray-500 hover:text-emerald-400 transition-colors"
                      title="查看证据摘要"
                    >
                      <FileText size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-700">
              <span className="text-sm text-gray-400">
                共 {total} 条记录
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page <= 1}
                  className="p-1.5 text-gray-400 hover:text-white disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="text-sm text-gray-300">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page >= totalPages}
                  className="p-1.5 text-gray-400 hover:text-white disabled:opacity-30 transition-colors"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <BatchActionBar onActionComplete={fetchOrders} />
      <OrderCreateModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={fetchOrders}
      />
      <EvidenceDrawer
        open={evidenceDrawerOpen}
        onClose={() => setEvidenceDrawerOpen(false)}
        evidences={evidences}
        loading={evidenceLoading}
      />
    </div>
  )
}

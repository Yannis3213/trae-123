import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { useAppStore } from '@/store/useAppStore'
import { StatusBadge } from '@/components/StatusBadge'
import { BatchResultModal } from '@/components/BatchResultModal'
import { RoleSwitcher } from '@/components/RoleSwitcher'
import type { ReplacementOrder, OrderStatus, BatchProcessResult, ImportOrderItem } from '@/types'
import {
  Plus,
  Upload,
  Search,
  AlertTriangle,
  Clock,
  CheckSquare,
  Square,
  Loader2,
} from 'lucide-react'

const statusTabs: { key: OrderStatus | 'all'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'pending_review', label: '待审核' },
  { key: 'approved', label: '审核通过' },
  { key: 'synced', label: '已同步' },
  { key: 'returned', label: '已退回' },
]

export function OrderListPage() {
  const navigate = useNavigate()
  const { currentRole, currentUserId, selectedOrderIds, toggleOrderSelection, setSelectedOrderIds, clearSelection } = useAppStore()

  const [orders, setOrders] = useState<ReplacementOrder[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all')
  const [viewMode, setViewMode] = useState<'todo' | 'all'>('todo')
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [batchResults, setBatchResults] = useState<BatchProcessResult[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [createForm, setCreateForm] = useState({
    station_name: '',
    spare_part_name: '',
    spare_part_code: '',
    quantity: 1,
    reason: '',
    related_work_order: '',
  })
  const [importForm, setImportForm] = useState({ source: '', ordersJson: '' })

  const pageSize = 20

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.listOrders({
        status: statusFilter === 'all' ? undefined : statusFilter,
        role: viewMode === 'todo' ? currentRole : undefined,
        keyword: keyword || undefined,
        page,
        page_size: pageSize,
      })
      setOrders(res.data)
      setTotal(res.total)
      clearSelection()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, keyword, page, currentRole, viewMode, clearSelection])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, keyword, viewMode, currentRole])

  const totalCounts = orders.length

  const handleCreate = async () => {
    if (!createForm.station_name || !createForm.spare_part_name || !createForm.spare_part_code) {
      setError('请填写必填字段：站点名称、备件名称、备件编码')
      return
    }
    try {
      await api.createOrder({
        station_name: createForm.station_name,
        spare_part_name: createForm.spare_part_name,
        spare_part_code: createForm.spare_part_code,
        quantity: createForm.quantity || undefined,
        reason: createForm.reason || undefined,
        related_work_order: createForm.related_work_order || undefined,
      })
      setShowCreateModal(false)
      setCreateForm({ station_name: '', spare_part_name: '', spare_part_code: '', quantity: 1, reason: '', related_work_order: '' })
      fetchOrders()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '创建失败')
    }
  }

  const handleImport = async () => {
    let parsedOrders: ImportOrderItem[]
    try {
      parsedOrders = JSON.parse(importForm.ordersJson)
    } catch {
      setError('JSON 格式错误，请检查输入')
      return
    }
    if (!importForm.source) {
      setError('请填写导入来源')
      return
    }
    try {
      const res = await api.importOrders({
        source: importForm.source,
        orders: parsedOrders,
      })
      setShowImportModal(false)
      setImportForm({ source: '', ordersJson: '' })
      navigate(`/batch-result/${res.batch_id}`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '导入失败')
    }
  }

  const handleBatchAction = async (action: string) => {
    if (selectedOrderIds.length === 0) return
    try {
      const res = await api.batchProcess({
        order_ids: selectedOrderIds,
        action,
      })
      const labelMap: Record<string, string> = {
        approve: '审核通过，已流转到区域负责人',
        return: '退回补正，已流转到站点巡检员',
        sync: '归档同步完成',
      }
      if (res.success_count > 0) {
        setSuccessMsg(`${labelMap[action] || '操作完成'}：成功 ${res.success_count} 条${res.fail_count > 0 ? `，失败 ${res.fail_count} 条` : ''}`)
        setTimeout(() => setSuccessMsg(null), 4500)
      }
      setBatchResults(res.results)
      clearSelection()
      fetchOrders()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '批量操作失败')
    }
  }

  const allSelected = orders.length > 0 && orders.every((o) => selectedOrderIds.includes(o.id))

  const handleSelectAll = () => {
    if (allSelected) {
      clearSelection()
    } else {
      setSelectedOrderIds(orders.map((o) => o.id))
    }
  }

  const getBatchActions = () => {
    switch (currentRole) {
      case 'engineer':
        return [
          { action: 'approve', label: '批量审核' },
          { action: 'return', label: '批量退回' },
        ]
      case 'manager':
        return [
          { action: 'sync', label: '批量归档' },
          { action: 'return', label: '批量退回' },
        ]
      default:
        return []
    }
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-slate-800">更换单列表</h2>
        <div className="flex items-center gap-3">
          <RoleSwitcher />
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition text-sm font-medium"
          >
            <Plus size={16} /> 新建更换单
          </button>
          <button
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition text-sm font-medium"
          >
            <Upload size={16} /> 批量导入
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">×</button>
        </div>
      )}

      {successMsg && (
        <div className="mb-4 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-600">×</button>
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-1 border-b border-slate-200">
          {statusTabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
                statusFilter === tab.key
                  ? 'border-amber-500 text-amber-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab.label}
              {tab.key !== 'all' && totalCounts > 0 && statusFilter === tab.key && (
                <span className="ml-1.5 px-1.5 py-0.5 bg-slate-200 rounded-full text-xs text-slate-600">
                  {total}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
          <button
            onClick={() => setViewMode('todo')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
              viewMode === 'todo'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            我的待办
          </button>
          <button
            onClick={() => setViewMode('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
              viewMode === 'all'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            全部
          </button>
        </div>
      </div>

      <div className="mb-4">
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="搜索单据编号、站点、备件名称..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-slate-400" size={24} />
            <span className="ml-2 text-slate-500">加载中...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            暂无数据
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="w-10 px-3 py-3">
                  <button onClick={handleSelectAll} className="text-slate-400 hover:text-amber-500">
                    {allSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                </th>
                <th className="text-left px-3 py-3 text-xs font-medium text-slate-500 uppercase">单据编号</th>
                <th className="text-left px-3 py-3 text-xs font-medium text-slate-500 uppercase">站点</th>
                <th className="text-left px-3 py-3 text-xs font-medium text-slate-500 uppercase">备件名称</th>
                <th className="text-center px-3 py-3 text-xs font-medium text-slate-500 uppercase">数量</th>
                <th className="text-center px-3 py-3 text-xs font-medium text-slate-500 uppercase">状态</th>
                <th className="text-left px-3 py-3 text-xs font-medium text-slate-500 uppercase">当前处理人</th>
                <th className="text-left px-3 py-3 text-xs font-medium text-slate-500 uppercase">提交时间</th>
                <th className="text-center px-3 py-3 text-xs font-medium text-slate-500 uppercase">异常</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr
                  key={order.id}
                  onClick={() => navigate(`/replacement-orders/${order.id}`)}
                  className={`border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition ${
                    selectedOrderIds.includes(order.id) ? 'bg-amber-50/50' : ''
                  }`}
                >
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => toggleOrderSelection(order.id)}
                      className="text-slate-400 hover:text-amber-500"
                    >
                      {selectedOrderIds.includes(order.id) ? (
                        <CheckSquare size={16} className="text-amber-500" />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      {order.is_overdue === 1 && (
                        <Clock size={14} className="text-red-500 shrink-0" />
                      )}
                      <span className="font-mono text-sm text-slate-800">{order.order_no}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm text-slate-600">{order.station_name}</td>
                  <td className="px-3 py-3 text-sm text-slate-600">{order.spare_part_name}</td>
                  <td className="px-3 py-3 text-sm text-slate-800 text-center">{order.quantity}</td>
                  <td className="px-3 py-3 text-center">
                    <StatusBadge status={order.status} />
                  </td>
                  <td className="px-3 py-3 text-sm text-slate-600">
                    <div className="flex items-center gap-1.5">
                      {order.current_handler}
                      {order.current_handler === currentUserId && (
                        <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-xs font-medium">
                          我
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm text-slate-500">{order.created_at}</td>
                  <td className="px-3 py-3 text-center">
                    {order.has_exception === 1 && (
                      <AlertTriangle size={16} className="text-amber-500 inline" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-sm text-slate-500">
            共 {total} 条记录，第 {page}/{totalPages} 页
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 border border-slate-300 rounded text-sm disabled:opacity-40 hover:bg-slate-50"
            >
              上一页
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 border border-slate-300 rounded text-sm disabled:opacity-40 hover:bg-slate-50"
            >
              下一页
            </button>
          </div>
        </div>
      )}

      {selectedOrderIds.length > 0 && (
        <div className="fixed bottom-0 left-60 right-0 bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between shadow-lg z-40">
          <span className="text-sm text-slate-600">
            已选择 <strong>{selectedOrderIds.length}</strong> 项
          </span>
          <div className="flex gap-2">
            {getBatchActions().map((ba) => (
              <button
                key={ba.action}
                onClick={() => handleBatchAction(ba.action)}
                className="px-4 py-1.5 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition text-sm"
              >
                {ba.label}
              </button>
            ))}
            <button
              onClick={clearSelection}
              className="px-4 py-1.5 border border-slate-300 rounded-lg text-sm hover:bg-slate-50"
            >
              取消选择
            </button>
          </div>
        </div>
      )}

      {batchResults && (
        <BatchResultModal results={batchResults} onClose={() => setBatchResults(null)} />
      )}

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-800">新建更换单</h3>
            </div>
            <div className="px-6 py-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">站点名称 *</label>
                <input
                  value={createForm.station_name}
                  onChange={(e) => setCreateForm({ ...createForm, station_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">备件名称 *</label>
                <input
                  value={createForm.spare_part_name}
                  onChange={(e) => setCreateForm({ ...createForm, spare_part_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">备件编码 *</label>
                <input
                  value={createForm.spare_part_code}
                  onChange={(e) => setCreateForm({ ...createForm, spare_part_code: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-slate-700 mb-1">数量</label>
                  <input
                    type="number"
                    min={1}
                    value={createForm.quantity}
                    onChange={(e) => setCreateForm({ ...createForm, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-medium text-slate-700 mb-1">关联工单</label>
                  <input
                    value={createForm.related_work_order}
                    onChange={(e) => setCreateForm({ ...createForm, related_work_order: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">原因</label>
                <textarea
                  value={createForm.reason}
                  onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 resize-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm hover:bg-slate-50"
              >
                取消
              </button>
              <button
                onClick={handleCreate}
                className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 text-sm font-medium"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {showImportModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-800">批量导入</h3>
            </div>
            <div className="px-6 py-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">导入来源 *</label>
                <input
                  value={importForm.source}
                  onChange={(e) => setImportForm({ ...importForm, source: e.target.value })}
                  placeholder="例如：线上系统导入"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  订单数据 (JSON) *
                </label>
                <textarea
                  value={importForm.ordersJson}
                  onChange={(e) => setImportForm({ ...importForm, ordersJson: e.target.value })}
                  rows={8}
                  placeholder='[{"station_name":"站点","spare_part_name":"备件","spare_part_code":"CODE","quantity":1}]'
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 resize-none"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm hover:bg-slate-50"
              >
                取消
              </button>
              <button
                onClick={handleImport}
                className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 text-sm font-medium"
              >
                导入
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

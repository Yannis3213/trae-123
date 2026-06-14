import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import {
  type SparePartOrder,
  type OrderListResponse,
  type BatchProcessResult,
  STATUS_LIST,
  STATUS_COLORS,
} from '../lib/types'

type BatchAction = 'dispatch' | 'confirm' | 'return'

export function BatchProcess() {
  const { user } = useAuth()
  const [orders, setOrders] = useState<SparePartOrder[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [batchAction, setBatchAction] = useState<BatchAction>('dispatch')
  const [remark, setRemark] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [executing, setExecuting] = useState(false)
  const [results, setResults] = useState<BatchProcessResult[] | null>(null)
  const [statusFilter, setStatusFilter] = useState('')

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page_size', '100')
      if (statusFilter) params.set('status', statusFilter)
      const data = await api.get<OrderListResponse>(`/api/orders?${params.toString()}`)
      setOrders(data.orders ?? [])
    } catch { setOrders([]) } finally { setLoading(false) }
  }, [statusFilter])

  useEffect(() => { fetchOrders() }, [fetchOrders])

  const toggleSelect = (id: number) => {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }

  const toggleAll = () => {
    if (selected.size === orders.length) setSelected(new Set())
    else setSelected(new Set(orders.map((o) => o.id)))
  }

  const handleBatchExecute = async () => {
    if (selected.size === 0) return
    setExecuting(true)
    setResults(null)
    try {
      const items = Array.from(selected).map((id) => {
        const order = orders.find((o) => o.id === id)
        return {
          order_id: id,
          action: batchAction,
          remark: remark || undefined,
          version: order?.version,
          return_reason: batchAction === 'return' ? returnReason : undefined,
        }
      })
      const data = await api.post<BatchProcessResult[]>('/api/orders/batch', { items })
      setResults(data)
      setSelected(new Set())
      fetchOrders()
    } catch (err: any) {
      setResults([{ order_id: 0, success: false, failure_reason: err?.message ?? '批量操作失败' }])
    } finally { setExecuting(false) }
  }

  const availableActions: { value: BatchAction; label: string; roles: string[] }[] = [
    { value: 'dispatch', label: '派发', roles: ['维修技师'] },
    { value: 'confirm', label: '确认', roles: ['售后经理'] },
    { value: 'return', label: '退回', roles: ['维修技师', '售后经理'] },
  ]

  const roleActions = availableActions.filter((a) => a.roles.includes(user?.role ?? ''))

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm p-5">
        <h3 className="text-base font-semibold text-gray-900 mb-4">批量处理</h3>
        <div className="flex flex-wrap items-end gap-4 mb-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">状态筛选</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">全部</option>
              {STATUS_LIST.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">批量动作</label>
            <select value={batchAction} onChange={(e) => setBatchAction(e.target.value as BatchAction)}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
              {roleActions.map((a) => (<option key={a.value} value={a.value}>{a.label}</option>))}
            </select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-gray-500 mb-1">备注</label>
            <input type="text" value={remark} onChange={(e) => setRemark(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="批量处理备注..." />
          </div>
          {batchAction === 'return' && (
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-gray-500 mb-1">退回原因</label>
              <input type="text" value={returnReason} onChange={(e) => setReturnReason(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="退回原因（必填）" />
            </div>
          )}
          <button onClick={handleBatchExecute} disabled={selected.size === 0 || executing}
            className="px-5 py-1.5 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
            {executing ? '执行中...' : `执行批量${roleActions.find((a) => a.value === batchAction)?.label ?? '操作'}(${selected.size})`}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left"><input type="checkbox" checked={selected.size === orders.length && orders.length > 0} onChange={toggleAll} className="rounded" /></th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">单号</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">客户</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">车型</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">状态</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">处理人</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">版本</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">截止日期</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="text-center py-8 text-gray-400">加载中...</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-gray-400">暂无数据</td></tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className={`border-b border-gray-100 hover:bg-gray-50 ${selected.has(order.id) ? 'bg-blue-50' : ''}`}>
                    <td className="px-4 py-2"><input type="checkbox" checked={selected.has(order.id)} onChange={() => toggleSelect(order.id)} className="rounded" /></td>
                    <td className="px-4 py-2 font-medium text-gray-900">{order.order_no}</td>
                    <td className="px-4 py-2">{order.customer_name}</td>
                    <td className="px-4 py-2">{order.vehicle_model}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-700'}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-2">{order.current_handler_role ?? '-'}</td>
                    <td className="px-4 py-2 text-gray-500">v{order.version}</td>
                    <td className="px-4 py-2">{order.deadline?.slice(0, 10) ?? '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {results && (
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">批量处理结果</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="text-left px-3 py-2 text-gray-600 font-medium">订单ID</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">结果</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">原因</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className="border-t border-gray-100">
                  <td className="px-3 py-2">{r.order_id || '-'}</td>
                  <td className="px-3 py-2">{r.success ? <span className="text-green-600 font-medium">成功</span> : <span className="text-red-600 font-medium">失败</span>}</td>
                  <td className="px-3 py-2 text-gray-600">{r.failure_reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

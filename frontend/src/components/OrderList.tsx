import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import {
  type SparePartOrder,
  type OrderListResponse,
  STATUS_LIST,
  ORDER_TYPE_LIST,
  MODULE_LIST,
  STATUS_COLORS,
  MODULE_COLORS,
  ORDER_TYPE_COLORS,
  formatDateTime,
  isOverdue,
} from '../lib/types'
import { CreateOrderModal } from './CreateOrderModal'

export function OrderList() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [orders, setOrders] = useState<SparePartOrder[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(15)
  const [loading, setLoading] = useState(false)

  const [statusFilter, setStatusFilter] = useState('')
  const [orderTypeFilter, setOrderTypeFilter] = useState('')
  const [moduleFilter, setModuleFilter] = useState('')
  const [keyword, setKeyword] = useState('')

  const [showCreate, setShowCreate] = useState(false)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('page_size', String(pageSize))
      if (statusFilter) params.set('status', statusFilter)
      if (orderTypeFilter) params.set('order_type', orderTypeFilter)
      if (moduleFilter) params.set('module', moduleFilter)
      if (keyword) params.set('keyword', keyword)

      const data = await api.get<OrderListResponse>(
        `/api/orders?${params.toString()}`,
      )
      setOrders(data.orders ?? [])
      setTotal(data.total ?? 0)
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, statusFilter, orderTypeFilter, moduleFilter, keyword])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const handleExport = () => {
    const headers = [
      '单号',
      '客户姓名',
      '车型',
      '车牌号',
      '状态',
      '订单类型',
      '流程模块',
      '截止日期',
      '创建时间',
    ]
    const rows = orders.map((o) => [
      o.order_no,
      o.customer_name,
      o.vehicle_model,
      o.plate_number,
      o.status,
      o.order_type,
      o.module,
      o.deadline ?? '-',
      o.created_at,
    ])

    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n') +
      `\n"导出时间","${new Date().toLocaleString('zh-CN')}"`

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `备件订单_导出_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const canDispatch = user?.role === '维修技师'
  const canConfirm = user?.role === '售后经理'
  const canCreate = user?.role === '服务顾问'

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">状态</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部状态</option>
              {STATUS_LIST.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">订单类型</label>
            <select
              value={orderTypeFilter}
              onChange={(e) => { setOrderTypeFilter(e.target.value); setPage(1) }}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部类型</option>
              {ORDER_TYPE_LIST.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">流程模块</label>
            <select
              value={moduleFilter}
              onChange={(e) => { setModuleFilter(e.target.value); setPage(1) }}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部模块</option>
              {MODULE_LIST.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-gray-500 mb-1">关键词</label>
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
              placeholder="搜索单号/客户/车牌号..."
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            onClick={() => { setPage(1); fetchOrders() }}
            className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition-colors"
          >
            搜索
          </button>

          <button
            onClick={handleExport}
            className="px-4 py-1.5 border border-gray-300 rounded-md text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            导出
          </button>

          {canCreate && (
            <button
              onClick={() => setShowCreate(true)}
              className="px-4 py-1.5 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 transition-colors"
            >
              新建备件订单
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-3 font-medium text-gray-600">单号</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">客户姓名</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">车型</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">车牌号</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">状态</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">类型</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">流程模块</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">当前处理人</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">截止日期</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">创建时间</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11} className="text-center py-12 text-gray-400">加载中...</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-12 text-gray-400">暂无数据</td></tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => navigate({ to: `/orders/${order.id}` })}
                        className="text-blue-600 hover:underline font-medium"
                      >
                        {order.order_no}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{order.customer_name}</td>
                    <td className="px-4 py-3 text-gray-700">{order.vehicle_model}</td>
                    <td className="px-4 py-3 text-gray-700">{order.plate_number}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-700'}`}>
                        {order.status}
                      </span>
                      {isOverdue(order.deadline) && order.status !== '已关闭' && (
                        <span className="ml-1 text-red-600 text-xs">逾期</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${ORDER_TYPE_COLORS[order.order_type] ?? 'bg-gray-100 text-gray-700'}`}>
                        {order.order_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${MODULE_COLORS[order.module] ?? 'bg-gray-100 text-gray-700'}`}>
                        {order.module}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{order.current_handler_role ?? '-'}</td>
                    <td className="px-4 py-3">
                      <span className={isOverdue(order.deadline) && order.status !== '已关闭' ? 'text-red-600 font-medium' : 'text-gray-700'}>
                        {order.deadline ? order.deadline.slice(0, 10) : '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{formatDateTime(order.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => navigate({ to: `/orders/${order.id}` })}
                          className="text-blue-600 hover:underline text-xs"
                        >
                          查看
                        </button>
                        {canDispatch && order.status === '待派发' && (
                          <button
                            onClick={() => navigate({ to: `/orders/${order.id}` })}
                            className="text-amber-600 hover:underline text-xs font-medium"
                          >
                            派发
                          </button>
                        )}
                        {canConfirm && order.status === '处理中' && (
                          <button
                            onClick={() => navigate({ to: `/orders/${order.id}` })}
                            className="text-green-600 hover:underline text-xs font-medium"
                          >
                            确认
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <span className="text-sm text-gray-500">共 {total} 条记录，第 {page}/{totalPages} 页</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="px-3 py-1 rounded text-sm border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                上一页
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const start = Math.max(1, Math.min(page - 2, totalPages - 4))
                const p = start + i
                if (p > totalPages) return null
                return (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`px-3 py-1 rounded text-sm border ${p === page ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 hover:bg-gray-50'}`}
                  >
                    {p}
                  </button>
                )
              })}
              <button
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1 rounded text-sm border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      {showCreate && (
        <CreateOrderModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); fetchOrders() }}
        />
      )}
    </div>
  )
}

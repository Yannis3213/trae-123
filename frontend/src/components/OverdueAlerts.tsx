import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { api } from '../lib/api'
import { type OverdueAlertResponse, type SparePartOrder, STATUS_COLORS, formatDate, daysUntilDeadline } from '../lib/types'

export function OverdueAlerts() {
  const navigate = useNavigate()
  const [data, setData] = useState<OverdueAlertResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchOverdue = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<OverdueAlertResponse>('/api/orders/overdue-alerts')
      setData(res)
    } catch { setData(null) } finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchOverdue() }, [fetchOverdue])

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">加载中...</div>
  if (!data) return <div className="flex items-center justify-center h-64 text-red-500">加载到期预警失败</div>

  const sections = [
    { key: 'overdue' as const, label: '逾期', orders: data.overdue, bgClass: 'bg-red-50 border-red-200', headerClass: 'text-red-800', countClass: 'bg-red-100 text-red-800' },
    { key: 'near_due' as const, label: '临期', orders: data.near_due, bgClass: 'bg-amber-50 border-amber-200', headerClass: 'text-amber-800', countClass: 'bg-amber-100 text-amber-800' },
    { key: 'normal' as const, label: '正常', orders: data.normal, bgClass: 'bg-green-50 border-green-200', headerClass: 'text-green-800', countClass: 'bg-green-100 text-green-800' },
  ]

  const renderOrderCard = (order: SparePartOrder) => {
    const days = daysUntilDeadline(order.deadline)
    const isOd = days < 0
    return (
      <div key={order.id} className="bg-white rounded-md p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between mb-2">
          <button onClick={() => navigate({ to: `/orders/${order.id}` })} className="text-blue-600 hover:underline font-medium text-sm">{order.order_no}</button>
          <span className={`text-xs font-medium ${isOd ? 'text-red-600' : days <= 3 ? 'text-amber-600' : 'text-green-600'}`}>
            {isOd ? `逾期${Math.abs(days)}天` : `剩余${days}天`}
          </span>
        </div>
        <div className="text-sm text-gray-600 space-y-1">
          <p>客户: {order.customer_name} | 车型: {order.vehicle_model}</p>
          <p>车牌: {order.plate_number}</p>
          <p>处理人: {order.current_handler_role ?? '-'}</p>
          <p>截止: {formatDate(order.deadline)}</p>
          <div className="flex items-center gap-2 mt-1">
            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-700'}`}>
              {order.status}
            </span>
            <span className="text-xs text-gray-400">v{order.version}</span>
          </div>
        </div>
        {isOd && (
          <button onClick={() => navigate({ to: `/orders/${order.id}` })}
            className="mt-3 px-3 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700 transition-colors">补正动作</button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <div key={section.key} className={`rounded-lg border p-5 ${section.bgClass}`}>
          <div className="flex items-center gap-3 mb-4">
            <h3 className={`text-base font-semibold ${section.headerClass}`}>{section.label}</h3>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${section.countClass}`}>{section.orders.length}</span>
          </div>
          {section.orders.length === 0 ? (
            <p className="text-sm text-gray-400">暂无{section.label}订单</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {section.orders.map(renderOrderCard)}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

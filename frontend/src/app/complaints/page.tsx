'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import AppLayout from '@/components/AppLayout'
import {
  ReturnOrder,
  OrderStatistics,
  apiRequest,
  STATUS_COLORS,
  TYPE_COLORS,
  getCurrentUser,
} from '@/lib/api'

export default function ComplaintsPage() {
  const [orders, setOrders] = useState<ReturnOrder[]>([])
  const [statistics, setStatistics] = useState<OrderStatistics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [keyword, setKeyword] = useState('')
  const [user, setUser] = useState<any>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (statusFilter) params.append('status', statusFilter)
      if (typeFilter) params.append('order_type', typeFilter)
      if (keyword) params.append('keyword', keyword)

      const [ordersRes, statsRes] = await Promise.all([
        apiRequest<ReturnOrder[]>(`/api/orders/?${params.toString()}`),
        apiRequest<OrderStatistics>('/api/orders/statistics'),
      ])

      setOrders(ordersRes.data)
      setStatistics(statsRes.data)
    } catch (err: any) {
      setError(err.message || '获取数据失败')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, typeFilter, keyword])

  useEffect(() => {
    setUser(getCurrentUser())
    fetchData()
  }, [fetchData])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchData()
  }

  const handleReset = () => {
    setStatusFilter('')
    setTypeFilter('')
    setKeyword('')
  }

  useEffect(() => {
    if (!keyword) {
      fetchData()
    }
  }, [statusFilter, typeFilter, keyword, fetchData])

  const statusOptions = ['待分派', '已转办', '已回访']
  const typeOptions = ['正常', '缺材料', '逾期', '退回补正', '状态冲突']

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">退货入库单队列</h2>
          <p className="mt-1 text-sm text-gray-500">
            当前角色可查看：{user?.role} 负责的退货入库单
          </p>
        </div>

        {statistics && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
              <p className="text-sm text-gray-500">总数</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{statistics.total}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
              <p className="text-sm text-amber-600">待分派</p>
              <p className="text-3xl font-bold text-amber-700 mt-1">{statistics.pending_assign}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
              <p className="text-sm text-blue-600">已转办</p>
              <p className="text-3xl font-bold text-blue-700 mt-1">{statistics.transferred}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
              <p className="text-sm text-green-600">已回访</p>
              <p className="text-3xl font-bold text-green-700 mt-1">{statistics.visited}</p>
            </div>
          </div>
        )}

        {statistics && Object.keys(statistics.by_type).length > 0 && (
          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <h3 className="text-sm font-medium text-gray-700 mb-3">按单据类型统计</h3>
            <div className="flex flex-wrap gap-3">
              {Object.entries(statistics.by_type).map(([type, count]) => (
                <span
                  key={type}
                  className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${TYPE_COLORS[type] || 'bg-gray-100 text-gray-800 border-gray-300'}`}
                >
                  {type}：{count}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
          <div className="p-5 border-b border-gray-100">
            <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">状态</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                >
                  <option value="">全部</option>
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">单据类型</label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                >
                  <option value="">全部</option>
                  {typeOptions.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-64">
                <label className="block text-sm font-medium text-gray-700 mb-1">关键词搜索</label>
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索单号、客户、产品、SKU..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition"
                >
                  搜索
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm font-medium transition"
                >
                  重置
                </button>
              </div>
            </form>
          </div>

          {error && (
            <div className="mx-5 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    单据号
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    类型
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    客户/产品
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    数量
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    当前处理人
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    版本
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    创建时间
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-12 text-center text-gray-500">
                      加载中...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-12 text-center text-gray-500">
                      暂无退货入库单数据
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id} className="hover:bg-gray-50 transition">
                      <td className="px-5 py-4">
                        <span className="font-mono text-sm font-medium text-gray-900">
                          {order.order_no}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_COLORS[order.status] || 'bg-gray-100'}`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${TYPE_COLORS[order.order_type] || 'bg-gray-100'}`}
                        >
                          {order.order_type}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div>
                          <div className="text-sm font-medium text-gray-900">{order.customer_name}</div>
                          <div className="text-xs text-gray-500">
                            {order.product_name} ({order.product_sku})
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-900">
                        {order.quantity}
                      </td>
                      <td className="px-5 py-4">
                        {order.current_handler ? (
                          <div>
                            <div className="text-sm text-gray-900">{order.current_handler.real_name}</div>
                            <div className="text-xs text-gray-500">{order.current_handler.role}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-xs font-mono text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                          v{order.version}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500">
                        {new Date(order.created_at).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/complaints/${order.id}`}
                          className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                        >
                          查看详情 →
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

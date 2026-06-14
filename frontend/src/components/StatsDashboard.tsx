import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { type StatsOverview } from '../lib/types'

export function StatsDashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState<StatsOverview | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.get<StatsOverview>('/api/stats/overview')
      setStats(data)
    } catch { setStats(null) } finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">加载中...</div>
  if (!stats) return <div className="flex items-center justify-center h-64 text-red-500">加载统计数据失败</div>

  const summaryCards = [
    { label: '总订单数', value: stats.total_orders, color: 'bg-gray-600' },
    { label: '待派发', value: stats.pending_count, color: 'bg-amber-500' },
    { label: '处理中', value: stats.processing_count, color: 'bg-blue-500' },
    { label: '已关闭', value: stats.closed_count, color: 'bg-green-500' },
    { label: '逾期数', value: stats.overdue_count, color: 'bg-red-500' },
  ]

  if (user) {
    summaryCards.push({ label: '我的待办', value: stats.my_pending, color: 'bg-purple-500' })
    summaryCards.push({ label: '我的处理中', value: stats.my_processing, color: 'bg-indigo-500' })
  }

  const typeStats = [
    { label: '正常', value: stats.normal_type_count, color: 'bg-gray-500' },
    { label: '缺料', value: stats.shortage_type_count, color: 'bg-yellow-500' },
    { label: '逾期', value: stats.overdue_type_count, color: 'bg-red-500' },
    { label: '退回', value: stats.return_type_count, color: 'bg-pink-500' },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 lg:grid-cols-7 gap-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="bg-white rounded-lg shadow-sm p-4 flex flex-col items-center">
            <span className="text-sm text-gray-500 mb-1">{card.label}</span>
            <span className={`text-2xl font-bold text-white px-3 py-1 rounded-md ${card.color}`}>{card.value}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4 border-b border-gray-200 pb-2">按订单类型</h3>
          <div className="space-y-3">
            {typeStats.map((item) => {
              const total = stats.total_orders || 1
              const pct = Math.round((item.value / total) * 100)
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-700">{item.label}</span>
                    <span className="text-gray-500">{item.value} ({pct}%)</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div className={`${item.color} h-2 rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-4 border-b border-gray-200 pb-2">状态分布</h3>
          <div className="space-y-3">
            {[
              { label: '待派发', value: stats.pending_count, color: 'bg-amber-500' },
              { label: '处理中', value: stats.processing_count, color: 'bg-blue-500' },
              { label: '已关闭', value: stats.closed_count, color: 'bg-green-500' },
            ].map((item) => {
              const total = stats.total_orders || 1
              const pct = Math.round((item.value / total) * 100)
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-700">{item.label}</span>
                    <span className="text-gray-500">{item.value} ({pct}%)</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div className={`${item.color} h-2 rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

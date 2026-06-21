import { useEffect, useState } from 'react'
import { FileText, Clock, CheckCircle, XCircle, Archive, AlertTriangle } from 'lucide-react'
import { api } from '@/api/client'
import type { StatisticsData } from '@/types'

const defaultStats: StatisticsData = {
  total: 0,
  pending_verify: 0,
  verify_failed: 0,
  verify_passed: 0,
  reviewed: 0,
  archived: 0,
  failure_rate: 0,
  status_counts: {},
  total_amount: 0,
}

export default function StatisticsPanel() {
  const [stats, setStats] = useState<StatisticsData>(defaultStats)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getStatistics()
        setStats(res)
      } catch {
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </div>
    )
  }

  const cards = [
    { label: '采购单总数', value: stats.total, icon: FileText, color: 'text-white', bg: 'bg-gray-700' },
    { label: '总金额', value: `¥${stats.total_amount.toFixed(2)}`, icon: FileText, color: 'text-emerald-400', bg: 'bg-emerald-500/20' },
    { label: '待核验', value: stats.pending_verify, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/20' },
    { label: '核验失败', value: stats.verify_failed, icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/20' },
    { label: '核验完成', value: stats.verify_passed, icon: CheckCircle, color: 'text-emerald-400', bg: 'bg-emerald-500/20' },
    { label: '已复核', value: stats.reviewed, icon: CheckCircle, color: 'text-blue-400', bg: 'bg-blue-500/20' },
    { label: '已归档', value: stats.archived, icon: Archive, color: 'text-gray-400', bg: 'bg-gray-500/20' },
    { label: '失败率', value: `${(stats.failure_rate * 100).toFixed(1)}%`, icon: AlertTriangle, color: 'text-red-400', bg: 'bg-red-500/20' },
  ]

  const maxCount = Math.max(stats.pending_verify, stats.verify_failed, stats.verify_passed, stats.reviewed, stats.archived, 1)

  const bars = [
    { label: '待核验', count: stats.pending_verify, color: 'bg-amber-500' },
    { label: '核验失败', count: stats.verify_failed, color: 'bg-red-500' },
    { label: '核验完成', count: stats.verify_passed, color: 'bg-emerald-500' },
    { label: '已复核', count: stats.reviewed, color: 'bg-blue-500' },
    { label: '已归档', count: stats.archived, color: 'bg-gray-500' },
  ]

  return (
    <div>
      <h1 className="text-xl font-bold text-white mb-6">统计面板</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="bg-gray-800 rounded-xl border border-gray-700 p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className={`w-10 h-10 rounded-lg ${card.bg} flex items-center justify-center`}>
                  <Icon size={20} className={card.color} />
                </div>
                <span className="text-sm text-gray-400">{card.label}</span>
              </div>
              <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
            </div>
          )
        })}
      </div>

      <div className="bg-gray-800 rounded-xl border border-gray-700 p-5">
        <h2 className="text-white font-semibold mb-5">状态分布</h2>
        <div className="space-y-4">
          {bars.map((bar) => (
            <div key={bar.label} className="flex items-center gap-4">
              <span className="text-sm text-gray-400 w-20 text-right shrink-0">{bar.label}</span>
              <div className="flex-1 h-8 bg-gray-900 rounded-lg overflow-hidden">
                <div
                  className={`h-full ${bar.color} rounded-lg transition-all duration-700 ease-out flex items-center px-3`}
                  style={{ width: `${Math.max((bar.count / maxCount) * 100, bar.count > 0 ? 5 : 0)}%` }}
                >
                  <span className="text-xs text-white font-medium">{bar.count}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

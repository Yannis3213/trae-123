import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import type { DemoExample, FailureType } from '@/types'

const FAILURE_TYPE_CONFIG: Record<FailureType, { label: string; color: string }> = {
  missing_material: { label: '缺材料', color: 'amber' },
  overdue: { label: '逾期', color: 'red' },
  returned: { label: '退回', color: 'orange' },
  concurrent_conflict: { label: '并发冲突', color: 'purple' },
}

const COLOR_CLASSES: Record<string, { bg: string; border: string; text: string; hover: string; tagBg: string; tagText: string }> = {
  amber: {
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    text: 'text-amber-400',
    hover: 'hover:bg-amber-500/20 hover:border-amber-500/50',
    tagBg: 'bg-amber-500/20',
    tagText: 'text-amber-400',
  },
  red: {
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    text: 'text-red-400',
    hover: 'hover:bg-red-500/20 hover:border-red-500/50',
    tagBg: 'bg-red-500/20',
    tagText: 'text-red-400',
  },
  orange: {
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/30',
    text: 'text-orange-400',
    hover: 'hover:bg-orange-500/20 hover:border-orange-500/50',
    tagBg: 'bg-orange-500/20',
    tagText: 'text-orange-400',
  },
  purple: {
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/30',
    text: 'text-purple-400',
    hover: 'hover:bg-purple-500/20 hover:border-purple-500/50',
    tagBg: 'bg-purple-500/20',
    tagText: 'text-purple-400',
  },
}

export default function AbnormalSamples() {
  const navigate = useNavigate()
  const [examples, setExamples] = useState<DemoExample[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadExamples = async () => {
      try {
        const res = await api.getDemoExamples()
        setExamples(res)
      } catch {
        setExamples([])
      } finally {
        setLoading(false)
      }
    }
    loadExamples()
  }, [])

  const handleClick = (id: number) => {
    navigate(`/orders/${id}#failure-records`)
  }

  const truncate = (text: string, len: number) => {
    return text.length > len ? text.slice(0, len) + '...' : text
  }

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle size={18} className="text-amber-400" />
        <h2 className="text-white font-semibold">异常样例快速入口</h2>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-gray-800/50 border border-gray-700 rounded-xl p-4 animate-pulse"
            >
              <div className="h-4 bg-gray-700 rounded w-1/2 mb-3" />
              <div className="h-3 bg-gray-700 rounded w-3/4 mb-2" />
              <div className="h-3 bg-gray-700 rounded w-1/2" />
            </div>
          ))
        ) : examples.length === 0 ? (
          <div className="col-span-full text-center py-4 text-gray-500 text-sm">
            暂无异常样例
          </div>
        ) : (
          examples.map((item) => {
            const config = FAILURE_TYPE_CONFIG[item.failure_type]
            const colors = COLOR_CLASSES[config.color]
            return (
              <button
                key={item.id}
                onClick={() => handleClick(item.id)}
                className={`${colors.bg} ${colors.border} ${colors.hover} border rounded-xl p-4 text-left transition-all duration-200 transform hover:-translate-y-0.5`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`${colors.text} font-semibold text-xs font-mono`}>
                    {item.order_no}
                  </span>
                  <span className={`${colors.tagBg} ${colors.tagText} text-xs px-2 py-0.5 rounded-full`}>
                    {config.label}
                  </span>
                </div>
                <div className="text-xs text-gray-300 mb-2 line-clamp-1">
                  {truncate(item.description, 20)}
                </div>
                <div className="text-xs text-gray-500">
                  {item.supplier_name}
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

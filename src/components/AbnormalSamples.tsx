import { Package, Timer, RotateCcw, GitMerge, AlertTriangle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useOrderStore } from '@/store/order'
import type { FailureType } from '@/types'

const ABNORMAL_ITEMS = [
  { type: 'missing_material' as FailureType, label: '缺材料', icon: Package, color: 'amber', desc: '材料不完整' },
  { type: 'overdue' as FailureType, label: '逾期', icon: Timer, color: 'red', desc: '超出处理时限' },
  { type: 'returned' as FailureType, label: '退回', icon: RotateCcw, color: 'orange', desc: '审核未通过' },
  { type: 'concurrent_conflict' as FailureType, label: '并发冲突', icon: GitMerge, color: 'purple', desc: '多人同时操作' },
]

const COLOR_CLASSES: Record<string, { bg: string; border: string; text: string; icon: string; hover: string }> = {
  amber: {
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    text: 'text-amber-400',
    icon: 'text-amber-500',
    hover: 'hover:bg-amber-500/20 hover:border-amber-500/50',
  },
  red: {
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    text: 'text-red-400',
    icon: 'text-red-500',
    hover: 'hover:bg-red-500/20 hover:border-red-500/50',
  },
  orange: {
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/30',
    text: 'text-orange-400',
    icon: 'text-orange-500',
    hover: 'hover:bg-orange-500/20 hover:border-orange-500/50',
  },
  purple: {
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/30',
    text: 'text-purple-400',
    icon: 'text-purple-500',
    hover: 'hover:bg-purple-500/20 hover:border-purple-500/50',
  },
}

export default function AbnormalSamples() {
  const navigate = useNavigate()
  const { setFilter } = useOrderStore()

  const handleClick = (type: FailureType) => {
    setFilter('failure_type', type)
    navigate('/orders')
  }

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle size={18} className="text-amber-400" />
        <h2 className="text-white font-semibold">异常样例快速入口</h2>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {ABNORMAL_ITEMS.map((item) => {
          const colors = COLOR_CLASSES[item.color]
          const Icon = item.icon
          return (
            <button
              key={item.type}
              onClick={() => handleClick(item.type)}
              className={`${colors.bg} ${colors.border} ${colors.hover} border rounded-xl p-4 text-left transition-all duration-200 transform hover:-translate-y-0.5`}
            >
              <div className={`${colors.icon} mb-2`}>
                <Icon size={24} />
              </div>
              <div className={`${colors.text} font-semibold text-sm mb-1`}>
                {item.label}
              </div>
              <div className="text-xs text-gray-400">
                {item.desc}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

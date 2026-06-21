import { useState } from 'react'
import { CheckCircle, XCircle, Archive, AlertTriangle } from 'lucide-react'
import { useOrderStore } from '@/store/order'
import { useAuthStore } from '@/store/auth'
import type { BatchAction, FailureType } from '@/types'

interface BatchActionBarProps {
  onActionComplete?: () => void
}

const FAILURE_TYPE_OPTIONS: Array<{ value: FailureType; label: string }> = [
  { value: 'missing_material', label: '缺材料' },
  { value: 'overdue', label: '逾期' },
  { value: 'returned', label: '退回' },
  { value: 'concurrent_conflict', label: '并发冲突' },
]

export default function BatchActionBar({ onActionComplete }: BatchActionBarProps) {
  const { selectedIds, batchAction, clearSelection } = useOrderStore()
  const canAction = useAuthStore((s) => s.canAction)
  const [confirmAction, setConfirmAction] = useState<BatchAction | null>(null)
  const [reason, setReason] = useState('')
  const [failureType, setFailureType] = useState<FailureType>('missing_material')
  const [loading, setLoading] = useState(false)

  if (selectedIds.size === 0) return null

  const actions: Array<{
    key: string
    label: string
    icon: typeof CheckCircle
    color: string
    permission: string
    actionName: BatchAction
  }> = [
    { key: 'batch_verify_pass', label: '批量核验通过', icon: CheckCircle, color: 'bg-emerald-600 hover:bg-emerald-700', permission: 'batch_verify', actionName: 'batch_verify_pass' },
    { key: 'batch_verify_fail', label: '批量核验失败', icon: XCircle, color: 'bg-red-600 hover:bg-red-700', permission: 'batch_verify', actionName: 'batch_verify_fail' },
    { key: 'batch_archive', label: '批量归档', icon: Archive, color: 'bg-gray-600 hover:bg-gray-700', permission: 'batch_archive', actionName: 'batch_archive' },
  ]

  const handleAction = async () => {
    if (!confirmAction) return
    setLoading(true)
    try {
      await batchAction(confirmAction, reason || undefined, failureType)
      setConfirmAction(null)
      setReason('')
      setFailureType('missing_material')
      onActionComplete?.()
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="fixed bottom-0 left-60 right-0 bg-gray-800 border-t border-emerald-500/30 px-6 py-3 flex items-center gap-4 z-30 animate-slide-up">
        <span className="text-sm text-gray-300">
          已选择 <span className="text-emerald-400 font-semibold">{selectedIds.size}</span> 项
        </span>
        <div className="h-6 w-px bg-gray-600" />
        {actions.map((a) => {
          if (!canAction(a.permission)) return null
          const Icon = a.icon
          return (
            <button
              key={a.key}
              onClick={() => setConfirmAction(a.actionName)}
              className={`${a.color} text-white text-sm px-4 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors`}
            >
              <Icon size={15} />
              {a.label}
            </button>
          )
        })}
        <button
          onClick={clearSelection}
          className="ml-auto text-sm text-gray-400 hover:text-white transition-colors"
        >
          取消选择
        </button>
      </div>

      {confirmAction && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className="text-amber-500" size={24} />
              <h3 className="text-white font-semibold text-lg">确认操作</h3>
            </div>
            <p className="text-gray-300 text-sm mb-4">
              确认对选中的 <span className="text-emerald-400 font-semibold">{selectedIds.size}</span> 项执行此操作？
            </p>
            {confirmAction === 'batch_verify_fail' && (
              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-1">失败类型</label>
                <select
                  value={failureType}
                  onChange={(e) => setFailureType(e.target.value as FailureType)}
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {FAILURE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-1">操作原因（可选）</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="请输入原因"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setConfirmAction(null); setReason(''); setFailureType('missing_material') }}
                className="px-4 py-2 text-sm text-gray-300 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleAction}
                disabled={loading}
                className="px-4 py-2 text-sm text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                {loading ? '执行中...' : '确认执行'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

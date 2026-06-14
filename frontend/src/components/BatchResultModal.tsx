import type { BatchProcessResult } from '@/types'
import { CheckCircle, XCircle } from 'lucide-react'

export function BatchResultModal({
  results,
  onClose,
}: {
  results: BatchProcessResult[]
  onClose: () => void
}) {
  const successCount = results.filter((r) => r.success).length
  const failCount = results.filter((r) => !r.success).length

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-lg font-semibold text-slate-800">批量操作结果</h3>
        </div>
        <div className="px-6 py-4">
          <div className="flex gap-4 mb-4">
            <div className="flex-1 bg-slate-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-slate-800">{results.length}</div>
              <div className="text-xs text-slate-500">总计</div>
            </div>
            <div className="flex-1 bg-emerald-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-emerald-600">{successCount}</div>
              <div className="text-xs text-emerald-600">成功</div>
            </div>
            <div className="flex-1 bg-red-50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-red-600">{failCount}</div>
              <div className="text-xs text-red-600">失败</div>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto space-y-2">
            {results.map((r, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                  r.success ? 'bg-emerald-50' : 'bg-red-50'
                }`}
              >
                {r.success ? (
                  <CheckCircle size={16} className="text-emerald-500 shrink-0" />
                ) : (
                  <XCircle size={16} className="text-red-500 shrink-0" />
                )}
                <span className="font-mono text-slate-700">{r.order_no || r.order_id.slice(0, 8)}</span>
                {!r.success && r.error && (
                  <span className="text-red-500 text-xs ml-auto">{r.error}</span>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition text-sm"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  )
}

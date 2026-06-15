'use client'

import { useState } from 'react'
import { CheckSquare, Send, FileCheck, Archive, Loader2 } from 'lucide-react'
import { useAuthStore } from '@/lib/auth'
import { quotesApi } from '@/lib/api'
import type { UserRole, QuoteStatus, RepairQuote, BatchItemInput } from '@/types'

interface BatchOperationProps {
  selectedQuotes: RepairQuote[]
  onClearSelection: () => void
  onSuccess: () => void
}

export default function BatchOperation({ selectedQuotes, onClearSelection, onSuccess }: BatchOperationProps) {
  const { role } = useAuthStore()
  const [loading, setLoading] = useState<string | null>(null)
  const [resultMessage, setResultMessage] = useState<string | null>(null)

  if (selectedQuotes.length === 0) return null

  const canSubmit = role === 'registrar' || role === 'manager'
  const canAudit = role === 'auditor' || role === 'manager'
  const canArchive = role === 'reviewer' || role === 'manager'

  const buildItems = (): BatchItemInput[] => {
    return selectedQuotes.map((q) => ({
      quote_id: q.id,
      version: q.version,
      evidence_ids: (q.attachments || []).map((a) => a.id),
    }))
  }

  const handleBatchTransition = async (action: 'submit' | 'audit' | 'archive', to_status: QuoteStatus, actionName: string) => {
    setLoading(action)
    setResultMessage(null)
    try {
      const response = await quotesApi.batchTransition({
        items: buildItems(),
        to_status,
        remark: `批量${actionName}`,
      })
      const { success_count, fail_count, results } = response.data.data
      const successIds = results.filter((r) => r.success).map((r) => r.quote_id)
      const failResults = results.filter((r) => !r.success)

      let message = `${actionName}完成：成功 ${success_count} 条，失败 ${fail_count} 条`
      if (failResults.length > 0) {
        message += '\n失败详情：'
        failResults.forEach((r) => {
          message += `\n- ${r.quote_id}: ${r.message}`
        })
      }
      setResultMessage(message)
      alert(message)

      if (success_count > 0) {
        onSuccess()
      }
      if (fail_count === 0) {
        onClearSelection()
      }
    } catch (e: any) {
      console.error(`批量${actionName}失败`, e)
      const msg = e?.response?.data?.message || `批量${actionName}失败`
      setResultMessage(msg)
      alert(msg)
    } finally {
      setLoading(null)
    }
  }

  const handleBatchSubmit = () => handleBatchTransition('submit', 'pending_review', '批量提交')
  const handleBatchAudit = () => handleBatchTransition('audit', 'audited', '批量审核')
  const handleBatchArchive = () => handleBatchTransition('archive', 'archived', '批量归档')

  return (
    <div className="sticky bottom-0 left-0 right-0 z-20 bg-white border-t border-gray-200 px-4 py-3 shadow-lg -mx-4 -mb-4 sm:-mx-6 sm:-mb-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-blue-600" />
          <span className="text-sm font-medium text-gray-700">
            已选择 <span className="text-blue-600">{selectedQuotes.length}</span> 项
          </span>
          <button
            onClick={onClearSelection}
            className="text-sm text-gray-500 hover:text-gray-700 underline"
          >
            取消选择
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canSubmit && (
            <button
              onClick={handleBatchSubmit}
              disabled={loading !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading === 'submit' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              批量提交
            </button>
          )}

          {canAudit && (
            <button
              onClick={handleBatchAudit}
              disabled={loading !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading === 'audit' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileCheck className="w-4 h-4" />
              )}
              批量审核
            </button>
          )}

          {canArchive && (
            <button
              onClick={handleBatchArchive}
              disabled={loading !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gray-600 rounded-lg hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading === 'archive' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
              批量归档
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

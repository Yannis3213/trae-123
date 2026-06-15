'use client'

import { CheckCircle, XCircle, Clock, FileText, CreditCard, Receipt } from 'lucide-react'
import type { RepairQuote, QuoteAttachment, AttachmentType } from '@/types'

const EVIDENCE_TYPES: {
  type: AttachmentType
  label: string
  icon: typeof FileText
  color: string
}[] = [
  { type: 'quote_confirm', label: '报价确认', icon: FileText, color: 'blue' },
  { type: 'payment', label: '客户支付', icon: CreditCard, color: 'green' },
  { type: 'invoice', label: '发票回写', icon: Receipt, color: 'purple' },
]

function getStatusInfo(attachments: QuoteAttachment[], type: AttachmentType) {
  const hasAttachment = attachments.some((a) => a.type === type)
  if (hasAttachment) {
    return { status: '已上传', icon: CheckCircle, colorClass: 'text-green-500', bgClass: 'bg-green-100' }
  }
  return { status: '未上传', icon: XCircle, colorClass: 'text-gray-400', bgClass: 'bg-gray-100' }
}

export default function EvidenceSummary({ quote }: { quote: RepairQuote | null }) {
  if (!quote) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">证据摘要</h3>
        <div className="text-center py-12 text-gray-400">
          <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>请选择一个报价单查看证据摘要</p>
        </div>
      </div>
    )
  }

  const attachments = quote.attachments || []

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-gray-900">证据摘要</h3>
        <span className="text-xs text-gray-500">报价单号：{quote.quote_no}</span>
      </div>

      <div className="space-y-4">
        {EVIDENCE_TYPES.map((ev) => {
          const status = getStatusInfo(attachments, ev.type)
          const matched = attachments.filter((a) => a.type === ev.type)
          const Icon = status.icon

          return (
            <div
              key={ev.type}
              className={`p-4 rounded-lg border border-gray-100 ${status.bgClass}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${status.bgClass}`}>
                    <ev.icon className={`w-5 h-5 ${status.colorClass}`} />
                  </div>
                  <div>
                    <div className="font-medium text-gray-900">{ev.label}</div>
                    <div className={`flex items-center gap-1 text-sm mt-0.5 ${status.colorClass}`}>
                      <Icon className="w-4 h-4" />
                      {status.status}
                    </div>
                  </div>
                </div>
                {matched.length > 0 && (
                  <div className="text-sm text-gray-600 font-medium">
                    {matched.length} 个文件
                  </div>
                )}
              </div>

              {matched.length > 0 && (
                <div className="mt-3 space-y-1.5 ml-10">
                  {matched.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between text-xs text-gray-600 bg-white px-3 py-1.5 rounded"
                    >
                      <span className="truncate max-w-[200px]">{a.file_name}</span>
                      <span className="text-gray-400">
                        {(a.file_size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-6 pt-4 border-t border-gray-100">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-600">证据核验状态</span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
              quote.evidence_checked
                ? 'bg-green-100 text-green-700'
                : 'bg-yellow-100 text-yellow-700'
            }`}
          >
            {quote.evidence_checked ? (
              <>
                <CheckCircle className="w-3 h-3" />
                已核验
              </>
            ) : (
              <>
                <Clock className="w-3 h-3" />
                待核验
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

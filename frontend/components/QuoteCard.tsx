'use client'

import { Clock, AlertTriangle, CheckCircle, User, Phone } from 'lucide-react'
import dayjs from 'dayjs'
import type { RepairQuote, QuoteStatus } from '@/types'

export const STATUS_LABELS: Record<QuoteStatus, string> = {
  pending_review: '待签收',
  returned: '异常回传',
  audited: '审核通过',
  completed: '处理完成',
  archived: '已归档',
}

export const STATUS_COLORS: Record<QuoteStatus, string> = {
  pending_review: 'bg-yellow-100 text-yellow-800',
  returned: 'bg-red-100 text-red-800',
  audited: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  archived: 'bg-gray-100 text-gray-800',
}

interface QuoteCardProps {
  quote: RepairQuote
  selected: boolean
  onSelect: (id: string) => void
  onClick: (id: string) => void
}

export default function QuoteCard({ quote, selected, onSelect, onClick }: QuoteCardProps) {
  return (
    <div
      onClick={() => onClick(quote.id)}
      className={`p-4 bg-white rounded-lg border cursor-pointer transition-all hover:shadow-md ${
        selected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-300'
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => {
              e.stopPropagation()
              onSelect(quote.id)
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
          />
          <div>
            <div className="font-semibold text-gray-900 text-sm">{quote.quote_no}</div>
            <div className="text-xs text-gray-500 mt-0.5">
              v{quote.version}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {quote.is_overdue && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
              <AlertTriangle className="w-3 h-3" />
              逾期
            </span>
          )}
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[quote.status]}`}
          >
            {STATUS_LABELS[quote.status]}
          </span>
        </div>
      </div>

      <div className="ml-7 space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <User className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-gray-900 font-medium">{quote.customer_name}</span>
          <span className="text-gray-400">|</span>
          <Phone className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-gray-600 text-xs">{quote.phone}</span>
        </div>

        <div className="text-sm text-gray-600">
          <span className="font-medium text-gray-700">{quote.device_type}</span>
          <span className="mx-1 text-gray-400">-</span>
          {quote.device_model}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-gray-100">
          <div className="text-sm">
            <span className="text-gray-500">金额：</span>
            <span className="font-semibold text-blue-600">
              ¥{quote.actual_amount?.toFixed(2) || quote.estimated_amount.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1 text-xs text-gray-400">
            <Clock className="w-3 h-3" />
            {dayjs(quote.created_at).format('MM-DD HH:mm')}
          </div>
        </div>

        {quote.evidence_checked && (
          <div className="flex items-center gap-1 text-xs text-green-600 pt-1">
            <CheckCircle className="w-3 h-3" />
            证据已核验
          </div>
        )}
      </div>
    </div>
  )
}

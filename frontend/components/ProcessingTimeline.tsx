'use client'

import { Send, RotateCcw, CheckCircle2, FileCheck, Archive, User } from 'lucide-react'
import dayjs from 'dayjs'
import type { ProcessingRecord, QuoteStatus } from '@/types'
import { getRoleLabel } from '@/lib/auth'

const ACTION_ICONS: Record<string, typeof Send> = {
  submit: Send,
  return: RotateCcw,
  audit: CheckCircle2,
  review: FileCheck,
  archive: Archive,
}

const ACTION_LABELS: Record<string, string> = {
  submit: '提交审核',
  return: '退回补正',
  audit: '审核通过',
  review: '复核通过',
  archive: '归档完成',
}

function getIcon(action: string) {
  const lower = action.toLowerCase()
  for (const key of Object.keys(ACTION_ICONS)) {
    if (lower.includes(key)) {
      return ACTION_ICONS[key]
    }
  }
  return FileCheck
}

function getLabel(action: string) {
  const lower = action.toLowerCase()
  for (const key of Object.keys(ACTION_LABELS)) {
    if (lower.includes(key)) {
      return ACTION_LABELS[key]
    }
  }
  return action
}

function getStatusColor(toStatus: QuoteStatus | null) {
  switch (toStatus) {
    case 'pending_review':
      return 'bg-yellow-500'
    case 'returned':
      return 'bg-red-500'
    case 'audited':
      return 'bg-blue-500'
    case 'completed':
      return 'bg-green-500'
    case 'archived':
      return 'bg-gray-500'
    default:
      return 'bg-gray-400'
  }
}

export default function ProcessingTimeline({ records }: { records: ProcessingRecord[] }) {
  if (!records || records.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">处理记录</h3>
        <div className="text-center py-8 text-gray-400">
          <p>暂无处理记录</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-6">处理记录</h3>

      <div className="relative">
        <div className="absolute left-[19px] top-2 bottom-2 w-0.5 bg-gray-200" />

        <div className="space-y-6">
          {records.map((record, index) => {
            const Icon = getIcon(record.action)
            const isLast = index === records.length - 1

            return (
              <div key={record.id} className="relative flex gap-4">
                <div
                  className={`relative z-10 flex items-center justify-center w-10 h-10 rounded-full ${getStatusColor(
                    record.to_status
                  )} text-white flex-shrink-0`}
                >
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 pb-2">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <div className="font-medium text-gray-900 text-sm">
                        {getLabel(record.action)}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                        <User className="w-3 h-3" />
                        <span>{record.operator_name}</span>
                        <span className="text-gray-300">|</span>
                        <span>{getRoleLabel(record.operator_role)}</span>
                      </div>
                    </div>
                    <div className="text-xs text-gray-400">
                      {dayjs(record.created_at).format('YYYY-MM-DD HH:mm:ss')}
                    </div>
                  </div>

                  {record.remark && (
                    <div className="mt-2 text-sm text-gray-600 bg-gray-50 px-3 py-2 rounded-lg">
                      <span className="font-medium text-gray-700">备注：</span>
                      {record.remark}
                    </div>
                  )}

                  {record.return_opinion && (
                    <div className="mt-2 text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                      <span className="font-medium">退回意见：</span>
                      {record.return_opinion}
                    </div>
                  )}

                  {record.supplement_reason && (
                    <div className="mt-2 text-sm text-orange-600 bg-orange-50 px-3 py-2 rounded-lg">
                      <span className="font-medium">补正原因：</span>
                      {record.supplement_reason}
                    </div>
                  )}

                  {record.evidence_check_result && (
                    <div className="mt-2 text-sm text-blue-600 bg-blue-50 px-3 py-2 rounded-lg">
                      <span className="font-medium">证据核验结果：</span>
                      {record.evidence_check_result}
                    </div>
                  )}

                  {record.diff_fields && record.diff_fields.length > 0 && (
                    <div className="mt-2 text-sm bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                      <div className="font-medium text-amber-700 mb-1">差异字段：</div>
                      <div className="flex flex-wrap gap-1">
                        {record.diff_fields.map((field) => (
                          <span
                            key={field}
                            className="inline-flex items-center px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 rounded-full"
                          >
                            {field}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

'use client';

import type { AuditTrailEntry } from '@/lib/types';
import { ArrowRight } from 'lucide-react';

const actionLabels: Record<string, string> = {
  create: '创建',
  submit: '提交',
  process: '处理',
  approve: '审核通过',
  reject: '退回',
  archive: '归档',
  review: '复核',
  correct: '纠正',
  assign: '分配责任人',
  update_handling: '更新客诉处理',
  update_compensation: '更新补偿登记',
  update_visit: '更新回访关闭',
  submit_blocked: '提交拦截',
  approve_blocked: '审批拦截',
  archive_blocked: '归档拦截',
  process_blocked: '处理拦截',
  review_blocked: '复核拦截',
  reject_blocked: '退回拦截',
  overdue_blocked: '超时拦截',
  submit_overdue: '超期提交',
};

interface AuditTimelineProps {
  entries: AuditTrailEntry[];
}

export default function AuditTimeline({ entries }: AuditTimelineProps) {
  if (entries.length === 0) {
    return <div className="text-sm text-gray-400">暂无操作记录</div>;
  }

  const isBlocked = (action: string) => action.endsWith('_blocked') || action === 'overdue_blocked' || action === 'submit_overdue';

  return (
    <div className="space-y-0">
      {entries.map((entry, index) => (
        <div key={entry.id} className="flex gap-3">
          <div className="flex flex-col items-center">
            <div
              className={`w-3 h-3 rounded-full mt-1.5 ${
                isBlocked(entry.action)
                  ? 'bg-orange-500'
                  : entry.action === 'reject'
                  ? 'bg-red-500'
                  : index === 0
                  ? 'bg-[#1652f0]'
                  : 'bg-gray-300'
              }`}
            />
            {index < entries.length - 1 && <div className="w-0.5 flex-1 bg-gray-200" />}
          </div>
          <div className="pb-4 flex-1">
            <div className="flex items-center gap-2 text-sm">
              <span className={`font-medium ${isBlocked(entry.action) ? 'text-orange-700' : entry.action === 'reject' ? 'text-red-700' : 'text-gray-800'}`}>
                {actionLabels[entry.action] || entry.action}
              </span>
              {entry.from_status && entry.to_status && (
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  {entry.from_status}
                  <ArrowRight size={10} />
                  {entry.to_status}
                </span>
              )}
            </div>
            {entry.opinion && (
              <p className={`text-sm mt-0.5 ${isBlocked(entry.action) ? 'text-orange-600' : 'text-gray-600'}`}>{entry.opinion}</p>
            )}
            {entry.audit_note && (
              <p className={`text-sm mt-0.5 ${isBlocked(entry.action) ? 'text-orange-600' : 'text-gray-500'}`}>
                {isBlocked(entry.action) ? '' : '审核意见: '}{entry.audit_note}
              </p>
            )}
            <span className="text-xs text-gray-400 mt-0.5 block">
              {new Date(entry.created_at).toLocaleString('zh-CN')}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

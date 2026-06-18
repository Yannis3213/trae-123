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
  correct: '纠正',
  update_handling: '更新客诉处理',
  update_compensation: '更新补偿登记',
  update_visit: '更新回访关闭',
};

interface AuditTimelineProps {
  entries: AuditTrailEntry[];
}

export default function AuditTimeline({ entries }: AuditTimelineProps) {
  if (entries.length === 0) {
    return <div className="text-sm text-gray-400">暂无操作记录</div>;
  }

  return (
    <div className="space-y-0">
      {entries.map((entry, index) => (
        <div key={entry.id} className="flex gap-3">
          <div className="flex flex-col items-center">
            <div
              className={`w-3 h-3 rounded-full mt-1.5 ${
                index === 0 ? 'bg-[#1652f0]' : 'bg-gray-300'
              }`}
            />
            {index < entries.length - 1 && <div className="w-0.5 flex-1 bg-gray-200" />}
          </div>
          <div className="pb-4 flex-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium text-gray-800">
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
              <p className="text-sm text-gray-600 mt-0.5">{entry.opinion}</p>
            )}
            {entry.audit_note && (
              <p className="text-sm text-orange-600 mt-0.5">审核意见: {entry.audit_note}</p>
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

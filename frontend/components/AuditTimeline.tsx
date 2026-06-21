'use client';

import type { AuditTrail } from '@/lib/types';
import {
  formatDate,
  statusToText,
  roleToText,
} from '@/lib/utils';
import {
  ArrowRight,
  User,
  FileText,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Link as LinkIcon,
} from 'lucide-react';

interface AuditTimelineProps {
  trails: AuditTrail[];
}

export default function AuditTimeline({ trails }: AuditTimelineProps) {
  if (!trails || trails.length === 0) {
    return (
      <div className="py-8 text-center text-gray-400 text-sm">暂无审计轨迹</div>
    );
  }

  const sorted = [...trails].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <div className="relative">
      <div className="absolute left-4 top-1 bottom-1 w-0.5 bg-gray-100" />
      <ul className="space-y-6">
        {sorted.map((t, idx) => {
          const isReject = t.action.includes('退回') || t.action.includes('reject');
          const isPass = !isReject;
          return (
            <li key={t.id} className="relative pl-12">
              <div
                className={`absolute left-0 top-0 w-8 h-8 rounded-full flex items-center justify-center border-2 border-white shadow-sm ${
                  isReject
                    ? 'bg-red-500 text-white'
                    : isPass && idx === sorted.length - 1
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                {isReject ? (
                  <XCircle className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </div>
              <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-gray-900">
                      <User className="h-4 w-4 text-gray-400" />
                      {t.operator_name}
                    </div>
                    <span className="inline-block px-2 py-0.5 text-xs rounded-full bg-primary-50 text-primary-700 border border-primary-100">
                      {roleToText(t.operator_role)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700">
                      <FileText className="h-4 w-4" />
                      {t.action}
                    </span>
                  </div>
                  <span className="text-xs text-gray-400">{formatDate(t.created_at)}</span>
                </div>
                {(t.from_status || t.to_status) && (
                  <div className="flex items-center gap-2 mb-2 text-xs text-gray-500">
                    {t.from_status && (
                      <span className="px-2 py-1 rounded-md bg-gray-50 border border-gray-100">
                        {statusToText(t.from_status)}
                      </span>
                    )}
                    <ArrowRight className="h-3 w-3 text-gray-400" />
                    {t.to_status && (
                      <span className="px-2 py-1 rounded-md bg-green-50 border border-green-100 text-green-700">
                        {statusToText(t.to_status)}
                      </span>
                    )}
                  </div>
                )}
                {t.remark && (
                  <div className="flex items-start gap-2 mt-2 text-sm text-gray-600 bg-gray-50 rounded-lg p-3">
                    <MessageSquare className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
                    <span className="flex-1">{t.remark}</span>
                  </div>
                )}
                {t.evidence_url && (
                  <div className="flex items-center gap-2 mt-2 text-xs text-primary-600">
                    <LinkIcon className="h-3.5 w-3.5" />
                    <a href={t.evidence_url} target="_blank" rel="noreferrer" className="hover:underline">
                      证据附件
                    </a>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

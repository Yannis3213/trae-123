import { useState } from "react";
import type { ProcessingRecord, Attachment } from "~/utils/types";
import { Role, Action } from "~/utils/constants";
import { formatDateTime, getStatusColor, getRoleName, getActionName, getStatusName } from "~/utils/helpers";

interface ProcessingTimelineProps {
  records: ProcessingRecord[];
  attachments?: Attachment[];
  currentRole?: string;
  showRoleFilter?: boolean;
}

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "全部角色" },
  { value: Role.REGISTRAR, label: "登记员" },
  { value: Role.SUPERVISOR, label: "主管" },
  { value: Role.REVIEWER, label: "审批员" },
];

export function ProcessingTimeline({
  records,
  attachments = [],
  currentRole,
  showRoleFilter = true,
}: ProcessingTimelineProps) {
  const [roleFilter, setRoleFilter] = useState<string>("all");

  const getVisibleRecords = () => {
    let filtered = [...records].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    if (currentRole === Role.REVIEWER) {
      filtered = filtered.filter(
        (r) => r.handler_role === Role.REGISTRAR || r.handler_role === Role.SUPERVISOR || r.handler_role === Role.REVIEWER
      );
    } else if (currentRole === Role.SUPERVISOR) {
      filtered = filtered.filter(
        (r) => r.handler_role === Role.REGISTRAR || r.handler_role === Role.SUPERVISOR
      );
    }

    if (roleFilter !== "all") {
      filtered = filtered.filter((r) => r.handler_role === roleFilter);
    }

    return filtered;
  };

  const visibleRecords = getVisibleRecords();
  const getAttachmentById = (id: number) => attachments.find((a) => a.id === id);

  const getActionIcon = (action: string) => {
    const icons: Record<string, string> = {
      [Action.CREATE]: "📝",
      [Action.SUBMIT]: "📤",
      [Action.REVIEW]: "🔍",
      [Action.APPROVE]: "✅",
      [Action.REJECT]: "❌",
      [Action.RETURN]: "📋",
      [Action.CORRECT]: "✏️",
      [Action.FINAL_APPROVE]: "📋",
      [Action.CONFIRM_RECEPTION]: "🤝",
      [Action.ARCHIVE_DEPARTURE]: "📦",
      [Action.CANCEL]: "🚫",
      [Action.BATCH_IMPORT]: "📥",
      [Action.BATCH_REVIEW]: "📊",
    };
    return icons[action] || "📌";
  };

  const getEvidenceIds = (evidence: any): number[] => {
    if (!evidence) return [];
    if (Array.isArray(evidence)) return evidence;
    if (typeof evidence === "object") {
      if (Array.isArray(evidence.ids)) return evidence.ids;
      if (Array.isArray(evidence.evidence_ids)) return evidence.evidence_ids;
    }
    return [];
  };

  return (
    <div className="space-y-4">
      {showRoleFilter && (
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">角色筛选：</span>
          <div className="flex gap-2">
            {ROLE_FILTER_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => setRoleFilter(option.value)}
                className={`px-3 py-1 text-sm rounded-full transition-colors ${
                  roleFilter === option.value
                    ? "bg-primary-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {visibleRecords.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p>暂无处理记录</p>
        </div>
      ) : (
        <div className="relative">
          <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
          <div className="space-y-6">
            {visibleRecords.map((record, index) => (
              <div key={record.id} className="relative pl-10">
                <div className="absolute left-0 w-8 h-8 rounded-full bg-white border-4 border-primary-200 flex items-center justify-center text-base">
                  {getActionIcon(record.operation)}
                </div>
                <div className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-semibold text-gray-900">
                        {getActionName(record.operation)}
                      </span>
                      {record.from_status && record.to_status && (
                        <div className="flex items-center gap-1 text-sm">
                          <span className={`px-2 py-0.5 rounded-full text-xs ${getStatusColor(record.from_status)}`}>
                            {getStatusName(record.from_status)}
                          </span>
                          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                          </svg>
                          <span className={`px-2 py-0.5 rounded-full text-xs ${getStatusColor(record.to_status)}`}>
                            {getStatusName(record.to_status)}
                          </span>
                        </div>
                      )}
                    </div>
                    {record.version && (
                      <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                        v{record.version}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm mb-3">
                    <div>
                      <span className="text-gray-500">处理人：</span>
                      <span className="text-gray-900 font-medium">{record.handler_name}</span>
                      <span className="text-gray-400 ml-1">({getRoleName(record.handler_role)})</span>
                    </div>
                    <div className="text-right">
                      <span className="text-gray-500">处理时间：</span>
                      <span className="text-gray-900">{formatDateTime(record.created_at)}</span>
                    </div>
                  </div>

                  {record.remark && (
                    <div className="bg-gray-50 rounded-lg p-3 mb-3">
                      <div className="text-sm text-gray-500 mb-1">备注：</div>
                      <div className="text-sm text-gray-700">{record.remark}</div>
                    </div>
                  )}

                  {getEvidenceIds(record.evidence).length > 0 && (
                    <div>
                      <div className="text-sm text-gray-500 mb-2">关联证据：</div>
                      <div className="flex flex-wrap gap-2">
                        {getEvidenceIds(record.evidence).map((id) => {
                          const attachment = getAttachmentById(id);
                          if (!attachment) return null;
                          return (
                            <span
                              key={id}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded-lg"
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                              </svg>
                              {attachment.file_name}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

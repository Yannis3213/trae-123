import { AuditTrail, STATUS_LABELS, OPERATION_LABELS } from "../utils/types.ts";
import { formatDate } from "../utils/api.ts";

interface AuditTrailListProps {
  trails: AuditTrail[];
}

export default function AuditTrailList({ trails }: AuditTrailListProps) {
  if (trails.length === 0) {
    return (
      <div class="bg-white rounded-lg shadow-sm p-8 text-center">
        <p class="text-gray-500">暂无审计轨迹记录</p>
      </div>
    );
  }

  return (
    <div class="bg-white rounded-lg shadow-sm p-6">
      <h3 class="text-lg font-semibold text-gray-900 mb-6">📝 审计轨迹</h3>
      <div class="relative">
        <div class="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
        <div class="space-y-6">
          {trails.map((trail, index) => (
            <div key={trail.id} class="relative pl-10">
              <div class={`absolute left-2 w-4 h-4 rounded-full border-2 border-white ${
                index === 0 ? "bg-primary-500" : "bg-gray-400"
              }`}></div>
              
              <div class="bg-gray-50 rounded-lg p-4">
                <div class="flex justify-between items-start mb-2">
                  <div>
                    <span class="font-medium text-gray-900">
                      {OPERATION_LABELS[trail.operation_type] || trail.operation_type}
                    </span>
                    <span class="mx-2 text-gray-300">|</span>
                    <span class="text-sm text-gray-500">
                      操作人: {trail.operator_name}
                    </span>
                  </div>
                  <span class="text-xs text-gray-400">
                    {formatDate(trail.created_at)}
                  </span>
                </div>
                
                <div class="flex items-center gap-2 mb-2">
                  {trail.old_status && (
                    <>
                      <span class="px-2 py-0.5 text-xs bg-gray-200 text-gray-700 rounded">
                        {STATUS_LABELS[trail.old_status as keyof typeof STATUS_LABELS] || trail.old_status}
                      </span>
                      <span class="text-gray-400">→</span>
                    </>
                  )}
                  <span class="px-2 py-0.5 text-xs bg-primary-100 text-primary-700 rounded">
                    {STATUS_LABELS[trail.new_status as keyof typeof STATUS_LABELS] || trail.new_status}
                  </span>
                </div>

                {trail.evidence && (
                  <div class="mb-2">
                    <label class="text-xs font-medium text-gray-500">证据:</label>
                    <p class="text-sm text-gray-700 bg-white p-2 rounded mt-1">
                      {trail.evidence}
                    </p>
                  </div>
                )}

                {trail.exception_reason && (
                  <div class="mb-2">
                    <label class="text-xs font-medium text-red-500">异常原因:</label>
                    <p class="text-sm text-red-600 bg-red-50 p-2 rounded mt-1">
                      {trail.exception_reason}
                    </p>
                  </div>
                )}

                {trail.remarks && (
                  <div>
                    <label class="text-xs font-medium text-gray-500">备注:</label>
                    <p class="text-sm text-gray-600 mt-1">{trail.remarks}</p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

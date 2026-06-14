import { useState } from "react";
import type { AuditRemark } from "~/utils/types";
import { formatDateTime, getAuditRemarkStatusName, getAuditRemarkStatusColor, getRoleName } from "~/utils/helpers";

interface AuditRemarkPanelProps {
  remarks: AuditRemark[];
  onAddRemark?: (remark: string, status: string) => void;
  showAddForm?: boolean;
}

const STATUS_FILTERS = [
  { value: "all", label: "全部" },
  { value: "PENDING", label: "待审核" },
  { value: "APPROVED", label: "审核通过" },
  { value: "SYNCED", label: "已同步" },
];

export function AuditRemarkPanel({ remarks, onAddRemark, showAddForm = true }: AuditRemarkPanelProps) {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [newRemark, setNewRemark] = useState("");
  const [newStatus, setNewStatus] = useState<string>("PENDING");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filteredRemarks = statusFilter === "all"
    ? remarks
    : remarks.filter((r) => {
        if (statusFilter === "PENDING") return !r.is_pass;
        if (statusFilter === "APPROVED") return r.is_pass;
        return false;
      });

  const handleSubmit = async () => {
    if (!newRemark.trim() || !onAddRemark) return;

    setIsSubmitting(true);
    try {
      onAddRemark(newRemark.trim(), newStatus);
      setNewRemark("");
      setNewStatus("PENDING");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (isPass: boolean) => {
    const status = isPass ? "APPROVED" : "PENDING";
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getAuditRemarkStatusColor(status)}`}>
        {getAuditRemarkStatusName(status)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">状态筛选：</span>
          <div className="flex gap-2">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => setStatusFilter(filter.value)}
                className={`px-3 py-1 text-sm rounded-full transition-colors ${
                  statusFilter === filter.value
                    ? "bg-primary-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showAddForm && onAddRemark && (
        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
          <h4 className="text-sm font-medium text-gray-900 mb-3">新增审计备注</h4>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                备注内容
              </label>
              <textarea
                value={newRemark}
                onChange={(e) => setNewRemark(e.target.value)}
                placeholder="请输入审计备注内容..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                rows={3}
              />
            </div>
            <div className="flex items-end gap-4">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  状态标签
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="PENDING">待审核</option>
                  <option value="APPROVED">审核通过</option>
                  <option value="SYNCED">已同步</option>
                </select>
              </div>
              <button
                onClick={handleSubmit}
                disabled={!newRemark.trim() || isSubmitting}
                className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                {isSubmitting ? "提交中..." : "提交备注"}
              </button>
            </div>
          </div>
        </div>
      )}

      {filteredRemarks.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
          </svg>
          <p>暂无审计备注</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRemarks.map((remark) => (
            <div
              key={remark.id}
              className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                    <span className="text-primary-700 font-semibold text-sm">
                      {remark.reviewer_name.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">
                        {remark.reviewer_name}
                      </span>
                      <span className="text-xs text-gray-500">
                        ({getRoleName(remark.reviewer_role)})
                      </span>
                    </div>
                    <div className="text-xs text-gray-500">
                      {formatDateTime(remark.created_at)}
                    </div>
                  </div>
                </div>
                {getStatusBadge(remark.is_pass)}
              </div>
              <div className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">
                {remark.remark}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

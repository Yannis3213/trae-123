import { useState, useEffect } from "react";
import { api, formatDateOnly, formatFileSize, showToast } from "~/utils/api";
import type { ImmunePlan, Evidence } from "~/utils/types";

export default function EvidenceSidebar() {
  const [expanded, setExpanded] = useState<"plan" | "inoculate" | "abnormal" | null>("plan");
  const [plans, setPlans] = useState<ImmunePlan[]>([]);
  const [attachments, setAttachments] = useState<Evidence[]>([]);
  const [abnormalCount, setAbnormalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [plansData] = await Promise.all([
        api.getPlans().catch(() => []),
      ]);
      setPlans((plansData as ImmunePlan[]).slice(0, 3));
      
      try {
        const recordsRes = await api.getRecords({ page_size: 100, status: "pending_verify" });
        const pendingRecords = recordsRes.items || [];
        if (pendingRecords.length > 0) {
          const latestRecord = pendingRecords[0];
          try {
            const atts = await api.getRecordAttachments(latestRecord.id);
            setAttachments(atts || []);
          } catch {
            setAttachments([]);
          }
        }
      } catch {
        setAttachments([]);
      }

      try {
        const abnormalRes = await api.getRecords({ page_size: 1, status: "abnormal" });
        setAbnormalCount(abnormalRes.total || 0);
      } catch {
        setAbnormalCount(0);
      }
    } catch (e: any) {
      showToast(e.message || "加载失败", "error");
    } finally {
      setLoading(false);
    }
  };

  const toggle = (section: "plan" | "inoculate" | "abnormal") => {
    setExpanded(expanded === section ? null : section);
  };

  return (
    <div className="card flex flex-col h-full">
      <div className="p-4 border-b border-gray-100">
        <h2 className="text-lg font-semibold text-gray-800 mb-1">证据摘要</h2>
        <p className="text-xs text-gray-500">免疫计划 · 接种登记 · 异常复查</p>
      </div>

      <div className="p-4 flex flex-col gap-3 flex-1 overflow-auto">
        <EvidenceCard
          title="免疫计划证据"
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
              />
            </svg>
          }
          color="blue"
          count={plans.length}
          expanded={expanded === "plan"}
          onToggle={() => toggle("plan")}
          loading={loading}
        >
          {plans.length === 0 ? (
            <div className="text-center py-4 text-gray-400 text-sm">暂无免疫计划</div>
          ) : (
            <div className="space-y-2">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="p-3 bg-white rounded-lg border border-gray-100 text-sm"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs text-blue-600">{plan.planNo}</span>
                  </div>
                  <div className="text-xs text-gray-600 space-y-0.5">
                    <div>类型: {plan.animalType}</div>
                    <div>疫苗: {plan.vaccineName}</div>
                    <div>日期: {formatDateOnly(plan.planDate)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </EvidenceCard>

        <EvidenceCard
          title="接种登记摘要"
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
              />
            </svg>
          }
          color="green"
          count={attachments.length}
          expanded={expanded === "inoculate"}
          onToggle={() => toggle("inoculate")}
          loading={loading}
        >
          {attachments.length === 0 ? (
            <div className="text-center py-4 text-gray-400 text-sm">暂无接种登记附件</div>
          ) : (
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <div className="text-sm font-medium text-gray-700 mb-2">
                最近待核验记录: 共 <span className="text-green-600 font-bold">{attachments.length}</span> 个附件
              </div>
              <div className="space-y-1.5">
                {attachments.slice(0, 3).map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between text-xs py-1 border-b border-gray-50 last:border-0"
                  >
                    <span className="truncate text-gray-600 max-w-[180px]">{att.filename}</span>
                    <span className="text-gray-400">{formatFileSize(att.size || 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </EvidenceCard>

        <EvidenceCard
          title="异常复查摘要"
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          }
          color="red"
          count={abnormalCount}
          hasWarning={abnormalCount > 0}
          expanded={expanded === "abnormal"}
          onToggle={() => toggle("abnormal")}
          loading={loading}
        >
          {abnormalCount === 0 ? (
            <div className="text-center py-4 text-gray-400 text-sm">
              <svg
                className="w-8 h-8 mx-auto mb-2 opacity-50"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              暂无异常记录
            </div>
          ) : (
            <div className="p-3 bg-white rounded-lg border border-red-100">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-gray-700">异常记录</div>
                  <div className="text-xs text-gray-500 mt-1">需要管理员处理</div>
                </div>
                <div className="text-3xl font-bold text-red-600">{abnormalCount}</div>
              </div>
            </div>
          )}
        </EvidenceCard>
      </div>
    </div>
  );
}

type EvidenceCardProps = {
  title: string;
  icon: React.ReactNode;
  color: "blue" | "green" | "red";
  count: number;
  hasWarning?: boolean;
  expanded: boolean;
  onToggle: () => void;
  loading?: boolean;
  children: React.ReactNode;
};

function EvidenceCard({
  title,
  icon,
  color,
  count,
  hasWarning,
  expanded,
  onToggle,
  loading,
  children,
}: EvidenceCardProps) {
  const colorClasses = {
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    green: "bg-green-50 text-green-600 border-green-100",
    red: "bg-red-50 text-red-600 border-red-100",
  };
  const iconBgClasses = {
    blue: "bg-blue-100 text-blue-600",
    green: "bg-green-100 text-green-600",
    red: "bg-red-100 text-red-600",
  };

  return (
    <div className={`rounded-lg border ${colorClasses[color]} overflow-hidden`}>
      <button
        onClick={onToggle}
        className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-white/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconBgClasses[color]}`}>
            {icon}
          </div>
          <div className="text-left">
            <div className="flex items-center gap-1.5">
              <p className="font-medium text-sm">{title}</p>
              {hasWarning && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>}
            </div>
            <p className="text-xs opacity-70">{count} 份</p>
          </div>
        </div>
        <svg
          className={`w-5 h-5 transition-transform ${expanded ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {expanded && (
        <div
          className={`px-3 pb-3 pt-1 border-t ${
            color === "red"
              ? "border-red-100"
              : color === "green"
              ? "border-green-100"
              : "border-blue-100"
          } bg-white`}
        >
          {loading ? <div className="py-4 text-center text-gray-400 text-sm">加载中...</div> : children}
        </div>
      )}
    </div>
  );
}

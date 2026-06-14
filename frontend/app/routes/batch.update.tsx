import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "@remix-run/react";
import clsx from "clsx";
import StatusBadge from "~/components/StatusBadge";
import BatchResultModal from "~/components/BatchResultModal";
import { api, formatDate, copyToClipboard, showToast } from "~/utils/api";
import { useApp } from "~/root";
import { STATUS_LABEL, RecordStatus, ImmuneRecord, BatchUpdateResultItem, ProcessLog, AllowedAction } from "~/utils/types";
import { ROLE_LABEL } from "~/utils/auth";

export default function BatchUpdatePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentRole, triggerRefresh, refreshKey } = useApp();
  const state = location.state as { selectedIds?: (number | string)[] } | null;
  const initialSelectedIds = state?.selectedIds || [];

  const [records, setRecords] = useState<ImmuneRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>(initialSelectedIds);
  const [targetStatus, setTargetStatus] = useState<RecordStatus | "">("");
  const [commonComment, setCommonComment] = useState("");
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [updating, setUpdating] = useState(false);
  const [result, setResult] = useState<BatchUpdateResultItem[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [auditLogs, setAuditLogs] = useState<ProcessLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);

  useEffect(() => {
    fetchRecords();
    fetchAudits();
  }, [currentRole, refreshKey]);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const res = await api.getRecords({ page_size: 100, role_view: currentRole });
      let list = res.items || [];
      if (initialSelectedIds.length > 0) {
        const idsStr = initialSelectedIds.map(String);
        const filtered = list.filter((r) => idsStr.includes(String(r.id)));
        if (filtered.length > 0) {
          list = filtered;
        }
      }
      setRecords(list);
      const ids = initialSelectedIds.length > 0
        ? initialSelectedIds
        : list.slice(0, 5).map((r) => r.id);
      setSelectedIds(ids);
    } catch (e: any) {
      showToast(e.message || "加载记录失败", "error");
    } finally {
      setLoading(false);
    }
  };

  const fetchAudits = async () => {
    setAuditLoading(true);
    try {
      const res = await api.getBatchAudits({ page_size: 50 });
      setAuditLogs(res.rawLogs || res.items || []);
    } catch (e: any) {
      showToast(e.message || "加载审计日志失败", "error");
    } finally {
      setAuditLoading(false);
    }
  };

  const availableStatuses = useMemo(() => {
    const statusSet = new Set<RecordStatus>();
    const supportCount: Record<string, number> = {};
    records
      .filter((r) => selectedIds.includes(r.id))
      .forEach((r) => {
        const actions = r.allowedActions || [];
        actions.forEach((a) => {
          const ts = a.targetStatus as RecordStatus;
          statusSet.add(ts);
          supportCount[ts] = (supportCount[ts] || 0) + 1;
        });
      });
    return {
      statuses: Array.from(statusSet),
      supportCount,
      totalSelected: selectedIds.length,
    };
  }, [records, selectedIds]);

  const selectedRecords = records.filter((r) => selectedIds.includes(r.id));

  const isRejectType = targetStatus === "verify_reject" || targetStatus === "confirm_reject";
  const isAbnormalType = targetStatus === "abnormal";

  const handleSelectAll = () => {
    if (selectedIds.length === records.length && records.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(records.map((r) => r.id));
    }
  };

  const handleSelectOne = (id: number | string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const canChangeRecord = (record: ImmuneRecord) => {
    return (record.allowedActions?.length || 0) > 0;
  };

  const getDisallowedReasons = (record: ImmuneRecord): string[] => {
    const reasons: string[] = [];
    (record.disallowedActions || []).forEach((a) => {
      if (a.reasons && a.reasons.length > 0) {
        reasons.push(...a.reasons);
      }
    });
    return Array.from(new Set(reasons));
  };

  const applyCommonComment = () => {
    if (!commonComment.trim() || selectedIds.length === 0) return;
    const newRemarks: Record<string, string> = {};
    selectedIds.forEach((id) => {
      newRemarks[String(id)] = commonComment;
    });
    setRemarks((prev) => ({ ...prev, ...newRemarks }));
    showToast(`已将备注应用到 ${selectedIds.length} 条记录`, "success");
  };

  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      showToast("请至少选择一条记录", "error");
      return;
    }
    if (!targetStatus) {
      showToast("请选择目标状态", "error");
      return;
    }
    if (isRejectType || isAbnormalType) {
      const missingReason = selectedIds.some((id) => !reasons[String(id)]?.trim());
      if (missingReason) {
        showToast(isRejectType ? "退回操作需要为所有记录填写退回原因" : "异常操作需要为所有记录填写异常原因", "error");
        return;
      }
    }

    setUpdating(true);
    try {
      const items = selectedIds.map((id) => {
        const record = records.find((r) => String(r.id) === String(id));
        return {
          id,
          version: record?.version || 1,
          comment: remarks[String(id)] || commonComment || undefined,
          reject_reason: isRejectType ? reasons[String(id)] : undefined,
          abnormal_reason: isAbnormalType ? reasons[String(id)] : undefined,
        };
      });
      const payload = {
        target_status: targetStatus,
        common_comment: commonComment || undefined,
        items,
        role_view: currentRole,
      };
      const res = await api.batchUpdate(payload);
      const results = res.results || [];
      setResult(results);
      setShowResult(true);

      const successCount = results.filter((r) => r.success).length;
      if (successCount === selectedIds.length) {
        showToast("全部更新成功", "success");
      } else if (successCount === 0) {
        showToast("全部更新失败，请查看详情", "error");
      } else {
        showToast(`部分成功 ${successCount}/${selectedIds.length}，请查看详情`, "info");
      }
      triggerRefresh();
      fetchAudits();
    } catch (e: any) {
      showToast(e.message || "批量更新失败", "error");
    } finally {
      setUpdating(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await copyToClipboard(text);
      showToast(`${label}已复制`, "success");
    } catch {
      showToast("复制失败", "error");
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-blue-600 mb-3">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          返回工作台
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 mb-1">批量变更状态</h1>
            <p className="text-sm text-gray-500">
              以 <span className="font-medium text-purple-600">{ROLE_LABEL[currentRole]}</span> 角色批量更新免疫记录状态
            </p>
          </div>
          {initialSelectedIds.length > 0 && (
            <button onClick={() => navigate("/")} className="btn btn-secondary">
              <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              重新选择
            </button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-4 gap-6 mb-6">
        <div className="lg:col-span-3 space-y-6">
          <div className="card overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === records.length && records.length > 0}
                    onChange={handleSelectAll}
                    className="checkbox-custom"
                  />
                  <span className="text-sm font-medium text-gray-700">全选</span>
                </label>
                <div className="h-5 w-px bg-gray-200"></div>
                <span className="text-sm text-gray-500">
                  已选 <span className="font-medium text-blue-600">{selectedIds.length}</span> / {records.length} 条
                </span>
              </div>
              <div className="text-xs text-gray-500">
                可变更状态:{" "}
                {availableStatuses.statuses.length > 0 ? (
                  availableStatuses.statuses.map((s) => (
                    <span key={s} className="inline-flex items-center mr-3">
                      {STATUS_LABEL[s]}
                      <span className="ml-1 text-blue-600 font-medium">
                        {availableStatuses.supportCount[s] || 0}/{availableStatuses.totalSelected}
                      </span>
                    </span>
                  ))
                ) : (
                  <span className="text-red-500">无（请确认选择记录的当前状态及权限）</span>
                )}
              </div>
            </div>

            {loading ? (
              <div className="p-16 text-center text-gray-400">加载中...</div>
            ) : records.length === 0 ? (
              <div className="p-16 text-center text-gray-400">暂无记录</div>
            ) : (
              <div className="overflow-auto max-h-[60vh]">
                <table className="w-full">
                  <thead className="bg-gray-50 sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-12"></th>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">记录编号</th>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">耳号</th>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">疫苗</th>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-36">当前状态</th>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-24">版本</th>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-52">备注</th>
                      {(isRejectType || isAbnormalType) && (
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-52">
                          {isRejectType ? "退回原因" : "异常原因"} <span className="text-red-500">*</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((record) => {
                      const isSelected = selectedIds.includes(record.id);
                      const canChange = canChangeRecord(record);
                      const disallowedReasons = getDisallowedReasons(record);
                      return (
                        <tr
                          key={record.id}
                          className={clsx(
                            "border-b border-gray-100 last:border-0 transition-colors",
                            !isSelected && "opacity-50",
                            isSelected && "bg-blue-50/30"
                          )}
                        >
                          <td className="px-4 py-3 relative group">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectOne(record.id)}
                              disabled={!canChange}
                              className="checkbox-custom"
                              title={!canChange ? disallowedReasons.join("；") || "该状态无可变更目标" : ""}
                            />
                            {!canChange && disallowedReasons.length > 0 && (
                              <div className="absolute left-0 -top-2 z-20 hidden group-hover:block -translate-y-full">
                                <div className="bg-gray-900 text-white text-xs rounded-lg px-3 py-2 max-w-xs shadow-xl whitespace-pre-line border border-gray-700">
                                  <div className="font-medium text-red-300 mb-1">❌ 不可提交原因：</div>
                                  {disallowedReasons.map((r, i) => (
                                    <div key={i}>• {r}</div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => handleCopy(record.recordNo, "记录编号")}
                              className="text-xs font-mono text-gray-700 hover:text-blue-600 hover:underline"
                              title="点击复制"
                            >
                              {record.recordNo}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-mono text-gray-600">{record.earTag}</span>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700">{record.vaccineName}</td>
                          <td className="px-4 py-3">
                            <StatusBadge status={record.status} />
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-mono text-gray-600">v{record.version}</span>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              value={remarks[String(record.id)] || ""}
                              onChange={(e) => setRemarks((prev) => ({ ...prev, [String(record.id)]: e.target.value }))}
                              placeholder="可选"
                              className="w-full px-2 py-1.5 text-xs border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-transparent"
                              disabled={!isSelected}
                            />
                          </td>
                          {(isRejectType || isAbnormalType) && (
                            <td className="px-4 py-3">
                              <input
                                type="text"
                                value={reasons[String(record.id)] || ""}
                                onChange={(e) => setReasons((prev) => ({ ...prev, [String(record.id)]: e.target.value }))}
                                placeholder={isRejectType ? "退回必填" : "异常必填"}
                                className={clsx(
                                  "w-full px-2 py-1.5 text-xs border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-transparent",
                                  isSelected && !reasons[String(record.id)]?.trim() ? "border-red-300 bg-red-50" : "border-gray-200"
                                )}
                                disabled={!isSelected}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5 sticky top-20">
            <h3 className="font-semibold text-gray-800 mb-4">变更配置</h3>

            <div className="space-y-4">
              <div className="p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-gray-500">选中记录</span>
                  <span className="font-bold text-gray-800">{selectedIds.length}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">可操作数量</span>
                  <span className="font-bold text-green-600">
                    {selectedRecords.filter((r) => canChangeRecord(r)).length}
                  </span>
                </div>
                {selectedRecords.some((r) => !canChangeRecord(r)) && (
                  <div className="mt-2 pt-2 border-t border-gray-200">
                    <p className="text-xs text-orange-600">
                      ⚠️ {selectedRecords.filter((r) => !canChangeRecord(r)).length} 条记录无可用操作，悬停复选框查看原因
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label className="label">目标状态 <span className="text-red-500">*</span></label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value as RecordStatus | "")}
                  className="select-field"
                  disabled={availableStatuses.statuses.length === 0}
                >
                  <option value="">请选择目标状态</option>
                  {availableStatuses.statuses.map((s) => {
                    const count = availableStatuses.supportCount[s] || 0;
                    const total = availableStatuses.totalSelected;
                    const partial = count < total;
                    return (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]} {partial ? `(仅 ${count}/${total} 条支持)` : `(${count}/${total})`}
                      </option>
                    );
                  })}
                </select>
                {availableStatuses.statuses.length === 0 && (
                  <p className="text-xs text-red-500 mt-1">当前选中的记录无可变更状态</p>
                )}
                {targetStatus && (availableStatuses.supportCount[targetStatus] || 0) < availableStatuses.totalSelected && (
                  <p className="text-xs text-orange-600 mt-1">
                    注意：仅 {(availableStatuses.supportCount[targetStatus] || 0)}/{availableStatuses.totalSelected} 条记录支持此目标状态，其余将失败
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="label mb-0">统一备注</label>
                  <button
                    onClick={applyCommonComment}
                    disabled={!commonComment.trim() || selectedIds.length === 0}
                    className="text-xs text-blue-600 hover:text-blue-800 disabled:text-gray-400 disabled:cursor-not-allowed"
                  >
                    应用到全部
                  </button>
                </div>
                <textarea
                  value={commonComment}
                  onChange={(e) => setCommonComment(e.target.value)}
                  rows={3}
                  placeholder="统一填写备注，点击「应用到全部」..."
                  className="input-field resize-none text-sm"
                />
              </div>

              {(isRejectType || isAbnormalType) && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-lg">
                  <p className="text-xs text-red-600">
                    ⚠️ {isRejectType ? "退回操作需要为每条记录单独填写退回原因" : "异常操作需要为每条记录单独填写异常原因"}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-gray-100 space-y-2">
              <button
                onClick={handleSubmit}
                disabled={selectedIds.length === 0 || !targetStatus || updating}
                className={clsx(
                  "w-full btn py-2.5",
                  isRejectType || isAbnormalType
                    ? "btn-danger"
                    : targetStatus === "confirm_pass"
                    ? "btn-success"
                    : "btn-primary"
                )}
              >
                {updating ? (
                  <span className="inline-flex items-center gap-2">
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    处理中...
                  </span>
                ) : (
                  "执行批量变更"
                )}
              </button>

              <button
                onClick={() => {
                  setSelectedIds([]);
                  setTargetStatus("");
                  setCommonComment("");
                  setRemarks({});
                  setReasons({});
                }}
                className="w-full btn btn-secondary"
              >
                重置选择
              </button>
            </div>

            <div className="mt-4 p-3 bg-blue-50 rounded-lg">
              <p className="text-xs font-medium text-blue-700 mb-1.5">💡 操作提示</p>
              <ul className="text-xs text-blue-600 space-y-0.5">
                <li>• 批量操作会携带每条记录的最新 version</li>
                <li>• 版本冲突会导致单条失败，不影响其他记录</li>
                <li>• 所有操作将记录审计日志，可追溯</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800">批量操作审计留痕</h2>
        </div>
        <div className="overflow-auto">
          {auditLoading ? (
            <div className="p-12 text-center text-gray-400 text-sm">加载中...</div>
          ) : auditLogs.length === 0 ? (
            <div className="p-12 text-center text-gray-400 text-sm">暂无审计记录</div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">操作人</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">角色</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">动作</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">状态流转</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">备注</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">IP</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase">时间</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 50).map((log) => (
                  <tr key={log.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="px-5 py-3 text-sm text-gray-700">{log.operatorName || "-"}</td>
                    <td className="px-5 py-3 text-sm text-gray-700">
                      {log.operatorRole ? ROLE_LABEL[log.operatorRole] : "-"}
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-700">{log.action || "-"}</td>
                    <td className="px-5 py-3 text-sm">
                      {log.fromStatus && log.toStatus ? (
                        <span className="inline-flex items-center gap-1">
                          <StatusBadge status={log.fromStatus} />
                          <svg className="w-3 h-3 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                          <StatusBadge status={log.toStatus} />
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-600 max-w-xs truncate">{log.comment || "-"}</td>
                    <td className="px-5 py-3 text-sm text-gray-500 font-mono text-xs">{log.ip || "-"}</td>
                    <td className="px-5 py-3 text-sm text-gray-500">{formatDate(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <BatchResultModal
        open={showResult}
        onClose={() => setShowResult(false)}
        title="批量变更结果"
        results={result}
      />
    </div>
  );
}

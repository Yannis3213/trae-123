import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "@remix-run/react";
import clsx from "clsx";
import StatusBadge from "./StatusBadge";
import RoleGate from "./RoleGate";
import { api, copyToClipboard, formatDate, showToast } from "~/utils/api";
import { useApp } from "~/root";
import type { ImmuneRecord, RecordStatus, AllowedAction } from "~/utils/types";
import { getStatusActions, ROLE_LABEL } from "~/utils/auth";

type RecordQueueProps = {
  selectedIds?: (string | number)[];
  onSelectChange?: (selected: (string | number)[]) => void;
  refreshKey?: number;
};

export default function RecordQueue({
  selectedIds: externalSelected,
  onSelectChange,
  refreshKey,
}: RecordQueueProps) {
  const { currentRole } = useApp();
  const navigate = useNavigate();
  const [records, setRecords] = useState<ImmuneRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState<RecordStatus | "">("");
  const [keyword, setKeyword] = useState("");
  const [tempKeyword, setTempKeyword] = useState("");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [onlyAbnormal, setOnlyAbnormal] = useState(false);
  const [selected, setSelected] = useState<(string | number)[]>(externalSelected || []);
  const [searchDebounce, setSearchDebounce] = useState<number | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    record: ImmuneRecord | null;
    target: RecordStatus | null;
    label: string;
  }>({ open: false, record: null, target: null, label: "" });

  const [tooltipRecordId, setTooltipRecordId] = useState<number | null>(null);
  const [tooltipTarget, setTooltipTarget] = useState<string | null>(null);

  useEffect(() => {
    if (externalSelected) {
      setSelected(externalSelected);
    }
  }, [externalSelected]);

  useEffect(() => {
    fetchRecords();
  }, [page, pageSize, statusFilter, keyword, onlyOverdue, onlyAbnormal, currentRole, refreshKey]);

  useEffect(() => {
    if (searchDebounce) {
      clearTimeout(searchDebounce);
    }
    const id = window.setTimeout(() => {
      setKeyword(tempKeyword || "");
      setPage(1);
    }, 500);
    setSearchDebounce(id);
    return () => {
      if (searchDebounce) clearTimeout(searchDebounce);
    };
  }, [tempKeyword]);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const params: any = {
        page,
        page_size: pageSize,
      };
      if (statusFilter) params.status = statusFilter;
      params.role_view = currentRole;
      const res = await api.getRecords(params);
      setRecords(res.items || []);
      setTotal(res.total || 0);
      setSummary(res.summary || {});
    } catch (e: any) {
      showToast(e.message || "加载失败", "error");
      setRecords([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / pageSize) || 1;

  const allSelected = records.length > 0 && records.every((r) => selected.includes(r.id));
  const someSelected = records.some((r) => selected.includes(r.id)) && !allSelected;

  const handleSelectAll = () => {
    if (allSelected) {
      const newSelected = selected.filter((id) => !records.some((r) => r.id === id));
      setSelected(newSelected);
      onSelectChange?.(newSelected);
    } else {
      const newSelected = [...new Set([...selected, ...records.map((r) => r.id)])];
      setSelected(newSelected);
      onSelectChange?.(newSelected);
    }
  };

  const handleSelectOne = (id: number | string) => {
    let newSelected: (string | number)[];
    if (selected.includes(id)) {
      newSelected = selected.filter((s) => s !== id);
    } else {
      newSelected = [...selected, id];
    }
    setSelected(newSelected);
    onSelectChange?.(newSelected);
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await copyToClipboard(text);
      showToast(`${label}已复制`, "success");
    } catch {
      showToast("复制失败", "error");
    }
  };

  const handleQuickAction = (record: ImmuneRecord, action: { label: string; target: RecordStatus }) => {
    setConfirmModal({ open: true, record, target: action.target, label: action.label });
  };

  const confirmAction = async () => {
    if (!confirmModal.record || !confirmModal.target) return;
    try {
      const actions = getStatusActions(confirmModal.record.status, currentRole);
      const actionConfig = actions.find((a) => a.target === confirmModal.target);
      await api.updateRecordStatus(confirmModal.record.id, {
        version: confirmModal.record.version,
        target_status: confirmModal.target,
        comment: `${confirmModal.label}操作`,
        audit_status: actionConfig?.audit,
      });
      showToast(`${confirmModal.label}成功`, "success");
      setConfirmModal({ open: false, record: null, target: null, label: "" });
      fetchRecords();
    } catch (e: any) {
      showToast(e.message || "操作失败", "error");
    }
  };

  const statusOptions: { value: RecordStatus | ""; label: string }[] = [
    { value: "", label: "全部状态" },
    { value: "pending_submit", label: "待提交" },
    { value: "pending_verify", label: "待核验" },
    { value: "vet_pass", label: "核验通过" },
    { value: "pending_confirm", label: "待确认" },
    { value: "confirm_pass", label: "已完成" },
    { value: "verify_reject", label: "核验失败" },
    { value: "confirm_reject", label: "确认退回" },
    { value: "abnormal", label: "异常" },
  ];

  const stats = useMemo(() => {
    return {
      todo: summary.todoCount ?? 0,
      overdue: summary.overdueCount ?? 0,
      abnormal: summary.abnormalCount ?? 0,
    };
  }, [summary]);

  return (
    <div className="card flex flex-col h-full">
      <div className="p-4 border-b border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold text-gray-800">免疫记录队列</h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-1 rounded bg-blue-50 text-blue-600">待办 {stats.todo}</span>
              <span className="px-2 py-1 rounded bg-yellow-50 text-yellow-600">超期 {stats.overdue}</span>
              <span className="px-2 py-1 rounded bg-red-50 text-red-600">异常 {stats.abnormal}</span>
            </div>
          </div>
          <RoleGate role={["breeder", "vet", "manager"]} fallback={<></>}>
            <button
              onClick={() =>
                navigate("/batch/update", {
                  state: { selectedIds: selected.map(String) },
                })
              }
              disabled={selected.length === 0}
              className={clsx("btn", selected.length > 0 ? "btn-primary" : "btn-secondary")}
            >
              批量变更 ({selected.length})
            </button>
          </RoleGate>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as RecordStatus | "");
              setPage(1);
            }}
            className="select-field w-40"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="relative flex-1 max-w-xs">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={tempKeyword}
              onChange={(e) => setTempKeyword(e.target.value)}
              placeholder="搜索记录编号/耳号..."
              className="input-field pl-9"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyOverdue}
              onChange={(e) => {
                setOnlyOverdue(e.target.checked);
                setPage(1);
              }}
              className="checkbox-custom"
            />
            <span className="text-sm text-gray-600">只看超期</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyAbnormal}
              onChange={(e) => {
                setOnlyAbnormal(e.target.checked);
                setPage(1);
              }}
              className="checkbox-custom"
            />
            <span className="text-sm text-gray-600">只看异常</span>
          </label>

          <button onClick={fetchRecords} className="btn btn-secondary">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full">
          <thead className="table-header sticky top-0">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={handleSelectAll}
                  className="checkbox-custom"
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">记录编号</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">耳号</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">畜禽类型</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">疫苗名称</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">接种日期</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">状态</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">当前处理人</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">标记</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">创建时间</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} className="px-4 py-16 text-center text-gray-500">
                  <div className="inline-flex items-center gap-2">
                    <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    加载中...
                  </div>
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-16 text-center text-gray-500">
                  <svg
                    className="w-12 h-12 mx-auto mb-3 text-gray-300"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  暂无记录
                </td>
              </tr>
            ) : (
              records.map((record) => {
                const backendAllowed = record.allowedActions || [];
                const backendDisallowed = record.disallowedActions || [];
                const allActions = [
                  ...backendAllowed.map((a) => ({ ...a, enabled: true })),
                  ...backendDisallowed.map((a) => ({ ...a, enabled: false })),
                ];
                return (
                  <tr
                    key={record.id}
                    className={clsx("table-row group", record.overdueFlag === 1 && "row-overdue")}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.includes(record.id)}
                        onChange={() => handleSelectOne(record.id)}
                        className="checkbox-custom"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleCopy(record.recordNo, "记录编号")}
                          className="text-blue-600 hover:text-blue-800 font-mono text-xs hover:underline"
                          title="点击复制"
                        >
                          {record.recordNo}
                        </button>
                        <Link
                          to={`/records/${record.id}`}
                          className="text-xs text-gray-400 hover:text-blue-600"
                        >
                          查看
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleCopy(record.earTag, "耳号")}
                        className="font-mono text-xs hover:text-blue-600 hover:underline"
                        title="点击复制"
                      >
                        {record.earTag}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{record.animalType}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{record.vaccineName}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{formatDate(record.inoculateDate)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={record.status} />
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{record.currentHandlerName || "-"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {record.overdueFlag === 1 && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700"
                            title="超期"
                          >
                            ⚠️ 超期
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{formatDate(record.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Link to={`/records/${record.id}`} className="btn btn-primary !px-3 !py-1 text-xs">
                          详情
                        </Link>
                        {allActions.slice(0, 3).map((action) => {
                          const target = action.targetStatus as RecordStatus;
                          const btnClass = target.includes("reject")
                            ? "btn-danger"
                            : target === "abnormal"
                            ? "btn-danger"
                            : target.includes("pass") || target === "confirm_pass"
                            ? "btn-success"
                            : "btn-warning";
                          const showTooltip =
                            tooltipRecordId === record.id && tooltipTarget === action.targetStatus;
                          return (
                            <div key={action.targetStatus} className="relative inline-block">
                              <button
                                onClick={() => {
                                  if (action.enabled) {
                                    handleQuickAction(record, { label: action.label, target });
                                  }
                                }}
                                disabled={!action.enabled}
                                className={`btn ${btnClass} !px-3 !py-1 text-xs ${
                                  !action.enabled ? "opacity-50 cursor-not-allowed" : ""
                                }`}
                                onMouseEnter={() => {
                                  if (!action.enabled) {
                                    setTooltipRecordId(record.id);
                                    setTooltipTarget(action.targetStatus);
                                  }
                                }}
                                onMouseLeave={() => {
                                  setTooltipRecordId(null);
                                  setTooltipTarget(null);
                                }}
                              >
                                {action.label}
                              </button>
                              {showTooltip && action.reasons && action.reasons.length > 0 && (
                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-gray-800 text-white text-xs rounded-lg whitespace-nowrap z-50 shadow-lg">
                                  {action.reasons.join("；")}
                                  <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-800"></div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="p-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-gray-500">
          显示 <span className="font-medium text-gray-700">{Math.min((page - 1) * pageSize + 1, total)}</span> -{" "}
          <span className="font-medium text-gray-700">{Math.min(page * pageSize, total)}</span> 条，共{" "}
          <span className="font-medium text-gray-700">{total}</span> 条
          {selected.length > 0 && <span className="ml-3 text-blue-600">已选 {selected.length} 条</span>}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="btn btn-secondary !px-3 !py-1.5 text-xs"
          >
            上一页
          </button>
          <span className="text-sm text-gray-600 px-3">
            第 <span className="font-medium text-gray-800">{page}</span> / {totalPages} 页
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="btn btn-secondary !px-3 !py-1.5 text-xs"
          >
            下一页
          </button>
        </div>

        {selected.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                navigate("/batch/update", {
                  state: { selectedIds: selected.map(String) },
                })
              }
              className="btn btn-primary !py-1.5 text-xs"
            >
              批量变更
            </button>
            <button
              onClick={() => {
                setSelected([]);
                onSelectChange?.([]);
              }}
              className="btn btn-secondary !py-1.5 text-xs"
            >
              取消选择
            </button>
          </div>
        )}
      </div>

      {confirmModal.open && confirmModal.record && (
        <div className="modal-overlay" onClick={() => setConfirmModal({ open: false, record: null, target: null, label: "" })}>
          <div className="modal-content w-[90vw] max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-800">确认操作</h2>
            </div>
            <div className="p-5">
              <p className="text-sm text-gray-600 mb-3">
                确认对记录 <span className="font-mono font-medium">{confirmModal.record.recordNo}</span> 执行
                <span className="font-semibold text-blue-600 mx-1">{confirmModal.label}</span>操作？
              </p>
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <span>当前状态:</span>
                <StatusBadge status={confirmModal.record.status} />
              </div>
            </div>
            <div className="p-5 border-t border-gray-100 flex justify-end gap-2">
              <button
                onClick={() => setConfirmModal({ open: false, record: null, target: null, label: "" })}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button onClick={confirmAction} className="btn btn-primary">
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

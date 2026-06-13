import { useEffect, useState, Fragment } from "react";
import AppLayout from "~/components/AppLayout";
import { apiRequest } from "~/utils/api";
import { STATUS_MAP } from "~/types";
import type {
  BatchDetail,
  BatchException,
  BatchAuditNote,
  LedgerItem,
  FailedItem,
  RetryResult,
  User,
} from "~/types";

interface Ledger {
  id: string;
  ledgerNo: string;
  sourceSystem: string;
  importDiff: string;
  workOrderId: string;
  createdAt: string;
  orderNo: string;
  status: string;
  statusName: string;
  batchNo: string;
}

interface Batch {
  id: string;
  batchNo: string;
  source: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importedAt: string;
  remarks: string;
  importedByName: string;
}

const ERROR_CODE_MAP: Record<string, { label: string; color: string }> = {
  OVERWRITE_BLOCKED: { label: "覆盖请求拦截", color: "bg-red-100 text-red-700" },
  DUPLICATE_LEDGER: { label: "重复台账", color: "bg-yellow-100 text-yellow-700" },
  ONLINE_OFFLINE_CONFLICT: { label: "线上线下冲突", color: "bg-orange-100 text-orange-700" },
  LEDGER_CREATE_ERROR: { label: "台账创建失败", color: "bg-red-100 text-red-700" },
  ORDER_CREATE_ERROR: { label: "工单创建失败", color: "bg-red-100 text-red-700" },
};

export default function LedgersPage() {
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ledgers" | "batches">("ledgers");
  const [selectedBatch, setSelectedBatch] = useState("");
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [batchDetail, setBatchDetail] = useState<BatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"ledgers" | "exceptions" | "audit">("ledgers");
  const [selectedFailedItems, setSelectedFailedItems] = useState<Set<string>>(new Set());
  const [retryLoading, setRetryLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const loadCurrentUser = async () => {
    try {
      const user = await apiRequest<User>("/auth/me");
      setCurrentUser(user);
    } catch (err) {
      console.error(err);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [ledgersRes, batchesRes] = await Promise.all([
        apiRequest<Ledger[]>(`/import/ledgers${selectedBatch ? `?batchId=${selectedBatch}` : ""}`),
        apiRequest<Batch[]>("/import/batches"),
      ]);
      setLedgers(ledgersRes);
      setBatches(batchesRes);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const canRetry = () => {
    if (!currentUser) return false;
    return currentUser.role === "window_staff" || currentUser.role === "meter_supervisor";
  };

  const parseOriginalData = (data: string) => {
    try {
      const obj = JSON.parse(data);
      return Object.entries(obj)
        .filter(([k]) => !k.includes("overwrite") && !k.includes("force"))
        .slice(0, 6)
        .map(([k, v]) => `${k}: ${v}`)
        .join(" | ");
    } catch {
      return data;
    }
  };

  const formatOriginalData = (data: string) => {
    try {
      const obj = JSON.parse(data);
      return JSON.stringify(obj, null, 2);
    } catch {
      return data;
    }
  };

  const getRetryStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return { label: "待重试", color: "bg-yellow-100 text-yellow-700" };
      case "retrying":
        return { label: "重试中", color: "bg-blue-100 text-blue-700" };
      case "succeeded":
        return { label: "重成功", color: "bg-green-100 text-green-700" };
      case "failed":
        return { label: "重失败", color: "bg-red-100 text-red-700" };
      default:
        return { label: status, color: "bg-gray-100 text-gray-700" };
    }
  };

  const toggleFailedItemSelection = (id: string) => {
    const next = new Set(selectedFailedItems);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedFailedItems(next);
  };

  const hasOverwriteParam = (data: string) => {
    try {
      const obj = JSON.parse(data);
      const keys = Object.keys(obj).map((k) => k.toLowerCase());
      return keys.some(
        (k) =>
          k.includes("overwrite") ||
          k.includes("force") ||
          obj[k] === "true" ||
          obj[k] === true ||
          obj[k] === "1"
      );
    } catch {
      return data.includes("overwrite=true") || data.includes("force=true");
    }
  };

  const isActuallyRetryable = (item: FailedItem) => {
    if (item.retryStatus !== "pending" && item.retryStatus !== "failed") {
      return false;
    }
    if (item.errorCode === "OVERWRITE_BLOCKED" && hasOverwriteParam(item.originalData)) {
      return false;
    }
    return true;
  };

  const getItemBlockedReason = (item: FailedItem) => {
    if (item.retryStatus === "succeeded") return "已重试成功";
    if (item.retryStatus === "retrying") return "重试中";
    if (item.errorCode === "OVERWRITE_BLOCKED" && hasOverwriteParam(item.originalData)) {
      return "原始数据仍含覆盖参数，需移除后再重试";
    }
    return "";
  };

  const selectAllRetryable = () => {
    if (!batchDetail?.failedItems) return;
    const retryable = batchDetail.failedItems.filter((f) => isActuallyRetryable(f));
    if (selectedFailedItems.size === retryable.length && retryable.length > 0) {
      setSelectedFailedItems(new Set());
    } else {
      setSelectedFailedItems(new Set(retryable.map((f) => f.id)));
    }
  };

  const handleRetry = async (errorCodes: string[] = []) => {
    if (!batchDetail) return;
    setRetryLoading(true);
    try {
      const itemIds = Array.from(selectedFailedItems);
      const result = await apiRequest<RetryResult>("/import/retry", {
        method: "POST",
        body: JSON.stringify({
          batchId: batchDetail.id,
          itemIds: itemIds.length > 0 ? itemIds : [],
          errorCodes,
        }),
      });
      alert(
        `重试完成：共 ${result.total} 条，成功 ${result.success} 条，失败 ${result.fail} 条`
      );
      setSelectedFailedItems(new Set());
      await loadBatchDetail(batchDetail.id);
    } catch (err: any) {
      alert(`重试失败：${err.message}`);
    } finally {
      setRetryLoading(false);
    }
  };

  const loadBatchDetail = async (batchId: string) => {
    setDetailLoading(true);
    try {
      const data = await apiRequest<BatchDetail>(`/import/batches/${batchId}`);
      setBatchDetail(data);
    } catch (err: any) {
      console.error(err);
      setBatchDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleBatchExpand = (batchId: string) => {
    if (expandedBatchId === batchId) {
      setExpandedBatchId(null);
      setBatchDetail(null);
    } else {
      setExpandedBatchId(batchId);
      setDetailTab("ledgers");
      loadBatchDetail(batchId);
    }
  };

  useEffect(() => {
    loadCurrentUser();
  }, []);

  useEffect(() => {
    loadData();
  }, [selectedBatch]);

  useEffect(() => {
    setSelectedFailedItems(new Set());
  }, [expandedBatchId]);

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "pending_review":
        return "status-badge-pending";
      case "review_passed":
        return "status-badge-passed";
      case "synced":
        return "status-badge-synced";
      case "returned":
        return "status-badge-returned";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getErrorCodeBadge = (code: string) => {
    const info = ERROR_CODE_MAP[code];
    if (info) {
      return { label: info.label, color: info.color };
    }
    return { label: code, color: "bg-gray-100 text-gray-700" };
  };

  const renderDetailContent = () => {
    if (detailLoading) {
      return (
        <div className="text-center py-8 text-gray-500">加载中...</div>
      );
    }

    if (!batchDetail) {
      return (
        <div className="text-center py-8 text-gray-400">
          暂无详细数据（后端接口待实现）
        </div>
      );
    }

    if (detailTab === "ledgers") {
      const items = batchDetail.ledgers || [];
      return (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>台账号</th>
                <th>工单号</th>
                <th>来源系统</th>
                <th>状态</th>
                <th>导入差异</th>
                <th>导入时间</th>
                <th>结果</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-6 text-gray-500">
                    暂无台账数据
                  </td>
                </tr>
              ) : (
                items.map((item: LedgerItem) => (
                  <tr key={item.id}>
                    <td>
                      <span className="font-mono">{item.ledgerNo}</span>
                    </td>
                    <td>
                      {item.orderNo ? (
                        <span className="font-mono text-water-600">
                          {item.orderNo}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td>{item.sourceSystem || "-"}</td>
                    <td>
                      {item.status ? (
                        <span
                          className={`badge ${getStatusBadgeClass(item.status)}`}
                        >
                          {STATUS_MAP[item.status]?.label || item.statusName || item.status}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="max-w-xs">
                      <div className="text-xs text-gray-600 truncate" title={item.importDiff}>
                        {item.importDiff || "-"}
                      </div>
                    </td>
                    <td className="text-sm text-gray-500">
                      {item.createdAt}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.success
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {item.success ? "成功" : "失败"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    if (detailTab === "exceptions") {
      const failedItems = batchDetail.failedItems || [];
      const retryableItems = failedItems.filter((f) => isActuallyRetryable(f));
      const dupItems = failedItems.filter(
        (f) => f.errorCode === "DUPLICATE_LEDGER" && isActuallyRetryable(f)
      );
      const conflictItems = failedItems.filter(
        (f) => f.errorCode === "ONLINE_OFFLINE_CONFLICT" && isActuallyRetryable(f)
      );
      const overwriteItems = failedItems.filter(
        (f) => f.errorCode === "OVERWRITE_BLOCKED" && isActuallyRetryable(f)
      );

      return (
        <div>
          {canRetry() && failedItems.length > 0 && (
            <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      selectedFailedItems.size === retryableItems.length &&
                      retryableItems.length > 0
                    }
                    onChange={selectAllRetryable}
                    disabled={retryableItems.length === 0 || retryLoading}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium text-blue-800">
                    全选可重试项 ({retryableItems.length}条)
                  </span>
                </label>
                {selectedFailedItems.size > 0 && (
                  <span className="text-sm text-blue-700">
                    已选择 {selectedFailedItems.size} 条
                  </span>
                )}
                {failedItems.length > retryableItems.length && (
                  <span className="text-xs text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
                    另有 {failedItems.length - retryableItems.length} 条不符合重试规则，已置灰
                  </span>
                )}
                <div className="flex gap-2 ml-auto flex-wrap">
                  <button
                    className="btn btn-secondary text-sm"
                    disabled={retryLoading || dupItems.length === 0}
                    onClick={() => handleRetry(["DUPLICATE_LEDGER"])}
                    title={dupItems.length === 0 ? "暂无可重试的重复台账项" : `重试${dupItems.length}条重复台账`}
                  >
                    🔄 重复台账 ({dupItems.length})
                  </button>
                  <button
                    className="btn btn-secondary text-sm"
                    disabled={retryLoading || conflictItems.length === 0}
                    onClick={() => handleRetry(["ONLINE_OFFLINE_CONFLICT"])}
                    title={conflictItems.length === 0 ? "暂无可重试的线上线下冲突项" : `重试${conflictItems.length}条线上线下冲突`}
                  >
                    🔄 线上线下冲突 ({conflictItems.length})
                  </button>
                  <button
                    className="btn btn-secondary text-sm"
                    disabled={retryLoading || overwriteItems.length === 0}
                    onClick={() => handleRetry(["OVERWRITE_BLOCKED"])}
                    title={overwriteItems.length === 0 ? "暂无可重试的覆盖请求项（仍含覆盖参数）" : `重试${overwriteItems.length}条覆盖请求`}
                  >
                    🔄 覆盖请求 ({overwriteItems.length})
                  </button>
                  <button
                    className="btn btn-primary text-sm"
                    disabled={retryLoading || selectedFailedItems.size === 0}
                    onClick={() => handleRetry([])}
                  >
                    🔄 重试选中 ({selectedFailedItems.size})
                  </button>
                </div>
              </div>
            </div>
          )}

          {retryLoading && (
            <div className="mb-4 p-3 bg-blue-50 rounded-lg text-blue-700 text-sm flex items-center gap-2">
              <span className="animate-spin">⟳</span> 正在重试...
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-10">
                    {canRetry() && <span className="text-xs text-gray-500">选</span>}
                  </th>
                  <th>台账号</th>
                  <th>工单号</th>
                  <th>来源系统</th>
                  <th>错误码</th>
                  <th>失败原因</th>
                  <th>原始数据摘要</th>
                  <th>重试状态</th>
                  <th>重试次数</th>
                  <th>失败时间</th>
                </tr>
              </thead>
              <tbody>
                {failedItems.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-8 text-gray-500">
                      暂无失败明细
                    </td>
                  </tr>
                ) : (
                  failedItems.map((item: FailedItem) => {
                    const codeBadge = getErrorCodeBadge(item.errorCode);
                    const retryBadge = getRetryStatusBadge(item.retryStatus);
                    const actuallyRetryable = isActuallyRetryable(item);
                    const blockedReason = getItemBlockedReason(item);

                    return (
                      <Fragment key={item.id}>
                        <tr
                          className={`${
                            actuallyRetryable && canRetry()
                              ? "cursor-pointer hover:bg-blue-50"
                              : "bg-gray-50 opacity-70"
                          }`}
                          onClick={() => {
                            if (actuallyRetryable && canRetry()) {
                              toggleFailedItemSelection(item.id);
                            }
                          }}
                        >
                          <td>
                            {actuallyRetryable && canRetry() ? (
                              <input
                                type="checkbox"
                                checked={selectedFailedItems.has(item.id)}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  toggleFailedItemSelection(item.id);
                                }}
                                className="w-4 h-4"
                              />
                            ) : canRetry() ? (
                              <span
                                className="inline-block w-4 h-4 text-gray-300 text-center"
                                title={blockedReason}
                              >
                                🔒
                              </span>
                            ) : null}
                          </td>
                          <td>
                            <span className="font-mono text-water-600">
                              {item.ledgerNo}
                            </span>
                          </td>
                          <td>
                            {item.orderNo ? (
                              <span className="font-mono text-gray-600">
                                {item.orderNo}
                              </span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td>
                            <span className="text-sm text-gray-600">
                              {item.sourceSystem || "-"}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${codeBadge.color}`}>
                              {codeBadge.label}
                            </span>
                          </td>
                          <td className="max-w-xs">
                            <div
                              className="text-sm text-gray-700"
                              title={item.reason}
                            >
                              {item.reason}
                              {blockedReason && (
                                <div className="text-xs text-orange-600 mt-1" title={blockedReason}>
                                  ⚠ {blockedReason}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="max-w-xs">
                            <div
                              className="text-xs text-gray-500 font-mono truncate"
                              title={formatOriginalData(item.originalData)}
                            >
                              {parseOriginalData(item.originalData)}
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${retryBadge.color}`}>
                              {retryBadge.label}
                            </span>
                          </td>
                          <td className="text-center text-sm text-gray-600">
                            {item.retryCount}
                          </td>
                          <td className="text-sm text-gray-500">
                            {item.createdAt}
                          </td>
                        </tr>
                        {item.retryCount > 0 && (
                          <tr className={!actuallyRetryable ? "bg-gray-50 opacity-70" : ""}>
                            <td colSpan={10} className="bg-gray-50 px-6 py-2">
                              <div className="text-xs text-gray-500 pl-8">
                                📌 上次重试: {item.lastRetryAt || "-"}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {failedItems.length > 0 && (
            <div className="mt-4 p-4 bg-gray-50 rounded-lg text-xs text-gray-500">
              <div className="font-medium text-gray-700 mb-2">📋 失败项说明与重试规则</div>
              <ul className="space-y-1 list-disc list-inside">
                <li>
                  <strong>重复台账 (DUPLICATE_LEDGER)</strong>: 台账号已存在，需删除或修改原台账后再重试（后端统一校验）
                </li>
                <li>
                  <strong>线上线下冲突 (ONLINE_OFFLINE_CONFLICT)</strong>: 工单号已存在于系统，需删除或修改原工单后再重试（后端统一校验）
                </li>
                <li>
                  <strong>覆盖请求 (OVERWRITE_BLOCKED)</strong>: 原始数据含 overwrite/force 参数，<span className="text-orange-600 font-medium">必须先移除覆盖参数后方可重试</span>
                </li>
                <li>
                  <strong>统一规则</strong>: 三类拦截规则均由后端强制执行，无任何强制绕过路径
                </li>
              </ul>
            </div>
          )}
        </div>
      );
    }

    if (detailTab === "audit") {
      const notes = batchDetail.auditNotes || [];
      return (
        <div className="space-y-3">
          {notes.length === 0 ? (
            <div className="text-center py-6 text-gray-500">
              暂无审计记录
            </div>
          ) : (
            notes.map((note: BatchAuditNote) => (
              <div
                key={note.id}
                className="p-4 bg-gray-50 rounded-lg border border-gray-200"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-900">
                      {note.operatorName}
                    </span>
                    <span className="text-xs text-gray-500 bg-gray-200 px-2 py-0.5 rounded">
                      {note.operatorRole || "-"}
                    </span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {note.createdAt}
                  </span>
                </div>
                <div className="text-sm text-gray-700">{note.note}</div>
              </div>
            ))
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <AppLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">离线台账追踪</h1>
        <p className="text-gray-500 mt-1">
          追溯批量导入的离线台账数据、批次信息、来源差异及冲突记录
        </p>
      </div>

      <div className="card overflow-hidden mb-6">
        <div className="flex border-b border-gray-200">
          <button
            className={`px-6 py-4 font-medium transition-colors ${
              activeTab === "ledgers"
                ? "text-water-600 border-b-2 border-water-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
            onClick={() => setActiveTab("ledgers")}
          >
            📚 离线台账
          </button>
          <button
            className={`px-6 py-4 font-medium transition-colors ${
              activeTab === "batches"
                ? "text-water-600 border-b-2 border-water-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
            onClick={() => setActiveTab("batches")}
          >
            📦 导入批次
          </button>
        </div>

        {activeTab === "ledgers" && (
          <div className="p-6">
            <div className="flex gap-4 mb-4">
              <div className="min-w-64">
                <label className="label">按批次筛选</label>
                <select
                  className="input"
                  value={selectedBatch}
                  onChange={(e) => setSelectedBatch(e.target.value)}
                >
                  <option value="">全部批次</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchNo} ({b.source})
                    </option>
                  ))}
                </select>
              </div>
              <div className="self-end">
                <button className="btn btn-secondary" onClick={loadData}>
                  🔄 刷新
                </button>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-12 text-gray-500">加载中...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>台账号</th>
                      <th>批次号</th>
                      <th>来源系统</th>
                      <th>关联工单号</th>
                      <th>工单状态</th>
                      <th>导入差异</th>
                      <th>导入时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-8 text-gray-500">
                          暂无台账数据
                        </td>
                      </tr>
                    ) : (
                      ledgers.map((ledger) => (
                        <tr key={ledger.id}>
                          <td>
                            <span className="font-mono">{ledger.ledgerNo}</span>
                          </td>
                          <td>{ledger.batchNo || "-"}</td>
                          <td>{ledger.sourceSystem || "-"}</td>
                          <td>
                            {ledger.orderNo ? (
                              <span className="font-mono text-water-600">
                                {ledger.orderNo}
                              </span>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td>
                            {ledger.status ? (
                              <span
                                className={`badge ${getStatusBadgeClass(
                                  ledger.status
                                )}`}
                              >
                                {STATUS_MAP[ledger.status]?.label ||
                                  ledger.status}
                              </span>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="max-w-xs">
                            <div className="text-xs text-gray-600 truncate" title={ledger.importDiff}>
                              {ledger.importDiff || "-"}
                            </div>
                          </td>
                          <td className="text-sm text-gray-500">
                            {ledger.createdAt}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "batches" && (
          <div className="p-6">
            {loading ? (
              <div className="text-center py-12 text-gray-500">加载中...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-10"></th>
                      <th>批次号</th>
                      <th>来源</th>
                      <th>总数</th>
                      <th>成功</th>
                      <th>失败</th>
                      <th>成功率</th>
                      <th>导入人</th>
                      <th>导入时间</th>
                      <th>备注</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-center py-8 text-gray-500">
                          暂无批次数据
                        </td>
                      </tr>
                    ) : (
                      batches.map((batch) => (
                        <Fragment key={batch.id}>
                          <tr
                            className="cursor-pointer"
                            onClick={() => toggleBatchExpand(batch.id)}
                          >
                            <td>
                              <span
                                className={`inline-block transition-transform ${
                                  expandedBatchId === batch.id ? "rotate-90" : ""
                                }`}
                              >
                                ▶
                              </span>
                            </td>
                            <td>
                              <button
                                className="font-mono text-water-600 hover:text-water-800"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedBatch(batch.id);
                                  setActiveTab("ledgers");
                                }}
                              >
                                {batch.batchNo}
                              </button>
                            </td>
                            <td>{batch.source}</td>
                            <td>{batch.totalCount}</td>
                            <td className="text-green-600 font-medium">
                              {batch.successCount}
                            </td>
                            <td className="text-red-600 font-medium">
                              {batch.failCount}
                            </td>
                            <td>
                              {batch.totalCount > 0
                                ? (
                                    (batch.successCount / batch.totalCount) *
                                    100
                                  ).toFixed(1)
                                : 0}
                              %
                            </td>
                            <td>{batch.importedByName}</td>
                            <td className="text-sm text-gray-500">
                              {batch.importedAt}
                            </td>
                            <td className="text-sm text-gray-500 max-w-xs truncate">
                              {batch.remarks || "-"}
                            </td>
                          </tr>
                          {expandedBatchId === batch.id && (
                            <tr>
                              <td colSpan={10} className="p-0">
                                <div className="bg-gray-50 border-t border-b border-gray-200">
                                  <div className="px-6 py-3 border-b border-gray-200 bg-white">
                                    <div className="flex gap-4">
                                      <button
                                        className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                                          detailTab === "ledgers"
                                            ? "bg-water-50 text-water-700"
                                            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                        }`}
                                        onClick={() => setDetailTab("ledgers")}
                                      >
                                        📋 台账明细
                                      </button>
                                      <button
                                        className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                                          detailTab === "exceptions"
                                            ? "bg-water-50 text-water-700"
                                            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                        }`}
                                        onClick={() => setDetailTab("exceptions")}
                                      >
                                        ⚠️ 失败异常
                                      </button>
                                      <button
                                        className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                                          detailTab === "audit"
                                            ? "bg-water-50 text-water-700"
                                            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                        }`}
                                        onClick={() => setDetailTab("audit")}
                                      >
                                        📝 审计记录
                                      </button>
                                    </div>
                                  </div>
                                  <div className="p-6">
                                    {renderDetailContent()}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card p-6">
        <h3 className="text-lg font-bold mb-4">⚡ 冲突拦截规则</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-200">
            <div className="font-medium text-yellow-800 mb-2">🔄 重复回填拦截</div>
            <p className="text-sm text-yellow-700">
              相同台账号重复导入将被直接拦截，避免数据重复录入
            </p>
          </div>
          <div className="p-4 bg-orange-50 rounded-lg border border-orange-200">
            <div className="font-medium text-orange-800 mb-2">⚠️ 线上线下冲突</div>
            <p className="text-sm text-orange-700">
              工单号已存在于线上系统时判定为冲突，拒绝导入
            </p>
          </div>
          <div className="p-4 bg-red-50 rounded-lg border border-red-200">
            <div className="font-medium text-red-800 mb-2">⛔ 覆盖请求拦截</div>
            <p className="text-sm text-red-700">
              所有导入操作不覆盖已有数据，需先处理冲突再重新导入
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

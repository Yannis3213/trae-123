import { useEffect, useState, Fragment } from "react";
import AppLayout from "~/components/AppLayout";
import { apiRequest } from "~/utils/api";
import { STATUS_MAP } from "~/types";
import type {
  BatchDetail,
  BatchException,
  BatchAuditNote,
  LedgerItem,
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
    loadData();
  }, [selectedBatch]);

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
      const exceptions = batchDetail.exceptions || [];
      return (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>异常类型</th>
                <th>错误码</th>
                <th>原因</th>
                <th>模块</th>
                <th>处理人</th>
                <th>状态</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {exceptions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-6 text-gray-500">
                    暂无异常记录
                  </td>
                </tr>
              ) : (
                exceptions.map((ex: BatchException) => {
                  const badge = getErrorCodeBadge(ex.exceptionCode);
                  return (
                    <tr key={ex.id}>
                      <td>{ex.exceptionType || "-"}</td>
                      <td>
                        <span className={`badge ${badge.color}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="max-w-xs">
                        <div className="text-sm truncate" title={ex.reason}>
                          {ex.reason || "-"}
                        </div>
                      </td>
                      <td>{ex.module || "-"}</td>
                      <td>{ex.handlerName || "-"}</td>
                      <td>
                        <span
                          className={`badge ${
                            ex.isResolved === 1
                              ? "bg-green-100 text-green-700"
                              : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {ex.isResolved === 1 ? "已解决" : "未解决"}
                        </span>
                      </td>
                      <td className="text-sm text-gray-500">
                        {ex.createdAt}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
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

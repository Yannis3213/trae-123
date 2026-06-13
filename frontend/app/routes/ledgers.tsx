import { useEffect, useState } from "react";
import AppLayout from "~/components/AppLayout";
import { apiRequest } from "~/utils/api";
import { STATUS_MAP } from "~/types";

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

export default function LedgersPage() {
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ledgers" | "batches">("ledgers");
  const [selectedBatch, setSelectedBatch] = useState("");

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
                        <td colSpan={9} className="text-center py-8 text-gray-500">
                          暂无批次数据
                        </td>
                      </tr>
                    ) : (
                      batches.map((batch) => (
                        <tr key={batch.id}>
                          <td>
                            <button
                              className="font-mono text-water-600 hover:text-water-800"
                              onClick={() => {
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

import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { apiRequest } from "~/utils/api";
import {
  STATUS_MAP,
  MODULE_MAP,
  type WorkOrder,
  type WorkOrderStat,
  type BatchStatusRequest,
  type BatchResult,
} from "~/types";

export default function Index() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [stats, setStats] = useState<WorkOrderStat | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filters, setFilters] = useState({
    status: "",
    isOverdue: "",
    isTimeout: "",
    keyword: "",
  });
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState("");
  const [batchReason, setBatchReason] = useState("");
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [processingBatch, setProcessingBatch] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.status) params.append("status", filters.status);
      if (filters.isOverdue) params.append("isOverdue", filters.isOverdue);
      if (filters.isTimeout) params.append("isTimeout", filters.isTimeout);
      if (filters.keyword) params.append("keyword", filters.keyword);

      const [ordersRes, statsRes] = await Promise.all([
        apiRequest<any>(`/workorders?${params.toString()}`),
        apiRequest<WorkOrderStat>("/workorders/stats"),
      ]);

      setOrders(ordersRes.list || []);
      setStats(statsRes);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(orders.map((o) => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const handleBatchAction = async () => {
    if (!batchAction || !batchReason) return;

    setProcessingBatch(true);
    try {
      const req: BatchStatusRequest = {
        workOrderIds: selectedIds,
        targetStatus: batchAction,
        reason: batchReason,
      };

      const result = await apiRequest<BatchResult>("/workorders/batch-status", {
        method: "POST",
        body: JSON.stringify(req),
      });

      setBatchResult(result);
      loadData();
      setSelectedIds([]);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessingBatch(false);
    }
  };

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
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 mb-8">
          <div className="card p-4">
            <div className="text-3xl font-bold text-gray-900">{stats.total}</div>
            <div className="text-sm text-gray-500 mt-1">全部工单</div>
          </div>
          <div className="card p-4">
            <div className="text-3xl font-bold text-yellow-600">{stats.pendingReview}</div>
            <div className="text-sm text-gray-500 mt-1">待审核</div>
          </div>
          <div className="card p-4">
            <div className="text-3xl font-bold text-blue-600">{stats.reviewPassed}</div>
            <div className="text-sm text-gray-500 mt-1">审核通过</div>
          </div>
          <div className="card p-4">
            <div className="text-3xl font-bold text-green-600">{stats.synced}</div>
            <div className="text-sm text-gray-500 mt-1">已同步</div>
          </div>
          <div className="card p-4">
            <div className="text-3xl font-bold text-red-600">{stats.returned}</div>
            <div className="text-sm text-gray-500 mt-1">退回补正</div>
          </div>
          <div className="card p-4">
            <div className="text-3xl font-bold text-orange-600">{stats.overdue}</div>
            <div className="text-sm text-gray-500 mt-1">已逾期</div>
          </div>
        </div>
      )}

      <div className="card p-6 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-48">
            <label className="label">关键词搜索</label>
            <input
              type="text"
              className="input"
              placeholder="工单号、客户姓名、地址"
              value={filters.keyword}
              onChange={(e) => setFilters({ ...filters, keyword: e.target.value })}
            />
          </div>
          <div className="min-w-40">
            <label className="label">工单状态</label>
            <select
              className="input"
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            >
              <option value="">全部状态</option>
              <option value="pending_review">待审核</option>
              <option value="review_passed">审核通过</option>
              <option value="synced">已同步</option>
              <option value="returned">退回补正</option>
            </select>
          </div>
          <div className="min-w-40">
            <label className="label">是否逾期</label>
            <select
              className="input"
              value={filters.isOverdue}
              onChange={(e) => setFilters({ ...filters, isOverdue: e.target.value })}
            >
              <option value="">全部</option>
              <option value="true">已逾期</option>
              <option value="false">未逾期</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={loadData}>
              🔍 查询
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setFilters({ status: "", isOverdue: "", isTimeout: "", keyword: "" })}
            >
              🔄 重置
            </button>
          </div>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="bg-water-50 border border-water-200 rounded-lg p-4 mb-6 flex items-center justify-between">
          <div className="text-water-900">
            已选择 <span className="font-bold">{selectedIds.length}</span> 张工单
          </div>
          <div className="flex gap-2">
            <button
              className="btn btn-primary"
              onClick={() => {
                setBatchAction("review_passed");
                setShowBatchModal(true);
              }}
            >
              批量审核通过
            </button>
            <button
              className="btn btn-warning"
              onClick={() => {
                setBatchAction("returned");
                setShowBatchModal(true);
              }}
            >
              批量退回补正
            </button>
            <button
              className="btn btn-success"
              onClick={() => {
                setBatchAction("synced");
                setShowBatchModal(true);
              }}
            >
              批量确认同步
            </button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-12">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === orders.length && orders.length > 0}
                    onChange={handleSelectAll}
                    className="w-4 h-4"
                  />
                </th>
                <th>工单号</th>
                <th>客户信息</th>
                <th>漏水信息</th>
                <th>状态</th>
                <th>材料齐全</th>
                <th>当前处理人</th>
                <th>截止日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-gray-500">
                    加载中...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-gray-500">
                    暂无工单数据
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id)}
                        onChange={(e) => handleSelect(order.id, e.target.checked)}
                        className="w-4 h-4"
                      />
                    </td>
                    <td>
                      <div className="font-mono text-sm">{order.orderNo}</div>
                      {order.batchNo && (
                        <div className="text-xs text-gray-400 mt-1">
                          批次: {order.batchNo}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="font-medium">{order.customerName}</div>
                      <div className="text-sm text-gray-500">{order.customerPhone}</div>
                      <div className="text-xs text-gray-400 truncate max-w-48">
                        {order.customerAddress}
                      </div>
                    </td>
                    <td>
                      <div>{order.leakType || "-"}</div>
                      <div className="text-sm text-gray-500">{order.leakLocation || "-"}</div>
                    </td>
                    <td>
                      <span className={`badge ${getStatusBadgeClass(order.status)}`}>
                        {STATUS_MAP[order.status]?.label || order.status}
                      </span>
                      {order.isOverdue === 1 && (
                        <div className="text-xs text-red-500 mt-1">已逾期</div>
                      )}
                    </td>
                    <td>
                      {order.hasAllMaterials ? (
                        <span className="badge bg-green-100 text-green-800">✓ 齐全</span>
                      ) : (
                        <div>
                          <span className="badge bg-red-100 text-red-800">✗ 缺失</span>
                          <div className="text-xs text-red-500 mt-1">
                            缺: {order.missingMaterials?.join("、")}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      <div>{order.currentHandlerName || "-"}</div>
                    </td>
                    <td>
                      <div>{order.dueDate?.split(" ")[0] || "-"}</div>
                      {order.isOverdue === 1 && (
                        <div className="text-xs text-red-500">已逾期</div>
                      )}
                    </td>
                    <td>
                      <Link
                        to={`/workorders/${order.id}`}
                        className="text-water-600 hover:text-water-800 font-medium"
                      >
                        查看详情 →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showBatchModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-bold mb-4">
              批量{batchAction === "review_passed" ? "审核通过" : batchAction === "returned" ? "退回补正" : "确认同步"}
            </h3>

            {batchResult ? (
              <div>
                <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <div className="text-2xl font-bold">{batchResult.total}</div>
                      <div className="text-sm text-gray-500">总计</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-green-600">{batchResult.success}</div>
                      <div className="text-sm text-gray-500">成功</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-red-600">{batchResult.fail}</div>
                      <div className="text-sm text-gray-500">失败</div>
                    </div>
                  </div>
                </div>

                <div className="max-h-64 overflow-auto mb-4 space-y-2">
                  {batchResult.items.map((item, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg ${
                        item.success ? "bg-green-50" : "bg-red-50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm">{item.orderNo}</span>
                        <span className={item.success ? "text-green-600" : "text-red-600"}>
                          {item.success ? "成功" : "失败"}
                        </span>
                      </div>
                      <div className="text-sm mt-1 text-gray-600">{item.message}</div>
                      {item.exceptionCode && (
                        <div className="text-xs text-gray-400 mt-1">
                          错误码: {item.exceptionCode}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setShowBatchModal(false);
                      setBatchResult(null);
                      setBatchReason("");
                    }}
                  >
                    关闭
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-gray-600 mb-4">
                  确定要对选中的 <span className="font-bold">{selectedIds.length}</span> 张工单执行此操作吗？
                </p>
                <div className="mb-4">
                  <label className="label">处理原因</label>
                  <textarea
                    className="input"
                    rows={3}
                    placeholder="请输入处理原因"
                    value={batchReason}
                    onChange={(e) => setBatchReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowBatchModal(false);
                      setBatchReason("");
                    }}
                  >
                    取消
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={handleBatchAction}
                    disabled={!batchReason || processingBatch}
                  >
                    {processingBatch ? "处理中..." : "确认"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}

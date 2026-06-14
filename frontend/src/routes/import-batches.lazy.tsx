import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import apiClient from "../api/client";
import {
  ImportBatch,
  BatchImportRequest,
  BatchImportResponse,
  BatchRetryRequest,
  ROLE_LABELS,
} from "../api/types";
import { useAuthStore } from "../store/authStore";
import dayjs from "dayjs";

export const Route = createLazyFileRoute("/import-batches")({
  component: ImportBatches,
});

function ImportBatches() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const queryClient = useQueryClient();

  const [showImportModal, setShowImportModal] = useState(false);
  const [source, setSource] = useState("");
  const [importText, setImportText] = useState("");
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [showRetryModal, setShowRetryModal] = useState(false);
  const [retryBatchNo, setRetryBatchNo] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: "/login" });
    }
  }, [isAuthenticated, navigate]);

  const { data: batches, isLoading } = useQuery({
    queryKey: ["import-batches"],
    queryFn: async () => {
      const res = await apiClient.get<{ items: ImportBatch[]; total: number }>(
        "/api/seed-records/import-batches"
      );
      return res.data;
    },
    enabled: isAuthenticated,
  });

  const importMutation = useMutation({
    mutationFn: async (req: BatchImportRequest) => {
      const res = await apiClient.post<BatchImportResponse>(
        "/api/seed-records/batch-import",
        req
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["import-batches"] });
      queryClient.invalidateQueries({ queryKey: ["seed-records-list"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      setShowImportModal(false);
      setSource("");
      setImportText("");
    },
  });

  const retryMutation = useMutation({
    mutationFn: async (req: BatchRetryRequest) => {
      const res = await apiClient.post<BatchImportResponse>(
        "/api/seed-records/batch-retry",
        req
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["import-batches"] });
      queryClient.invalidateQueries({ queryKey: ["seed-records-list"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      setShowRetryModal(false);
      setRetryBatchNo("");
    },
  });

  const handleImport = () => {
    if (!source.trim() || !importText.trim()) return;

    try {
      const lines = importText.trim().split("\n").filter((l) => l.trim());
      const records = lines.slice(1).map((line, idx) => {
        const parts = line.split(",").map((p) => p.trim());
        return {
          line_number: idx + 1,
          pond_no: parts[0] || "",
          species: parts[1] || "",
          quantity: parseInt(parts[2]) || 0,
          unit: parts[3] || "尾",
          seed_date: parts[4] || dayjs().format("YYYY-MM-DD"),
        };
      });

      importMutation.mutate({ source, records });
    } catch (e) {
      alert("数据格式错误");
    }
  };

  const handleRetry = () => {
    if (!retryBatchNo) return;
    retryMutation.mutate({ batch_no: retryBatchNo });
  };

  const getSampleData = () => {
    return `塘口编号,品种,数量,单位,放苗日期
A03,草鱼苗,5000,尾,2024-06-15
B03,鲢鱼苗,8000,尾,2024-06-14
C03,鳙鱼苗,6000,尾,2024-06-13`;
  };

  if (!isAuthenticated || !user) return null;

  const canImport = user.role === "REGISTER";

  return (
    <div className="p-6">
      <div className="mb-6 flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">批量导入台账</h1>
          <p className="text-gray-600">
            离线台账管理，共 {batches?.total || 0} 个导入批次
          </p>
        </div>
        {canImport && (
          <button
            onClick={() => setShowImportModal(true)}
            className="btn-primary"
          >
            + 批量导入
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-gray-500">加载中...</div>
      ) : (
        <div className="space-y-4">
          {batches?.items?.map((batch) => (
            <div
              key={batch.id}
              className="bg-white rounded-lg shadow overflow-hidden"
            >
              <div
                className="p-4 flex justify-between items-center cursor-pointer hover:bg-gray-50"
                onClick={() =>
                  setSelectedBatch(selectedBatch === batch.batch_no ? null : batch.batch_no)
                }
              >
                <div className="flex items-center gap-4">
                  <span className="text-xl">📥</span>
                  <div>
                    <p className="font-mono font-medium">{batch.batch_no}</p>
                    <p className="text-sm text-gray-500">
                      来源: {batch.source} · 导入人: {batch.imported_by_name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex gap-4 text-sm">
                    <span className="text-green-600">成功: {batch.success_count}</span>
                    <span className="text-red-600">失败: {batch.failed_count}</span>
                    <span className="text-gray-500">总计: {batch.total_count}</span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {dayjs(batch.created_at).format("YYYY-MM-DD HH:mm")}
                  </span>
                  <span className="text-gray-400">
                    {selectedBatch === batch.batch_no ? "▲" : "▼"}
                  </span>
                </div>
              </div>

              {selectedBatch === batch.batch_no && batch.records && (
                <div className="border-t border-gray-200 bg-gray-50">
                  <div className="p-4">
                    <div className="flex justify-between items-center mb-3">
                      <h3 className="font-medium text-gray-900">导入明细</h3>
                      {batch.failed_count > 0 && canImport && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setRetryBatchNo(batch.batch_no);
                            setShowRetryModal(true);
                          }}
                          className="text-primary-600 hover:text-primary-700 text-sm"
                        >
                          重试失败项
                        </button>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="px-3 py-2 text-left">行号</th>
                            <th className="px-3 py-2 text-left">记录编号</th>
                            <th className="px-3 py-2 text-left">状态</th>
                            <th className="px-3 py-2 text-left">详情</th>
                            <th className="px-3 py-2 text-left">错误信息</th>
                            <th className="px-3 py-2 text-left">冲突类型</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {batch.records.map((rec) => (
                            <tr key={rec.id}>
                              <td className="px-3 py-2">{rec.line_number}</td>
                              <td className="px-3 py-2 font-mono">{rec.record_no}</td>
                              <td className="px-3 py-2">
                                <span
                                  className={`px-2 py-0.5 rounded text-xs ${
                                    rec.status === "SUCCESS"
                                      ? "bg-green-100 text-green-700"
                                      : rec.status === "FAILED"
                                      ? "bg-red-100 text-red-700"
                                      : rec.status === "RETRIED"
                                      ? "bg-blue-100 text-blue-700"
                                      : "bg-gray-100 text-gray-700"
                                  }`}
                                >
                                  {rec.status === "SUCCESS"
                                    ? "成功"
                                    : rec.status === "FAILED"
                                    ? "失败"
                                    : rec.status === "RETRIED"
                                    ? "已重试"
                                    : "待处理"}
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                {(() => {
                                  try {
                                    const data = JSON.parse(rec.data);
                                    return `${data.pond_no} ${data.species} ${data.quantity}${data.unit}`;
                                  } catch {
                                    return rec.data;
                                  }
                                })()}
                              </td>
                              <td className="px-3 py-2 text-red-600 max-w-xs truncate">
                                {rec.error_message || "-"}
                              </td>
                              <td className="px-3 py-2 text-gray-500">
                                {rec.conflict_type || "-"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showImportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">批量导入苗种记录</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  数据来源
                </label>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="例如：Excel离线台账-2024年6月第二批"
                  className="input-field"
                />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-medium text-gray-700">
                    导入数据（CSV格式）
                  </label>
                  <button
                    type="button"
                    onClick={() => setImportText(getSampleData())}
                    className="text-xs text-primary-600 hover:text-primary-700"
                  >
                    加载示例
                  </button>
                </div>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={`塘口编号,品种,数量,单位,放苗日期
A03,草鱼苗,5000,尾,2024-06-15
B03,鲢鱼苗,8000,尾,2024-06-14`}
                  className="input-field font-mono text-sm"
                  rows={10}
                />
                <p className="text-xs text-gray-500 mt-1">
                  第一行为表头，从第二行开始为数据。列顺序：塘口编号,品种,数量,单位,放苗日期
                </p>
              </div>
              {importMutation.error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {(importMutation.error as any)?.response?.data?.message || "导入失败"}
                </div>
              )}
              {importMutation.data && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm font-medium">
                    <span className="text-green-600">成功: {importMutation.data.success_count}</span>
                    <span className="text-red-600">失败: {importMutation.data.failed_count}</span>
                    <span className="text-gray-600">批次号: {importMutation.data.batch_no}</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {importMutation.data.results.map((result) => (
                      <div
                        key={result.record_no}
                        className={`text-xs p-2 rounded ${
                          result.success ? "bg-green-50" : "bg-red-50"
                        }`}
                      >
                        <span className="font-mono">
                          行{result.line_number}: {result.record_no}
                        </span>
                        {!result.success && (
                          <span className="text-red-600 ml-2">
                            - {result.error_message}
                            {result.conflict_type && ` (${result.conflict_type})`}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 mt-4">
                <button
                  onClick={() => {
                    setShowImportModal(false);
                    setSource("");
                    setImportText("");
                    importMutation.reset();
                  }}
                  className="btn-secondary text-sm"
                >
                  {importMutation.data ? "关闭" : "取消"}
                </button>
                {!importMutation.data && (
                  <button
                    onClick={handleImport}
                    disabled={!source.trim() || !importText.trim() || importMutation.isPending}
                    className="btn-primary text-sm"
                  >
                    {importMutation.isPending ? "导入中..." : "确认导入"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showRetryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">重试导入</h3>
            <p className="text-sm text-gray-600 mb-4">
              批次号: {retryBatchNo}
              <br />
              将重试该批次中所有失败的记录
            </p>
            {retryMutation.error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {(retryMutation.error as any)?.response?.data?.message || "重试失败"}
              </div>
            )}
            {retryMutation.data && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-green-600">成功: {retryMutation.data.success_count}</span>
                  <span className="text-red-600">失败: {retryMutation.data.failed_count}</span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {retryMutation.data.results.map((result) => (
                    <div
                      key={result.record_no}
                      className={`text-xs p-2 rounded ${
                        result.success ? "bg-green-50" : "bg-red-50"
                      }`}
                    >
                      <span className="font-mono">{result.record_no}</span>
                      {!result.success && (
                        <span className="text-red-600 ml-2">- {result.error_message}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => {
                  setShowRetryModal(false);
                  setRetryBatchNo("");
                  retryMutation.reset();
                }}
                className="btn-secondary text-sm"
              >
                {retryMutation.data ? "关闭" : "取消"}
              </button>
              {!retryMutation.data && (
                <button
                  onClick={handleRetry}
                  disabled={retryMutation.isPending}
                  className="btn-primary text-sm"
                >
                  {retryMutation.isPending ? "重试中..." : "确认重试"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

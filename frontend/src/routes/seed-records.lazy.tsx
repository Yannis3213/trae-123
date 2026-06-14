import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import apiClient from "../api/client";
import {
  SeedRecord,
  STATUS_LABELS,
  STATUS_COLORS,
  ROLE_LABELS,
  EVIDENCE_LABELS,
  BatchProcessResponse,
  BatchProcessRequest,
  BatchProcessItem,
} from "../api/types";
import { useAuthStore } from "../store/authStore";
import dayjs from "dayjs";

export const Route = createLazyFileRoute("/seed-records")({
  component: SeedRecordsList,
});

function SeedRecordsList() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [pondFilter, setPondFilter] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("");
  const [selectedRecords, setSelectedRecords] = useState<number[]>([]);
  const [batchAction, setBatchAction] = useState("");
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchComment, setBatchComment] = useState("");
  const [groupByStatus, setGroupByStatus] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: "/login" });
    }
  }, [isAuthenticated, navigate]);

  const { data: records, isLoading } = useQuery({
    queryKey: ["seed-records-list", statusFilter, pondFilter, speciesFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.append("status", statusFilter);
      if (pondFilter) params.append("pond_no", `%${pondFilter}%`);
      if (speciesFilter) params.append("species", `%${speciesFilter}%`);
      params.append("page_size", "50");

      const res = await apiClient.get<{ items: SeedRecord[]; total: number }>(
        `/seed-records?${params.toString()}`
      );
      return res.data;
    },
    enabled: isAuthenticated,
  });

  const batchProcessMutation = useMutation({
    mutationFn: async (req: BatchProcessRequest) => {
      const res = await apiClient.post<BatchProcessResponse>(
        "/seed-records/batch-process",
        req
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seed-records-list"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      setShowBatchModal(false);
      setSelectedRecords([]);
      setSelectedRecords([]);
    },
  });

  const groupedRecords = useMemo(() => {
    if (!groupByStatus || !records?.items) {
      return [{ status: "all", items: records?.items || [] }];
    }

    const groups: Record<string, SeedRecord[]> = {};
    records.items.forEach((r) => {
      if (!groups[r.status]) groups[r.status] = [];
      groups[r.status].push(r);
    });

    return [
      { status: "DRAFT", items: groups["DRAFT"] || [] },
      { status: "PENDING_AUDIT", items: groups["PENDING_AUDIT"] || [] },
      { status: "PENDING_REVIEW", items: groups["PENDING_REVIEW"] || [] },
      { status: "ARCHIVED", items: groups["ARCHIVED"] || [] },
      { status: "EXCEPTION", items: groups["EXCEPTION"] || [] },
      { status: "REJECTED_AUDIT", items: groups["REJECTED_AUDIT"] || [] },
      { status: "REJECTED_REVIEW", items: groups["REJECTED_REVIEW"] || [] },
    ].filter((g) => g.items.length > 0);
  }, [records?.items, groupByStatus]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedRecords(records?.items?.map((r) => r.id) || []);
    } else {
      setSelectedRecords([]);
    }
  };

  const handleSelectRecord = (id: number) => {
    setSelectedRecords((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  const handleBatchProcess = () => {
    if (!batchAction || selectedRecords.length === 0 || !records?.items) return;

    const items = selectedRecords
      .map((id) => {
        const record = records.items.find((r) => r.id === id);
        if (!record) return null;
        return { id: record.id, version: record.version };
      })
      .filter(Boolean) as BatchProcessItem[];

    batchProcessMutation.mutate({
      items,
      action: batchAction,
      comment: batchComment || undefined,
    });
  };

  const hasEvidence = (record: SeedRecord, type: string) => {
    return record.evidence_summary?.[type] ?? false;
  };

  const getMissingReasons = (record: SeedRecord) => {
    const reasons: string[] = [];
    if (!hasEvidence(record, "SEED_INPUT")) {
      reasons.push("缺少苗种入塘证据");
    }
    if (!hasEvidence(record, "SURVIVAL_OBSERVATION")) {
      reasons.push("缺少成活观察证据");
    }
    if (record.status === "PENDING_REVIEW" || record.status === "ARCHIVED") {
      if (!hasEvidence(record, "BATCH_ARCHIVE")) {
        reasons.push("缺少批次归档证据");
      }
    }
    return reasons;
  };

  const getAvailableBatchActions = () => {
    const actions = [];
    if (!user) return actions;

    if (user.role === "REGISTER") {
      actions.push({ value: "SUBMIT", label: "批量提交审核" });
    }
    if (user.role === "AUDIT") {
      actions.push({ value: "APPROVE", label: "批量审核通过" });
    }
    if (user.role === "REVIEW") {
      actions.push({ value: "ARCHIVE", label: "批量归档" });
    }
    return actions;
  };

  if (!isAuthenticated || !user) return null;

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap justify-between items-start gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">苗种记录列表</h1>
          <p className="text-gray-600">
            共 {records?.total || 0} 条记录
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setGroupByStatus(!groupByStatus)}
            className="btn-secondary text-sm"
          >
            {groupByStatus ? "取消分组" : "按状态分组"}
          </button>
          {user.role === "REGISTER" && (
            <button
              onClick={() => navigate({ to: "/seed-records/create" })}
              className="btn-primary text-sm"
            >
              + 新增记录
            </button>
          )}
          {selectedRecords.length > 0 && (
            <button
              onClick={() => setShowBatchModal(true)}
              className="btn-primary text-sm"
            >
              批量处理 ({selectedRecords.length})
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              状态
            </label>
            <select
              value={statusFilter || ""}
              onChange={(e) => setStatusFilter(e.target.value || undefined)}
              className="input-field text-sm"
            >
              <option value="">全部状态</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              塘口编号
            </label>
            <input
              type="text"
              value={pondFilter}
              onChange={(e) => setPondFilter(e.target.value)}
              placeholder="搜索塘口"
              className="input-field text-sm"
            />
          </div>
          <div className="flex-1 min-w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              品种
            </label>
            <input
              type="text"
              value={speciesFilter}
              onChange={(e) => setSpeciesFilter(e.target.value)}
              placeholder="搜索品种"
              className="input-field text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => {
                setStatusFilter(undefined);
                setPondFilter("");
                setSpeciesFilter("");
              }}
              className="btn-secondary text-sm"
            >
              重置筛选
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-gray-500">加载中...</div>
      ) : (
        <div className="space-y-6">
          {groupedRecords.map((group) => (
            <div key={group.status} className="bg-white rounded-lg shadow">
              {groupByStatus && (
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      group.status !== "all" ? STATUS_COLORS[group.status as keyof typeof STATUS_COLORS] : "bg-gray-100 text-gray-800"
                    }`}>
                      {group.status !== "all" ? STATUS_LABELS[group.status as keyof typeof STATUS_LABELS] : "全部"}
                    </span>
                    <span className="text-sm text-gray-500">
                      {group.items.length} 条
                    </span>
                  </div>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left">
                        <input
                          type="checkbox"
                          checked={group.items.every((r) => selectedRecords.includes(r.id))}
                          onChange={handleSelectAll}
                          className="rounded"
                        />
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">记录编号</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">塘口</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">品种</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">数量</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">放苗日期</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建人</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">证据</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {group.items.map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedRecords.includes(record.id)}
                            onChange={() => handleSelectRecord(record.id)}
                            className="rounded"
                          />
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900 font-mono">{record.record_no}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{record.pond_no}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{record.species}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{record.quantity}{record.unit}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{dayjs(record.seed_date).format("YYYY-MM-DD")}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{record.created_by_name}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[record.status]}`}>
                            {STATUS_LABELS[record.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <div className="flex gap-1">
                              {["SEED_INPUT", "SURVIVAL_OBSERVATION", "BATCH_ARCHIVE"].map((type) => (
                                <span
                                  key={type}
                                  className={`text-xs px-1.5 py-0.5 rounded ${
                                    hasEvidence(record, type)
                                      ? "bg-green-100 text-green-700"
                                      : "bg-gray-100 text-gray-400"
                                  }`}
                                  title={EVIDENCE_LABELS[type as keyof typeof EVIDENCE_LABELS]}
                                >
                                  {type === "SEED_INPUT" ? "入" : type === "SURVIVAL_OBSERVATION" ? "活" : "档"}
                                </span>
                              ))}
                            </div>
                            {getMissingReasons(record).length > 0 && (
                              <div className="text-xs text-red-500" title={getMissingReasons(record).join("\n")}>
                                ⚠️ 缺{getMissingReasons(record).length}项
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => navigate({ to: "/seed-records/$id", params: { id: String(record.id) })}
                            className="text-primary-600 hover:text-primary-700 text-sm font-medium"
                          >
                            详情
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {showBatchModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              批量处理
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              已选择 {selectedRecords.length} 条记录
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  操作类型
                </label>
                <select
                  value={batchAction}
                  onChange={(e) => setBatchAction(e.target.value)}
                  className="input-field"
                >
                  <option value="">请选择操作</option>
                  {getAvailableBatchActions().map((action) => (
                    <option key={action.value} value={action.value}>
                      {action.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  备注（可选）
                </label>
                <textarea
                  value={batchComment}
                  onChange={(e) => setBatchComment(e.target.value)}
                  className="input-field"
                  rows={3}
                />
              </div>
              {batchProcessMutation.error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {(batchProcessMutation.error as any)?.response?.data?.message || "批量处理失败"}
                </div>
              )}
              {batchProcessMutation.data && (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  <div className="flex justify-between text-sm">
                    <span className="text-green-600">成功: {batchProcessMutation.data.success_count}</span>
                    <span className="text-red-600">失败: {batchProcessMutation.data.failed_count}</span>
                  </div>
                  {batchProcessMutation.data.results.map((result) => (
                    <div
                      key={result.record_id}
                      className={`text-xs p-2 rounded ${
                        result.success ? "bg-green-50" : "bg-red-50"
                      }`}
                    >
                      <span className="font-mono">{result.record_no}</span>
                      {!result.success && (
                        <span className="text-red-600">: {result.error_message}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2 mt-4">
                <button
                  onClick={() => setShowBatchModal(false)}
                  className="btn-secondary text-sm"
                >
                  取消
                </button>
                <button
                  onClick={handleBatchProcess}
                  disabled={!batchAction || batchProcessMutation.isPending}
                  className="btn-primary text-sm"
                >
                  {batchProcessMutation.isPending ? "处理中..." : "确认处理"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

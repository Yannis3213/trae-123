import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import {
  api,
  Manuscript,
  getUser,
  STATUS_COLORS,
  ROLE_LABELS,
} from "../lib/api";

export const Route = createFileRoute("/manuscripts")({
  component: ManuscriptsPage,
  validateSearch: (s) => ({
    status: (s.status as string) || "",
    only_my: (s.only_my as string) || "",
    only_overdue: (s.only_overdue as string) || "",
  }),
});

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "pending_review", label: "待审核" },
  { value: "review_passed", label: "审核通过" },
  { value: "synced", label: "已同步" },
  { value: "returned_for_correction", label: "补正中" },
];

function ManuscriptsPage() {
  const navigate = useNavigate();
  const user = getUser();
  const search = Route.useSearch();
  const [list, setList] = useState<Manuscript[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState(search.status || "");
  const [onlyMy, setOnlyMy] = useState(search.only_my === "true");
  const [onlyOverdue, setOnlyOverdue] = useState(search.only_overdue === "true");
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const [showBatch, setShowBatch] = useState(false);
  const [batchResult, setBatchResult] = useState<any>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState("");

  const loadList = async () => {
    setLoading(true);
    const res = await api.listManuscripts({
      status: status || undefined,
      keyword: keyword || undefined,
      only_my: onlyMy,
      page,
      page_size: 10,
    });
    if (res.code === 0) {
      setList(res.data?.items || []);
      setTotal(res.data?.total || 0);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadList();
  }, [page]);

  useEffect(() => {
    setPage(1);
    loadList();
  }, [status, keyword, onlyMy, onlyOverdue]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [list]);

  const canBatch = useMemo(() => {
    if (selectedIds.size === 0) return false;
    const items = list.filter((m) => selectedIds.has(m.id));
    return items.every(
      (m) => m.current_handler_role === user?.role && m.status !== "synced"
    );
  }, [selectedIds, list, user]);

  const displayList = useMemo(() => {
    if (!onlyOverdue) return list;
    return list.filter((m) => m.is_overdue === 1 || m.is_overdue_flag);
  }, [list, onlyOverdue]);

  const allOverdue = useMemo(() => {
    return list
      .filter((m) => selectedIds.has(m.id))
      .some((m) => m.is_overdue === 1);
  }, [selectedIds, list]);

  const toggleSelect = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === displayList.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(displayList.map((m) => m.id)));
  };

  const handleBatch = async () => {
    setBatchLoading(true);
    setBatchError("");
    setBatchResult(null);
    const actionMap: Record<string, any> = {
      registrar: "correct",
      supervisor: "process",
      reviewer: "review",
    };
    const action = actionMap[user?.role || ""];
    const items = list
      .filter((m) => selectedIds.has(m.id))
      .map((m) => ({
        id: m.id,
        expected_version: m.version,
        evidence: `月底批量${
          action === "correct" ? "补正" : action === "process" ? "审核" : "复核"
        }处理`,
        remark: "集中处理",
      }));
    const res = await api.batchOperation({ action, items });
    setBatchLoading(false);
    if (res.code === 0) {
      setBatchResult(res.data);
      await loadList();
    } else {
      setBatchError(res.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[240px] relative">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="🔍 搜索标题 / 作者 / 稿件编号"
              className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-4 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50 cursor-pointer hover:bg-gray-100">
            <input
              type="checkbox"
              checked={onlyMy}
              onChange={(e) => setOnlyMy(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            <span className="text-sm text-gray-700">只看待我处理</span>
          </label>
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 cursor-pointer hover:bg-rose-100">
            <input
              type="checkbox"
              checked={onlyOverdue}
              onChange={(e) => setOnlyOverdue(e.target.checked)}
              className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
            />
            <span className="text-sm text-rose-700">只看逾期</span>
          </label>
          {user?.role === "registrar" && (
            <button
              onClick={() => navigate({ to: "/manuscripts/new" })}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-lg shadow-sm"
            >
              ➕ 登记新稿件
            </button>
          )}
          {selectedIds.size > 0 && (
            <button
              onClick={() => setShowBatch(true)}
              disabled={!canBatch}
              className={`px-4 py-2 text-sm font-medium rounded-lg shadow-sm ${
                canBatch
                  ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                  : "bg-gray-100 text-gray-400 cursor-not-allowed"
              }`}
            >
              📦 批量处理 ({selectedIds.size})
            </button>
          )}
        </div>
        {!canBatch && selectedIds.size > 0 && (
          <div className="mt-2 text-xs text-rose-600">
            ⚠️ 已选稿件中存在非当前环节或已归档的，无法批量处理
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-gray-600">
                <th className="px-4 py-3 w-12">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === displayList.length && displayList.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-gray-300 text-primary-600"
                  />
                </th>
                <th className="px-4 py-3 font-medium">稿件编号</th>
                <th className="px-4 py-3 font-medium">标题</th>
                <th className="px-4 py-3 font-medium">作者</th>
                <th className="px-4 py-3 font-medium">分类</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">当前环节</th>
                <th className="px-4 py-3 font-medium">版本</th>
                <th className="px-4 py-3 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    加载中...
                  </td>
                </tr>
              ) : displayList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center">
                    <div className="text-4xl mb-3">📭</div>
                    <div className="text-gray-500">
                      {onlyOverdue ? "暂无逾期稿件审核单" : "暂无稿件审核单"}
                    </div>
                  </td>
                </tr>
              ) : (
                displayList.map((m) => {
                  const isOverdue = m.is_overdue === 1 || m.is_overdue_flag;
                  return (
                    <tr
                      key={m.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        isOverdue ? "bg-rose-50/40" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(m.id)}
                          onChange={() => toggleSelect(m.id)}
                          disabled={m.status === "synced"}
                          className="rounded border-gray-300 text-primary-600"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">
                        {m.manuscript_no}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900 max-w-xs truncate">
                        <div className="flex items-center gap-2">
                          <span className="truncate">{m.title}</span>
                          {isOverdue && (
                            <span className="shrink-0 inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 font-medium">
                              ⚠️ 已逾期
                            </span>
                          )}
                        </div>
                      </td>
                    <td className="px-4 py-3 text-gray-600">{m.author}</td>
                    <td className="px-4 py-3 text-gray-600">{m.category}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2.5 py-0.5 text-xs font-medium rounded-md border ${STATUS_COLORS[m.status]}`}
                      >
                        {m.status_name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs ${
                          m.current_handler_role === user?.role
                            ? "text-primary-600 font-semibold"
                            : "text-gray-500"
                        }`}
                      >
                        {m.handler_role_name || "-"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">v{m.version}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() =>
                          navigate({
                            to: "/manuscripts/$id",
                            params: { id: String(m.id) },
                          })
                        }
                        className="text-primary-600 hover:text-primary-700 font-medium"
                      >
                        查看详情 →
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
          <span>
            共 <strong className="text-gray-800">{total}</strong> 条
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1 rounded border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
            >
              上一页
            </button>
            <span>
              第 <strong>{page}</strong> 页
            </span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={list.length < 10}
              className="px-3 py-1 rounded border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      {showBatch && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-bold text-gray-900">
                📦 批量{" "}
                {user?.role === "registrar"
                  ? "补正"
                  : user?.role === "supervisor"
                  ? "审核办理"
                  : "复核归档"}
              </h3>
              <button
                onClick={() => {
                  setShowBatch(false);
                  setBatchResult(null);
                }}
                className="text-gray-400 hover:text-gray-600 text-xl"
              >
                ×
              </button>
            </div>
            <div className="p-6">
              {allOverdue && user?.role === "reviewer" && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">
                  ⚠️ 已选中包含逾期单，月底推进复核时逾期单据不可整批放行，请单独处理逾期单据。
                </div>
              )}
              {!batchResult ? (
                <>
                  <div className="text-sm text-gray-600 mb-4">
                    本次将处理 <strong>{selectedIds.size}</strong> 条稿件审核单，
                    当前角色为 <strong>{ROLE_LABELS[user?.role || ""]}</strong>。
                  </div>
                  {batchError && (
                    <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">
                      {batchError}
                    </div>
                  )}
                  <div className="flex gap-3 justify-end">
                    <button
                      onClick={() => setShowBatch(false)}
                      className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleBatch}
                      disabled={batchLoading || (allOverdue && user?.role === "reviewer")}
                      className="px-4 py-2 rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50"
                    >
                      {batchLoading ? "处理中..." : "确认批量处理"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-4 bg-slate-50 rounded-lg space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">总数：</span>
                      <span className="font-medium">{batchResult.total}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>✅ 成功：</span>
                      <span className="font-bold">{batchResult.success_count}</span>
                    </div>
                    <div className="flex justify-between text-rose-700">
                      <span>❌ 失败：</span>
                      <span className="font-bold">{batchResult.failed_count}</span>
                    </div>
                  </div>
                  {batchResult.failed_items?.length > 0 && (
                    <div className="mt-4 space-y-3">
                      <div className="text-xs font-medium text-gray-700">
                        失败详情（共 {batchResult.failed_items.length} 条）：
                      </div>
                      {["OVERDUE_BLOCKED", "MISSING_EVIDENCE", "PERMISSION_DENIED", "VERSION_CONFLICT", "STATUS_CONFLICT"].map((code) => {
                        const items = batchResult.failed_items.filter(
                          (f: any) => f.error_code === code
                        );
                        if (items.length === 0) return null;
                        const codeLabels: Record<string, string> = {
                          OVERDUE_BLOCKED: "⏰ 逾期拦截（不可批量放行）",
                          MISSING_EVIDENCE: "📎 缺证据材料",
                          PERMISSION_DENIED: "🚫 越权操作",
                          VERSION_CONFLICT: "🔄 版本冲突",
                          STATUS_CONFLICT: "⚠️ 状态冲突",
                        };
                        const isOverdue = code === "OVERDUE_BLOCKED";
                        return (
                          <div
                            key={code}
                            className={`rounded-lg border ${
                              isOverdue
                                ? "bg-orange-50 border-orange-300"
                                : "bg-rose-50 border-rose-200"
                            }`}
                          >
                            <div
                              className={`px-3 py-2 text-xs font-bold border-b ${
                                isOverdue
                                  ? "text-orange-800 border-orange-200"
                                  : "text-rose-800 border-rose-200"
                              }`}
                            >
                              {codeLabels[code] || code}（{items.length} 条）
                            </div>
                            <div className="p-2 space-y-1 max-h-40 overflow-y-auto">
                              {items.map((f: any) => (
                                <div
                                  key={f.id}
                                  className={`text-xs px-2 py-1.5 rounded ${
                                    isOverdue
                                      ? "bg-white/60 text-orange-700"
                                      : "bg-white/60 text-rose-700"
                                  }`}
                                >
                                  <span className="font-medium">稿件ID #{f.id}</span>
                                  <span className="mx-1.5 text-gray-400">·</span>
                                  <span>{f.error_message}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      {batchResult.failed_items.filter((f: any) =>
                        !["OVERDUE_BLOCKED", "MISSING_EVIDENCE", "PERMISSION_DENIED", "VERSION_CONFLICT", "STATUS_CONFLICT"].includes(f.error_code)
                      ).length > 0 && (
                        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs">
                          其他错误：
                          {batchResult.failed_items
                            .filter((f: any) =>
                              !["OVERDUE_BLOCKED", "MISSING_EVIDENCE", "PERMISSION_DENIED", "VERSION_CONFLICT", "STATUS_CONFLICT"].includes(f.error_code)
                            )
                            .map((f: any) => (
                              <div key={f.id} className="mt-1 text-gray-600">
                                #{f.id} [{f.error_code}] {f.error_message}
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mt-6 flex justify-end">
                    <button
                      onClick={() => {
                        setShowBatch(false);
                        setBatchResult(null);
                      }}
                      className="px-4 py-2 rounded-lg bg-primary-600 text-white hover:bg-primary-700"
                    >
                      完成
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

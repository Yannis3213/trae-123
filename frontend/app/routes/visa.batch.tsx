import { json } from "@remix-run/node";
import { useLoaderData, useOutletContext, useRevalidator } from "@remix-run/react";
import { useState } from "react";
import type { VisaApplication, User, BatchResultItem } from "~/lib/types";
import { STATUS_LABELS, PRIORITY_LABELS, ROLE_LABELS } from "~/lib/types";

const BACKEND_URL = "http://localhost:81010";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("user_id") || "1";
  try {
    const res = await fetch(`${BACKEND_URL}/api/applications?user_id=${userId}`);
    const applications: VisaApplication[] = await res.json();
    return json({ applications });
  } catch {
    return json({ applications: [] });
  }
}

export default function BatchProcess() {
  const { applications } = useLoaderData<typeof loader>();
  const { currentUser } = useOutletContext<{ currentUser: User | null }>();
  const revalidator = useRevalidator();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchAction, setBatchAction] = useState("");
  const [batchComment, setBatchComment] = useState("");
  const [batchResults, setBatchResults] = useState<BatchResultItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === applications.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(applications.map((a) => a.id));
    }
  };

  const getAvailableActions = () => {
    if (!currentUser) return [];
    const role = currentUser.role;
    const actions = new Set<string>();
    selectedIds.forEach((id) => {
      const app = applications.find((a) => a.id === id);
      if (app) {
        const statusFlow: Record<string, Record<string, string[]>> = {
          draft: { scheduler: ["submitted"] },
          submitted: { scheduler: ["pending_verification"] },
          pending_verification: { guide_supervisor: ["verification_passed", "verification_failed"] },
          verification_failed: { guide_supervisor: ["pending_verification", "returned_for_correction"], scheduler: ["returned_for_correction"] },
          verification_passed: { guide_supervisor: ["pending_review"] },
          pending_review: { ops_manager: ["review_passed", "review_rejected", "returned_for_correction"] },
          review_rejected: { ops_manager: ["pending_review", "returned_for_correction"] },
          returned_for_correction: { scheduler: ["pending_verification"] },
          review_passed: { ops_manager: ["archived"] },
        };
        const allowed = statusFlow[app.status]?.[role] || [];
        allowed.forEach((a) => actions.add(a));
      }
    });
    return Array.from(actions);
  };

  const buildVersions = () => {
    const versions: Record<string, number> = {};
    selectedIds.forEach((id) => {
      const app = applications.find((a) => a.id === id);
      if (app) versions[String(id)] = app.version;
    });
    return versions;
  };

  const handleBatchAction = async () => {
    if (!currentUser || selectedIds.length === 0 || !batchAction) return;
    setLoading(true);
    setError("");
    setBatchResults(null);
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/batch/transition?user_id=${currentUser.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            application_ids: selectedIds,
            action: batchAction,
            comment: batchComment,
            versions: buildVersions(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "批量操作失败");
      } else {
        setBatchResults(data.results);
        const hasSuccess = data.results.some((r: BatchResultItem) => r.success);
        if (hasSuccess) {
          revalidator.revalidate();
        }
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    } finally {
      setLoading(false);
    }
  };

  const handleAdvanceOverdue = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError("");
    setBatchResults(null);
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/batch/advance-overdue?user_id=${currentUser.id}`,
        { method: "POST", headers: { "Content-Type": "application/json" } }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "操作失败");
      } else {
        setBatchResults(data.results);
        const hasSuccess = data.results.some((r: BatchResultItem) => r.success);
        if (hasSuccess) {
          revalidator.revalidate();
        }
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    } finally {
      setLoading(false);
    }
  };

  const getStatusClass = (status: string) => {
    const map: Record<string, string> = {
      draft: "bg-gray-100 text-gray-800",
      submitted: "bg-blue-100 text-blue-800",
      pending_verification: "bg-yellow-100 text-yellow-800",
      verification_failed: "bg-red-100 text-red-800",
      verification_passed: "bg-green-100 text-green-800",
      pending_review: "bg-orange-100 text-orange-800",
      review_rejected: "bg-red-100 text-red-800",
      review_passed: "bg-emerald-100 text-emerald-800",
      archived: "bg-gray-200 text-gray-600",
      returned_for_correction: "bg-purple-100 text-purple-800",
    };
    return map[status] || "bg-gray-100 text-gray-800";
  };

  const isResultSuccessful = (id: number) =>
    batchResults?.find((r) => r.application_id === id)?.success;
  const getResultReason = (id: number) =>
    batchResults?.find((r) => r.application_id === id)?.reason;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">批量处理</h2>
        <button onClick={handleAdvanceOverdue} disabled={loading} className="btn-danger">
          推进逾期申请
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">批量操作</label>
            <select
              value={batchAction}
              onChange={(e) => setBatchAction(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">选择操作</option>
              {getAvailableActions().map((action) => (
                <option key={action} value={action}>
                  {STATUS_LABELS[action] || action}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
            <input
              type="text"
              value={batchComment}
              onChange={(e) => setBatchComment(e.target.value)}
              placeholder="批量处理备注"
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            onClick={handleBatchAction}
            disabled={loading || selectedIds.length === 0 || !batchAction}
            className="btn-primary"
          >
            {loading ? "处理中..." : `批量处理 (${selectedIds.length})`}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      {batchResults && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-gray-700">批量处理结果</h3>
            <span className="text-xs text-gray-500">
              成功 {batchResults.filter(r => r.success).length} / 共 {batchResults.length} 条
            </span>
          </div>
          <div className="space-y-2">
            {batchResults.map((r) => (
              <div
                key={r.application_id}
                className={`flex items-center justify-between p-3 rounded-md text-sm ${
                  r.success ? "bg-green-50 border border-green-200" : "bg-red-50 border border-red-200"
                }`}
              >
                <span>申请 #{r.application_id}</span>
                <span className={r.success ? "text-green-700" : "text-red-700"}>
                  {r.success ? "成功" : `失败: ${r.reason || "未知原因"}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === applications.length && applications.length > 0}
                    onChange={toggleAll}
                    className="rounded border-gray-300"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">版本</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">申请人</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">目的地</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">当前处理</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">优先级</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">截止时间</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {applications.map((app) => (
                <tr key={app.id} className={`hover:bg-gray-50 ${selectedIds.includes(app.id) ? "bg-blue-50" : ""}`}>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(app.id)}
                      onChange={() => toggleSelect(app.id)}
                      className="rounded border-gray-300"
                    />
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">#{app.id}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs inline-flex items-center px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-mono">
                      v{app.version}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{app.applicant_name}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{app.destination_country || "-"}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {app.current_handler_role ? ROLE_LABELS[app.current_handler_role] || app.current_handler_role : "-"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      app.priority === "urgent" ? "bg-red-500 text-white" :
                      app.priority === "high" ? "bg-orange-500 text-white" :
                      app.priority === "normal" ? "bg-blue-500 text-white" :
                      "bg-gray-400 text-white"
                    }`}>
                      {PRIORITY_LABELS[app.priority] || app.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusClass(app.status)}`}>
                      {STATUS_LABELS[app.status] || app.status}
                      {batchResults && isResultSuccessful(app.id) && (
                        <span className="ml-1 text-green-600">✓</span>
                      )}
                    </span>
                    {batchResults && !isResultSuccessful(app.id) && getResultReason(app.id) && selectedIds.includes(app.id) && (
                      <div className="mt-1 text-xs text-red-600">{getResultReason(app.id)}</div>
                    )}
                  </td>
                  <td className={`px-4 py-3 text-sm ${new Date(app.deadline) < new Date() ? "text-red-600 font-bold" : "text-gray-900"}`}>
                    {app.deadline}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

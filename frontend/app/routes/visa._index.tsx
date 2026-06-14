import { json } from "@remix-run/node";
import { useLoaderData, useOutletContext, useSearchParams, Link, Form } from "@remix-run/react";
import { useState, useEffect } from "react";
import type { VisaApplication, User } from "~/lib/types";
import { STATUS_LABELS, PRIORITY_LABELS, ROLE_LABELS } from "~/lib/types";

const BACKEND_URL = "http://localhost:81010";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const params = new URLSearchParams();
  const userId = url.searchParams.get("user_id") || "1";
  params.set("user_id", userId);
  const status = url.searchParams.get("status");
  if (status) params.set("status", status);
  const priority = url.searchParams.get("priority");
  if (priority) params.set("priority", priority);
  const handlerId = url.searchParams.get("handler_id");
  if (handlerId) params.set("handler_id", handlerId);

  try {
    const res = await fetch(`${BACKEND_URL}/api/applications?${params.toString()}`);
    const data = await res.json();
    const applications: VisaApplication[] = Array.isArray(data) ? data : [];

    const statsRes = await fetch(`${BACKEND_URL}/api/stats/dashboard?user_id=${userId}`);
    const stats = await statsRes.json();

    return json({ applications, stats });
  } catch {
    return json({
      applications: [],
      stats: { total: 0, by_status: {}, by_priority: {}, expiry: { normal: 0, approaching: 0, overdue: 0 } },
    });
  }
}

export default function VisaList() {
  const { applications, stats } = useLoaderData<typeof loader>();
  const { currentUser } = useOutletContext<{ currentUser: User | null }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filterStatus, setFilterStatus] = useState(searchParams.get("status") || "");
  const [filterPriority, setFilterPriority] = useState(searchParams.get("priority") || "");

  useEffect(() => {
    const params = new URLSearchParams();
    if (currentUser) params.set("user_id", String(currentUser.id));
    if (filterStatus) params.set("status", filterStatus);
    if (filterPriority) params.set("priority", filterPriority);
    setSearchParams(params, { replace: true });
  }, [filterStatus, filterPriority, currentUser, setSearchParams]);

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

  const getPriorityClass = (priority: string) => {
    const map: Record<string, string> = {
      urgent: "bg-red-500 text-white",
      high: "bg-orange-500 text-white",
      normal: "bg-blue-500 text-white",
      low: "bg-gray-400 text-white",
    };
    return map[priority] || "bg-gray-400 text-white";
  };

  const getDeadlineClass = (deadline: string) => {
    const d = new Date(deadline);
    const now = new Date();
    const diff = (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (diff < 0) return "text-red-600 font-bold";
    if (diff <= 3) return "text-orange-600 font-semibold";
    return "text-gray-900";
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="text-sm text-gray-500">总申请数</div>
          <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="text-sm text-green-600">正常</div>
          <div className="text-2xl font-bold text-green-600">{stats.expiry.normal}</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="text-sm text-orange-600">临期</div>
          <div className="text-2xl font-bold text-orange-600">{stats.expiry.approaching}</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="text-sm text-red-600">逾期</div>
          <div className="text-2xl font-bold text-red-600">{stats.expiry.overdue}</div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">状态筛选</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部状态</option>
              <option value="pending_verification">待核验</option>
              <option value="verification_failed">核验失败</option>
              <option value="verification_passed">核验完成</option>
              <option value="draft">草稿</option>
              <option value="submitted">已提交</option>
              <option value="pending_review">待复核</option>
              <option value="review_rejected">复核驳回</option>
              <option value="review_passed">复核通过</option>
              <option value="archived">已归档</option>
              <option value="returned_for_correction">退回补正</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">优先级</label>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部优先级</option>
              <option value="urgent">紧急</option>
              <option value="high">高</option>
              <option value="normal">普通</option>
              <option value="low">低</option>
            </select>
          </div>
          {currentUser && (
            <Link
              to={`/visa/new?user_id=${currentUser.id}`}
              className="btn-primary ml-auto"
            >
              新建申请
            </Link>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">申请人</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">目的地</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">签证类型</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">优先级</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">当前处理人</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">截止时间</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {applications.map((app) => (
                <tr key={app.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm text-gray-900 font-medium">{app.applicant_name}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{app.destination_country || "-"}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{app.visa_type || "-"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getPriorityClass(app.priority)}`}>
                      {PRIORITY_LABELS[app.priority] || app.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusClass(app.status)}`}>
                      {STATUS_LABELS[app.status] || app.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {app.current_handler_role ? ROLE_LABELS[app.current_handler_role] || app.current_handler_role : "-"}
                  </td>
                  <td className={`px-4 py-3 text-sm ${getDeadlineClass(app.deadline)}`}>
                    {app.deadline}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/visa/${app.id}?user_id=${currentUser?.id || ""}`}
                      className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                    >
                      查看详情
                    </Link>
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    暂无签证申请记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

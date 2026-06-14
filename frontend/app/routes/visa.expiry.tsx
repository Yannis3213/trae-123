import { json } from "@remix-run/node";
import { useLoaderData, useOutletContext, Link } from "@remix-run/react";
import type { VisaApplication, User } from "~/lib/types";
import { STATUS_LABELS, PRIORITY_LABELS, ROLE_LABELS } from "~/lib/types";

const BACKEND_URL = "http://localhost:81010";

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("user_id") || "1";
  try {
    const res = await fetch(`${BACKEND_URL}/api/applications/expiry-groups?user_id=${userId}`);
    const groups = await res.json();
    return json({ groups });
  } catch {
    return json({ groups: { normal: [], approaching: [], overdue: [] } });
  }
}

export default function ExpiryAlerts() {
  const { groups } = useLoaderData<typeof loader>();
  const { currentUser } = useOutletContext<{ currentUser: User | null }>();
  const userId = currentUser?.id || "";

  const renderGroup = (title: string, apps: VisaApplication[], colorClass: string, bgColor: string) => (
    <div className={`rounded-lg border ${bgColor} p-4`}>
      <h3 className={`text-lg font-semibold ${colorClass} mb-4`}>
        {title} ({apps.length})
      </h3>
      {apps.length === 0 ? (
        <p className="text-gray-500 text-sm">暂无</p>
      ) : (
        <div className="space-y-3">
          {apps.map((app) => (
            <div key={app.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div>
                    <div className="font-medium text-gray-900">{app.applicant_name}</div>
                    <div className="text-sm text-gray-500">
                      {app.destination_country} · {app.visa_type}
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    app.status === "pending_verification" ? "bg-yellow-100 text-yellow-800" :
                    app.status === "verification_failed" ? "bg-red-100 text-red-800" :
                    app.status === "pending_review" ? "bg-orange-100 text-orange-800" :
                    "bg-blue-100 text-blue-800"
                  }`}>
                    {STATUS_LABELS[app.status] || app.status}
                  </span>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    app.priority === "urgent" ? "bg-red-500 text-white" :
                    app.priority === "high" ? "bg-orange-500 text-white" :
                    app.priority === "normal" ? "bg-blue-500 text-white" :
                    "bg-gray-400 text-white"
                  }`}>
                    {PRIORITY_LABELS[app.priority] || app.priority}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-sm text-gray-500">截止时间</div>
                    <div className={`font-medium ${colorClass}`}>{app.deadline}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-gray-500">当前处理</div>
                    <div className="text-sm text-gray-700">
                      {app.current_handler_role ? ROLE_LABELS[app.current_handler_role] || app.current_handler_role : "-"}
                    </div>
                  </div>
                  <Link
                    to={`/visa/${app.id}?user_id=${userId}`}
                    className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                  >
                    处理
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-900">到期预警</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-green-200 p-4 text-center">
          <div className="text-3xl font-bold text-green-600">{(groups.normal as VisaApplication[]).length}</div>
          <div className="text-sm text-green-600 mt-1">正常</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-orange-200 p-4 text-center">
          <div className="text-3xl font-bold text-orange-600">{(groups.approaching as VisaApplication[]).length}</div>
          <div className="text-sm text-orange-600 mt-1">临期</div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-red-200 p-4 text-center">
          <div className="text-3xl font-bold text-red-600">{(groups.overdue as VisaApplication[]).length}</div>
          <div className="text-sm text-red-600 mt-1">逾期</div>
        </div>
      </div>
      {renderGroup("逾期申请", groups.overdue as VisaApplication[], "text-red-600", "border-red-200 bg-red-50")}
      {renderGroup("临期申请", groups.approaching as VisaApplication[], "text-orange-600", "border-orange-200 bg-orange-50")}
      {renderGroup("正常申请", groups.normal as VisaApplication[], "text-green-600", "border-green-200 bg-green-50")}
    </div>
  );
}

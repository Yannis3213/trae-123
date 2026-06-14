import { json } from "@remix-run/node";
import { useLoaderData, useOutletContext, useSearchParams, Link, useRevalidator } from "@remix-run/react";
import { useState, useEffect } from "react";
import type { ApplicationDetail, User, VisaApplication } from "~/lib/types";
import { STATUS_LABELS, ROLE_LABELS, PRIORITY_LABELS, MATERIAL_STATUS_LABELS, EXCEPTION_LABELS } from "~/lib/types";

const BACKEND_URL = "http://localhost:18010";

export async function loader({ params, request }: { params: { id: string }; request: Request }) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("user_id") || "1";
  try {
    const res = await fetch(`${BACKEND_URL}/api/applications/${params.id}?user_id=${userId}`);
    if (!res.ok) throw new Response("Not Found", { status: 404 });
    const application: ApplicationDetail = await res.json();
    return json({ application });
  } catch (e) {
    if (e instanceof Response) throw e;
    throw new Response("后端服务不可用", { status: 503 });
  }
}

export default function VisaDetail() {
  const { application } = useLoaderData<typeof loader>();
  const { currentUser } = useOutletContext<{ currentUser: User | null }>();
  const [searchParams] = useSearchParams();
  const revalidator = useRevalidator();
  const [activeTab, setActiveTab] = useState<"materials" | "correction" | "tracking" | "records" | "exceptions">("materials");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const userId = currentUser?.id || 1;

  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  const refreshAll = () => {
    revalidator.revalidate();
  };

  useEffect(() => {
    if (success) {
      const t = setTimeout(() => setSuccess(""), 3000);
      return () => clearTimeout(t);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const t = setTimeout(() => setError(""), 5000);
      return () => clearTimeout(t);
    }
  }, [error]);

  const handleTransition = async (targetStatus: string) => {
    clearMessages();
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/applications/${application.id}/transition?user_id=${userId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target_status: targetStatus,
            comment: "",
            version: application.version,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "操作失败");
      } else {
        setSuccess(`状态已变更为: ${STATUS_LABELS[targetStatus] || targetStatus}`);
        refreshAll();
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    }
  };

  const handleVerifyMaterial = async (materialId: number, status: string) => {
    clearMessages();
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/applications/${application.id}/materials/${materialId}?user_id=${userId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "操作失败");
      } else {
        setSuccess("材料状态已更新");
        refreshAll();
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    }
  };

  const handleAddNote = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    const form = e.currentTarget;
    const content = (form.elements.namedItem("note_content") as HTMLInputElement).value;
    const noteType = (form.elements.namedItem("note_type") as HTMLSelectElement).value;
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/applications/${application.id}/audit-notes?user_id=${userId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, note_type: noteType }),
        }
      );
      if (!res.ok) {
        const data = await res.json();
        setError(data.detail || "添加备注失败");
      } else {
        setSuccess("备注已添加");
        form.reset();
        refreshAll();
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    }
  };

  const handleAddException = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    const form = e.currentTarget;
    const category = (form.elements.namedItem("ex_category") as HTMLSelectElement).value;
    const reason = (form.elements.namedItem("ex_reason") as HTMLInputElement).value;
    const detail = (form.elements.namedItem("ex_detail") as HTMLInputElement).value;
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/applications/${application.id}/exceptions?user_id=${userId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category, reason, detail }),
        }
      );
      if (!res.ok) {
        const data = await res.json();
        setError(data.detail || "添加异常失败");
      } else {
        setSuccess("异常已记录");
        form.reset();
        refreshAll();
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    }
  };

  const handleCreateCorrection = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    const form = e.currentTarget;
    const reason = (form.elements.namedItem("corr_reason") as HTMLInputElement).value;
    const requiredMaterials = (form.elements.namedItem("corr_materials") as HTMLInputElement).value;
    const deadline = (form.elements.namedItem("corr_deadline") as HTMLInputElement).value;
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/applications/${application.id}/corrections?user_id=${userId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason, required_materials: requiredMaterials, deadline }),
        }
      );
      if (!res.ok) {
        const data = await res.json();
        setError(data.detail || "创建补正请求失败");
      } else {
        setSuccess("补正请求已创建");
        form.reset();
        refreshAll();
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    }
  };

  const handleUpdateTracking = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    const form = e.currentTarget;
    const body: Record<string, string> = {};
    const fields = ["submission_channel", "submission_date", "tracking_no", "expected_result_date", "remark"];
    fields.forEach((f) => {
      const val = (form.elements.namedItem(`track_${f}`) as HTMLInputElement).value;
      if (val) body[f] = val;
    });
    try {
      const endpoint = application.submission_tracking ? "PUT" : "POST";
      const url = `${BACKEND_URL}/api/applications/${application.id}/submission-tracking?user_id=${userId}`;
      const res = await fetch(url, {
        method: endpoint,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.detail || "更新递交跟踪失败");
      } else {
        setSuccess("递交跟踪已更新");
        refreshAll();
      }
    } catch (e: any) {
      setError(e.message || "请求失败");
    }
  };

  const getStatusClass = (status: string) => {
    const map: Record<string, string> = {
      pending: "bg-gray-100 text-gray-800",
      uploaded: "bg-blue-100 text-blue-800",
      verified: "bg-green-100 text-green-800",
      rejected: "bg-red-100 text-red-800",
    };
    return map[status] || "bg-gray-100 text-gray-800";
  };

  const getAvailableActions = () => {
    if (!currentUser) return [];
    const role = currentUser.role;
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
    return statusFlow[application.status]?.[role] || [];
  };

  const availableActions = getAvailableActions();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to={`/visa?user_id=${userId}`} className="text-blue-600 hover:text-blue-800 text-sm">
            ← 返回列表
          </Link>
          <h2 className="text-xl font-bold text-gray-900">
            签证申请 #{application.id} - {application.applicant_name}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
            application.status === "pending_verification" ? "bg-yellow-100 text-yellow-800" :
            application.status === "verification_failed" ? "bg-red-100 text-red-800" :
            application.status === "pending_review" ? "bg-orange-100 text-orange-800" :
            application.status === "review_passed" ? "bg-emerald-100 text-emerald-800" :
            "bg-blue-100 text-blue-800"
          }`}>
            {STATUS_LABELS[application.status] || application.status}
          </span>
          <span className="text-sm text-gray-500">v{application.version}</span>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">{error}</div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-green-700 text-sm">{success}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">申请信息</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">申请人</dt><dd className="text-gray-900 font-medium">{application.applicant_name}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">国籍</dt><dd className="text-gray-900">{application.nationality || "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">护照号</dt><dd className="text-gray-900">{application.passport_no || "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">签证类型</dt><dd className="text-gray-900">{application.visa_type || "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">目的地</dt><dd className="text-gray-900">{application.destination_country || "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">出行日期</dt><dd className="text-gray-900">{application.travel_date || "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">返回日期</dt><dd className="text-gray-900">{application.return_date || "-"}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">优先级</dt><dd><span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                application.priority === "urgent" ? "bg-red-500 text-white" :
                application.priority === "high" ? "bg-orange-500 text-white" :
                application.priority === "normal" ? "bg-blue-500 text-white" :
                "bg-gray-400 text-white"
              }`}>{PRIORITY_LABELS[application.priority]}</span></dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">截止时间</dt><dd className={`font-medium ${new Date(application.deadline) < new Date() ? "text-red-600" : "text-gray-900"}`}>{application.deadline}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">当前处理</dt><dd className="text-gray-900">{application.current_handler_role ? ROLE_LABELS[application.current_handler_role] || application.current_handler_role : "-"}</dd></div>
            </dl>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">操作</h3>
            <div className="space-y-2">
              {availableActions.map((action) => (
                <button
                  key={action}
                  onClick={() => handleTransition(action)}
                  className={`w-full px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    action.includes("failed") || action.includes("rejected") || action === "returned_for_correction"
                      ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                      : action === "archived"
                      ? "bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100"
                      : "bg-blue-600 text-white hover:bg-blue-700"
                  }`}
                >
                  {STATUS_LABELS[action] || action}
                </button>
              ))}
              {availableActions.length === 0 && (
                <p className="text-sm text-gray-500">当前角色无可用操作</p>
              )}
            </div>
          </div>

          {application.exception_reasons.filter((e) => !e.resolved).length > 0 && (
            <div className="bg-red-50 rounded-lg border border-red-200 p-4">
              <h3 className="text-sm font-semibold text-red-700 mb-2">未解决异常</h3>
              <div className="space-y-2">
                {application.exception_reasons.filter((e) => !e.resolved).map((ex) => (
                  <div key={ex.id} className="text-sm">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800 mr-2">
                      {EXCEPTION_LABELS[ex.category] || ex.category}
                    </span>
                    <span className="text-red-900">{ex.reason}</span>
                    {ex.detail && <span className="text-red-700 ml-1">({ex.detail})</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="border-b border-gray-200">
            <nav className="flex gap-4">
              {[
                { key: "materials", label: "签证材料" },
                { key: "correction", label: "资料补正" },
                { key: "tracking", label: "递交跟踪" },
                { key: "records", label: "处理记录" },
                { key: "exceptions", label: "异常原因" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as any)}
                  className={`pb-2 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === tab.key ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {activeTab === "materials" && (
            <div className="space-y-4">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">材料类型</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">材料名称</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">备注</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {application.materials.map((mat) => (
                      <tr key={mat.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-600">{mat.material_type}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{mat.material_name}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getStatusClass(mat.status)}`}>
                            {MATERIAL_STATUS_LABELS[mat.status] || mat.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">{mat.remark || "-"}</td>
                        <td className="px-4 py-3">
                          {currentUser && ["guide_supervisor", "ops_manager"].includes(currentUser.role) && mat.status === "uploaded" && (
                            <div className="flex gap-1">
                              <button onClick={() => handleVerifyMaterial(mat.id, "verified")} className="text-xs bg-green-50 text-green-700 px-2 py-1 rounded hover:bg-green-100">通过</button>
                              <button onClick={() => handleVerifyMaterial(mat.id, "rejected")} className="text-xs bg-red-50 text-red-700 px-2 py-1 rounded hover:bg-red-100">驳回</button>
                            </div>
                          )}
                          {currentUser?.role === "scheduler" && mat.status === "pending" && (
                            <button onClick={() => handleVerifyMaterial(mat.id, "uploaded")} className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded hover:bg-blue-100">上传</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {currentUser?.role === "scheduler" && (
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  clearMessages();
                  const form = e.currentTarget;
                  const matType = (form.elements.namedItem("mat_type") as HTMLInputElement).value;
                  const matName = (form.elements.namedItem("mat_name") as HTMLInputElement).value;
                  try {
                    const res = await fetch(
                      `${BACKEND_URL}/api/applications/${application.id}/materials?user_id=${userId}`,
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ material_type: matType, material_name: matName }),
                      }
                    );
                    if (!res.ok) {
                      const data = await res.json();
                      setError(data.detail || "添加材料失败");
                    } else {
                      setSuccess("材料已添加");
                      form.reset();
                      refreshAll();
                    }
                  } catch (e: any) { setError(e.message); }
                }} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">添加材料</h4>
                  <div className="flex gap-2">
                    <input name="mat_type" placeholder="材料类型" className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <input name="mat_name" placeholder="材料名称" className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <button type="submit" className="btn-primary text-sm">添加</button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === "correction" && (
            <div className="space-y-4">
              {application.correction_requests.length > 0 ? (
                <div className="space-y-3">
                  {application.correction_requests.map((corr) => (
                    <div key={corr.id} className={`bg-white rounded-lg shadow-sm border p-4 ${
                      corr.status === "pending" ? "border-orange-200" : corr.status === "completed" ? "border-green-200" : "border-red-200"
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                          corr.status === "pending" ? "bg-orange-100 text-orange-800" : corr.status === "completed" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                        }`}>
                          {corr.status === "pending" ? "待处理" : corr.status === "completed" ? "已完成" : "已逾期"}
                        </span>
                        <span className="text-sm text-gray-500">截止: {corr.deadline || "-"}</span>
                      </div>
                      <p className="text-sm text-gray-700">{corr.reason}</p>
                      {corr.required_materials && (
                        <p className="text-sm text-gray-500 mt-1">需补正材料: {corr.required_materials}</p>
                      )}
                      <p className="text-xs text-gray-400 mt-2">
                        由 {ROLE_LABELS[corr.requested_by_role] || corr.requested_by_role} 发起 · {corr.created_at}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">暂无补正请求</p>
              )}
              {currentUser && ["guide_supervisor", "ops_manager"].includes(currentUser.role) && (
                <form onSubmit={handleCreateCorrection} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">创建补正请求</h4>
                  <div className="space-y-3">
                    <input name="corr_reason" placeholder="补正原因" required className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <input name="corr_materials" placeholder="需补正材料（逗号分隔）" required className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <input name="corr_deadline" type="date" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <button type="submit" className="btn-primary text-sm">提交补正请求</button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === "tracking" && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <form onSubmit={handleUpdateTracking} className="space-y-4">
                <h4 className="text-sm font-medium text-gray-700">递交跟踪</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">递交渠道</label>
                    <input name="track_submission_channel" defaultValue={application.submission_tracking?.submission_channel || ""} placeholder="如：签证中心" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">递交日期</label>
                    <input name="track_submission_date" type="date" defaultValue={application.submission_tracking?.submission_date || ""} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">跟踪编号</label>
                    <input name="track_tracking_no" defaultValue={application.submission_tracking?.tracking_no || ""} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">预计出签日期</label>
                    <input name="track_expected_result_date" type="date" defaultValue={application.submission_tracking?.expected_result_date || ""} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm text-gray-600 mb-1">备注</label>
                    <input name="track_remark" defaultValue={application.submission_tracking?.remark || ""} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                <button type="submit" className="btn-primary text-sm">
                  {application.submission_tracking ? "更新跟踪" : "创建跟踪"}
                </button>
              </form>
            </div>
          )}

          {activeTab === "records" && (
            <div className="space-y-4">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="divide-y divide-gray-200">
                  {application.processing_records.map((rec) => (
                    <div key={rec.id} className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900">{rec.action}</span>
                          {rec.from_status && (
                            <span className="text-xs text-gray-500">
                              {STATUS_LABELS[rec.from_status] || rec.from_status} → {STATUS_LABELS[rec.to_status] || rec.to_status}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-gray-400">{rec.created_at}</span>
                      </div>
                      {rec.comment && <p className="text-sm text-gray-600 mt-1">{rec.comment}</p>}
                      <p className="text-xs text-gray-400 mt-1">
                        操作人: {ROLE_LABELS[rec.operator_role] || rec.operator_role}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddNote} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">添加审计备注</h4>
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <select name="note_type" className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="general">一般备注</option>
                      <option value="correction">补正备注</option>
                      <option value="exception">异常备注</option>
                      <option value="decision">决策备注</option>
                    </select>
                    <input name="note_content" required placeholder="备注内容" className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    <button type="submit" className="btn-primary text-sm">添加</button>
                  </div>
                </div>
              </form>

              {application.audit_notes.length > 0 && (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                  <div className="divide-y divide-gray-200">
                    {application.audit_notes.map((note) => (
                      <div key={note.id} className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              note.note_type === "exception" ? "bg-red-100 text-red-800" :
                              note.note_type === "correction" ? "bg-orange-100 text-orange-800" :
                              note.note_type === "decision" ? "bg-blue-100 text-blue-800" :
                              "bg-gray-100 text-gray-800"
                            }`}>
                              {note.note_type === "general" ? "一般" : note.note_type === "correction" ? "补正" : note.note_type === "exception" ? "异常" : "决策"}
                            </span>
                            <span className="text-sm text-gray-900">{note.content}</span>
                          </div>
                          <span className="text-xs text-gray-400">{note.created_at}</span>
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          {ROLE_LABELS[note.author_role] || note.author_role}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "exceptions" && (
            <div className="space-y-4">
              {application.exception_reasons.length > 0 ? (
                <div className="space-y-3">
                  {application.exception_reasons.map((ex) => (
                    <div key={ex.id} className={`bg-white rounded-lg shadow-sm border p-4 ${ex.resolved ? "border-gray-200" : "border-red-200"}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            ex.category === "material" ? "bg-orange-100 text-orange-800" :
                            ex.category === "permission" ? "bg-red-100 text-red-800" :
                            ex.category === "deadline" ? "bg-yellow-100 text-yellow-800" :
                            "bg-purple-100 text-purple-800"
                          }`}>
                            {EXCEPTION_LABELS[ex.category] || ex.category}
                          </span>
                          <span className="text-sm text-gray-900">{ex.reason}</span>
                        </div>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${ex.resolved ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                          {ex.resolved ? "已解决" : "未解决"}
                        </span>
                      </div>
                      {ex.detail && <p className="text-sm text-gray-500 mt-1">{ex.detail}</p>}
                      <p className="text-xs text-gray-400 mt-2">{ex.created_at}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">暂无异常记录</p>
              )}

              <form onSubmit={handleAddException} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">记录异常</h4>
                <div className="space-y-3">
                  <select name="ex_category" required className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="material">材料问题</option>
                    <option value="permission">权限问题</option>
                    <option value="deadline">时限问题</option>
                    <option value="status">状态问题</option>
                  </select>
                  <input name="ex_reason" required placeholder="异常原因" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  <input name="ex_detail" placeholder="详细说明" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  <button type="submit" className="btn-danger text-sm">记录异常</button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

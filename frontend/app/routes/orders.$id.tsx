import { useState } from "react";
import {
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
  type MetaFunction,
  json,
  redirect,
} from "@remix-run/node";
import {
  useLoaderData,
  useActionData,
  Link,
  useNavigate,
  Form,
} from "@remix-run/react";
import {
  API_BASE,
  SERVER_API_BASE,
  STATUS_LABELS,
  STATUS_COLORS,
  STAGE_LABELS,
  STAGE_STATUS_LABELS,
  STAGE_STATUS_COLORS,
  ABNORMAL_LABELS,
  ABNORMAL_COLORS,
} from "~/types";
import type { OrderDetail, ProcessChangeOrder, AttachmentInput } from "~/types";

function getAbnormals(order: ProcessChangeOrder): string[] {
  const list: string[] = [];
  if (order.is_overdue) list.push("overdue");
  if (order.has_missing_materials) list.push("missing_materials");
  if (order.has_status_conflict) list.push("status_conflict");
  if (order.has_returned_correction) list.push("returned_correction");
  return list;
}

export const meta: MetaFunction<typeof loader> = ({ data }) => {
  if (!data?.detail) {
    return [{ title: "工艺变更单详情 - 未找到" }];
  }
  return [
    { title: `${data.detail.order.order_no} - 工艺变更单详情` },
  ];
};

export async function loader({ params }: LoaderFunctionArgs) {
  const res = await fetch(`${SERVER_API_BASE}/orders/${params.id}`, {
    headers: { "Content-Type": "application/json" },
  });
  const detail: OrderDetail | null = await res.json();
  return json({ detail });
}

export async function action({ request, params }: ActionFunctionArgs) {
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "updateStatus") {
    const status = formData.get("status") as string;
    const operator = formData.get("operator") as string;
    const remark = formData.get("remark") as string;

    await fetch(`${SERVER_API_BASE}/orders/${params.id}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, operator, remark }),
    });

    return redirect(`/orders/${params.id}`);
  }

  if (intent === "submitCorrection") {
    const stage = formData.get("stage") as string;
    const content = formData.get("content") as string;
    const evidence = formData.get("evidence") as string;
    const corrector = formData.get("corrector") as string;
    const remark = formData.get("remark") as string;

    const attachmentNames = formData.getAll("attachmentName") as string[];
    const attachmentTypes = formData.getAll("attachmentType") as string[];
    const attachmentSizes = formData.getAll("attachmentSize") as string[];
    const attachmentUploaders = formData.getAll("attachmentUploader") as string[];

    const attachments: AttachmentInput[] = attachmentNames
      .filter((name) => name && name.trim() !== "")
      .map((name, idx) => ({
        file_name: name,
        file_type: attachmentTypes[idx] || undefined,
        file_size: attachmentSizes[idx] ? parseInt(attachmentSizes[idx], 10) : undefined,
        uploader: attachmentUploaders[idx] || corrector,
      }));

    const body: Record<string, unknown> = { stage, content, corrector };
    if (evidence) body.evidence = evidence;
    if (remark) body.remark = remark;
    if (attachments.length > 0) body.attachments = attachments;

    await fetch(`${SERVER_API_BASE}/orders/${params.id}/correction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    return redirect(`/orders/${params.id}`);
  }

  return json({ error: "未知操作" });
}

export default function OrderDetailPage() {
  const { detail } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"stages" | "attachments" | "audit" | "differences">("stages");
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionStage, setCorrectionStage] = useState<string>("");
  const [correctionAttachments, setCorrectionAttachments] = useState<AttachmentInput[]>([]);

  if (!detail) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500 mb-4">未找到该工艺变更单</p>
          <Link to="/" className="btn-primary">
            返回列表
          </Link>
        </div>
      </div>
    );
  }

  const { order } = detail;

  const stages = [
    {
      key: "process_change",
      label: "工艺变更",
      status: order.process_change_status,
      content: order.process_change_content,
      evidence: order.process_change_evidence,
    },
    {
      key: "trial_verification",
      label: "试产验证",
      status: order.trial_verification_status,
      content: order.trial_verification_content,
      evidence: order.trial_verification_evidence,
    },
    {
      key: "registration",
      label: "工艺变更单登记",
      status: order.registration_status,
      content: order.registration_content,
      evidence: order.registration_evidence,
    },
  ];

  const openCorrection = (stage: string) => {
    setCorrectionStage(stage);
    setCorrectionAttachments([]);
    setShowCorrectionModal(true);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate(-1)}
                className="text-gray-500 hover:text-gray-700"
              >
                ← 返回
              </button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {order.order_no}
                </h1>
                <p className="text-sm text-gray-500">
                  {order.product_name} ({order.product_code})
                </p>
              </div>
              <span
                className={`badge ${STATUS_COLORS[order.status] || "bg-gray-100 text-gray-800"}`}
              >
                {STATUS_LABELS[order.status] || order.status}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowStatusModal(true)}
                className="btn-secondary"
              >
                变更状态
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-2 space-y-6">
            <div className="card p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                基本信息
              </h2>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">变更类型：</span>
                  <span className="text-gray-900">{order.change_type}</span>
                </div>
                <div>
                  <span className="text-gray-500">导入来源：</span>
                  <span className="text-gray-900">{order.import_source}</span>
                </div>
                <div>
                  <span className="text-gray-500">申请人：</span>
                  <span className="text-gray-900">{order.applicant}</span>
                </div>
                <div>
                  <span className="text-gray-500">申请时间：</span>
                  <span className="text-gray-900">
                    {new Date(order.apply_time).toLocaleString("zh-CN")}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">截止日期：</span>
                  <span className={`${order.is_overdue ? "text-red-600 font-medium" : "text-gray-900"}`}>
                    {order.due_time
                      ? new Date(order.due_time).toLocaleDateString("zh-CN")
                      : "-"}
                    {order.is_overdue && " (已逾期)"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">当前处理人：</span>
                  <span className="text-gray-900">
                    {order.current_handler || "-"}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">变更原因：</span>
                  <span className="text-gray-900">
                    {order.change_reason || "-"}
                  </span>
                </div>
              </div>

              {getAbnormals(order).length > 0 && (
                <div className="mt-4 p-4 bg-orange-50 rounded-lg border border-orange-200">
                  <div className="text-sm font-medium text-orange-800 mb-2">
                    异常标记
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {getAbnormals(order).map((abn) => (
                      <span
                        key={abn}
                        className={`badge ${ABNORMAL_COLORS[abn] || "bg-gray-100 text-gray-800"}`}
                      >
                        {ABNORMAL_LABELS[abn] || abn}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {order.previous_handler && (
                <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <div className="text-sm font-medium text-blue-800 mb-1">
                    上一处理人意见
                  </div>
                  <div className="text-sm text-blue-700">
                    <span className="font-medium">{order.previous_handler}：</span>
                    {order.previous_opinion || "无意见"}
                  </div>
                </div>
              )}
            </div>

            <div className="border-b border-gray-200">
              <nav className="flex gap-6">
                {[
                  { key: "stages", label: "三段处理流程" },
                  { key: "attachments", label: `附件 (${detail.attachments.length})` },
                  { key: "audit", label: `审计轨迹 (${detail.audit_trails.length})` },
                  { key: "differences", label: `差异字段 (${detail.field_differences.length})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as typeof activeTab)}
                    className={`py-3 px-1 border-b-2 font-medium text-sm ${
                      activeTab === tab.key
                        ? "border-primary-500 text-primary-600"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>

            {activeTab === "stages" && (
              <div className="space-y-4">
                {stages.map((stage, idx) => (
                  <div key={stage.key} className="card p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-semibold text-sm">
                          {idx + 1}
                        </div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          {STAGE_LABELS[stage.key]}
                        </h3>
                        <span
                          className={`badge ${STAGE_STATUS_COLORS[stage.status] || "bg-gray-100 text-gray-800"}`}
                        >
                          {STAGE_STATUS_LABELS[stage.status] || stage.status}
                        </span>
                      </div>
                      {stage.status !== "completed" && (
                        <button
                          onClick={() => openCorrection(stage.key)}
                          className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                        >
                          补正
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="text-sm font-medium text-gray-700 mb-1">
                          内容描述
                        </div>
                        <div className="text-sm text-gray-600 bg-gray-50 rounded-md p-3">
                          {stage.content || "暂无内容"}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-gray-700 mb-1">
                          证据材料
                        </div>
                        <div className="text-sm text-gray-600 bg-gray-50 rounded-md p-3">
                          {stage.evidence || "暂无证据材料"}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {detail.correction_records.length > 0 && (
                  <div className="card p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      补正记录
                    </h3>
                    <div className="space-y-3">
                      {detail.correction_records.map((record) => (
                        <div
                          key={record.id}
                          className="border-l-4 border-yellow-400 bg-yellow-50 p-4 rounded-r-md"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-yellow-800">
                              {STAGE_LABELS[record.stage] || record.stage} 补正
                            </span>
                            <span className="text-xs text-yellow-600">
                              {new Date(record.correct_time).toLocaleString("zh-CN")}
                            </span>
                          </div>
                          <div className="text-sm text-yellow-700 mb-1">
                            补正人：{record.corrector}
                          </div>
                          <div className="text-sm text-yellow-800">
                            {record.correction_content}
                          </div>
                          {record.remark && (
                            <div className="text-xs text-yellow-600 mt-1">
                              备注：{record.remark}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "attachments" && (
              <div className="card p-6">
                {detail.attachments.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">暂无附件</p>
                ) : (
                  <div className="space-y-2">
                    {detail.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between p-3 border border-gray-200 rounded-md hover:bg-gray-50"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-gray-100 rounded flex items-center justify-center">
                            <span className="text-xs text-gray-500">
                              {att.file_name.split(".").pop()?.toUpperCase() || "FILE"}
                            </span>
                          </div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {att.file_name}
                            </div>
                            <div className="text-xs text-gray-500">
                              {STAGE_LABELS[att.stage] || att.stage} ·{" "}
                              {att.uploader} ·{" "}
                              {new Date(att.upload_time).toLocaleDateString("zh-CN")}
                            </div>
                          </div>
                        </div>
                        <button className="text-sm text-primary-600 hover:text-primary-700">
                          下载
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "audit" && (
              <div className="card p-6">
                <div className="relative">
                  <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />
                  <div className="space-y-6">
                    {detail.audit_trails.map((trail) => (
                      <div key={trail.id} className="relative pl-10">
                        <div className="absolute left-2 w-4 h-4 rounded-full bg-white border-4 border-primary-500" />
                        <div className="bg-gray-50 rounded-md p-4">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-medium text-gray-900 text-sm">
                              {trail.operator}
                            </span>
                            <span className="text-xs text-gray-500">
                              {new Date(trail.operate_time).toLocaleString("zh-CN")}
                            </span>
                          </div>
                          {trail.stage && (
                            <div className="text-xs text-primary-600 mb-1">
                              {STAGE_LABELS[trail.stage] || trail.stage}
                            </div>
                          )}
                          {trail.from_status && trail.to_status && (
                            <div className="text-sm text-gray-600 mb-1">
                              {STATUS_LABELS[trail.from_status] || trail.from_status}{" "}
                              →{" "}
                              {STATUS_LABELS[trail.to_status] || trail.to_status}
                            </div>
                          )}
                          {trail.remark && (
                            <div className="text-sm text-gray-700">
                              {trail.remark}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "differences" && (
              <div className="card p-6">
                {detail.field_differences.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">
                    无差异字段，线上记录与导入来源一致
                  </p>
                ) : (
                  <>
                    <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                      <p className="text-sm text-yellow-700">
                        检测到线上记录与导入来源不一致的字段，请核实处理
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              字段名称
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              线上记录值
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              导入来源值
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                              检测时间
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {detail.field_differences.map((diff) => (
                            <tr key={diff.id}>
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                {diff.field_name}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-600">
                                <span className="inline-block max-w-xs truncate" title={diff.online_value || ""}>
                                  {diff.online_value || "-"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-red-600">
                                <span className="inline-block max-w-xs truncate" title={diff.import_value || ""}>
                                  {diff.import_value || "-"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-500">
                                {new Date(diff.detected_time).toLocaleString("zh-CN")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="space-y-6">
            {detail.failure_reasons.length > 0 && (
              <div className="card p-6 border-red-200 bg-red-50">
                <h3 className="text-lg font-semibold text-red-800 mb-4">
                  失败原因
                </h3>
                <div className="space-y-3">
                  {detail.failure_reasons.map((fr) => (
                    <div
                      key={fr.id}
                      className="bg-white rounded-md p-3 border border-red-200"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-red-700">
                          {fr.reason}
                        </span>
                        <span className="text-xs text-red-500">
                          {STAGE_LABELS[fr.stage] || fr.stage}
                        </span>
                      </div>
                      {fr.detail && (
                        <p className="text-xs text-red-600">{fr.detail}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                状态流转
              </h3>
              <div className="space-y-2">
                {["pending_review", "review_passed", "synced"].map((s) => (
                  <div
                    key={s}
                    className={`flex items-center gap-3 p-2 rounded ${
                      order.status === s ? "bg-primary-50" : ""
                    }`}
                  >
                    <div
                      className={`w-3 h-3 rounded-full ${
                        order.status === s
                          ? "bg-primary-500"
                          : ["pending_review", "review_passed", "synced"].indexOf(order.status) >
                            ["pending_review", "review_passed", "synced"].indexOf(s)
                          ? "bg-green-500"
                          : "bg-gray-300"
                      }`}
                    />
                    <span className="text-sm text-gray-700">
                      {STATUS_LABELS[s]}
                    </span>
                  </div>
                ))}
                {order.has_returned_correction && (
                  <div className="flex items-center gap-3 p-2 rounded bg-yellow-50">
                    <div className="w-3 h-3 rounded-full bg-yellow-500" />
                    <span className="text-sm text-yellow-700 font-medium">
                      退回补正
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                快捷操作
              </h3>
              <div className="space-y-2">
                <button
                  onClick={() => setShowStatusModal(true)}
                  className="w-full btn-primary"
                >
                  变更状态
                </button>
                <button
                  onClick={() => openCorrection("process_change")}
                  className="w-full btn-secondary"
                >
                  工艺变更补正
                </button>
                <button
                  onClick={() => openCorrection("trial_verification")}
                  className="w-full btn-secondary"
                >
                  试产验证补正
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {showStatusModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">变更状态</h3>
            </div>
            <Form method="post" className="p-6 space-y-4">
              <input type="hidden" name="intent" value="updateStatus" />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  目标状态
                </label>
                <select
                  name="status"
                  defaultValue={order.status}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                >
                  <option value="pending_review">待审核</option>
                  <option value="review_passed">审核通过</option>
                  <option value="synced">已同步</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  操作人
                </label>
                <input
                  type="text"
                  name="operator"
                  defaultValue="auditor_li"
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  备注
                </label>
                <textarea
                  name="remark"
                  rows={3}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  placeholder="请输入状态变更备注..."
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowStatusModal(false)}
                  className="btn-secondary"
                >
                  取消
                </button>
                <button type="submit" className="btn-primary">
                  确认变更
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}

      {showCorrectionModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                {STAGE_LABELS[correctionStage] || correctionStage} 补正
              </h3>
            </div>
            <Form method="post" className="p-6 space-y-4" onSubmit={() => {}}>
              <input type="hidden" name="intent" value="submitCorrection" />
              <input type="hidden" name="stage" value={correctionStage} />
              {correctionAttachments.map((att, idx) => (
                <div key={idx}>
                  <input type="hidden" name="attachmentName" value={att.file_name} />
                  <input type="hidden" name="attachmentType" value={att.file_type || ""} />
                  <input type="hidden" name="attachmentSize" value={att.file_size?.toString() || ""} />
                  <input type="hidden" name="attachmentUploader" value={att.uploader || ""} />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  补正内容
                </label>
                <textarea
                  name="content"
                  rows={4}
                  required
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  placeholder="请输入补正内容..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  证据材料说明
                </label>
                <input
                  type="text"
                  name="evidence"
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  placeholder="请输入证据材料文件名或说明..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  补正人
                </label>
                <input
                  type="text"
                  name="corrector"
                  defaultValue="engineer_wang"
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  备注
                </label>
                <textarea
                  name="remark"
                  rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  placeholder="可选：补充说明..."
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    补正附件
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCorrectionAttachments((prev) => [
                        ...prev,
                        { file_name: `补正附件${prev.length + 1}.pdf`, file_type: "application/pdf", file_size: 102400, uploader: "engineer_wang" },
                      ]);
                    }}
                    className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                  >
                    + 添加附件
                  </button>
                </div>
                {correctionAttachments.length === 0 ? (
                  <div className="text-sm text-gray-400 p-4 border border-dashed border-gray-300 rounded text-center">
                    暂无附件，点击上方「添加附件」模拟上传
                  </div>
                ) : (
                  <div className="space-y-2">
                    {correctionAttachments.map((att, idx) => (
                      <div key={idx} className="flex items-center gap-3 p-3 bg-gray-50 rounded border border-gray-200">
                        <div className="flex-1 text-sm">
                          <div className="font-medium text-gray-800">{att.file_name}</div>
                          <div className="text-gray-500 text-xs">{att.file_type} · {att.file_size ? (att.file_size / 1024).toFixed(1) + " KB" : ""}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectionAttachments((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="text-red-500 hover:text-red-700 text-sm"
                        >
                          删除
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCorrectionModal(false)}
                  className="btn-secondary"
                >
                  取消
                </button>
                <button type="submit" className="btn-primary">
                  提交补正
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}
    </div>
  );
}

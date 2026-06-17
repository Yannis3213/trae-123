import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GET, PUT, POST } from "~/lib/api";

type WorkOrderDetail = {
  id: number;
  order_no: string;
  apartment_no: string;
  facility_type: string;
  facility_name: string;
  description: string;
  priority: string;
  priority_label: string;
  status: string;
  status_label: string;
  deadline: string | null;
  created_at: string;
  updated_at: string;
  current_queue: string;
  queue_label: string;
  queue_owner: string | null;
  source_type: string;
  source_label: string;
  has_diff: boolean;
  reporter_id: number | null;
  reporter_name: string | null;
  coordinator_id: number | null;
  coordinator_name: string | null;
  manager_id: number | null;
  manager_name: string | null;
  responsible_id: number | null;
  responsible_name: string | null;
  responsible_role: string | null;
  import_batch_no: string | null;
  imported_by_name: string | null;
  repair_report: RepairReport | null;
  master_acceptance: MasterAcceptance | null;
  acceptance_revisit: AcceptanceRevisit | null;
  audit_trails: AuditTrail[];
  diffs: DiffItem[];
  allowed_actions: AllowedActions;
  report_incomplete: boolean;
  acceptance_incomplete: boolean;
  revisit_incomplete: boolean;
};

type AllowedActions = {
  can_dispatch: boolean;
  can_submit_to_manager: boolean;
  can_close: boolean;
  can_revert: boolean;
  can_edit_report: boolean;
  can_edit_acceptance: boolean;
  can_edit_revisit: boolean;
  can_resolve_diff: boolean;
};

type RepairReport = {
  id: number;
  facility_type: string | null;
  facility_name: string | null;
  fault_description: string | null;
  photos: string[];
  contact_name: string | null;
  contact_phone: string | null;
  exception_note: string | null;
  report_time: string | null;
};

type MasterAcceptance = {
  id: number;
  master_name: string | null;
  accept_time: string | null;
  arrival_time: string | null;
  diagnosis: string | null;
  repair_plan: string | null;
  photos_before: string[];
  parts_used: any[];
  is_complete: boolean | null;
  completion_note: string | null;
  exception_note: string | null;
};

type AcceptanceRevisit = {
  id: number;
  revisit_time: string | null;
  result: string | null;
  photos_after: string[];
  tenant_signature: string | null;
  revisit_note: string | null;
  feedback_score: number | null;
  exception_note: string | null;
};

type AuditTrail = {
  id: number;
  user_name: string | null;
  action: string;
  old_status: string | null;
  new_status: string | null;
  remark: string | null;
  created_at: string;
};

type DiffItem = {
  id: number;
  field_name: string;
  field_label: string | null;
  online_value: string | null;
  imported_value: string | null;
  resolved: boolean;
  resolved_by: number | null;
  resolved_by_name: string | null;
  resolution: string;
  resolution_note: string | null;
};

export const Route = createFileRoute("/work-orders/$id")({
  component: WorkOrderDetailPage,
});

function fmtDate(s: string | null) {
  if (!s) return "-";
  return new Date(s).toLocaleString("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

const STATUS_LABELS: Record<string, string> = {
  pending_dispatch: "待派发", in_progress: "处理中", closed: "已关闭",
};

const ACTION_LABELS: Record<string, string> = {
  create: "创建", dispatch: "派发", close: "关闭", revert: "退回",
  submit_to_manager: "提交经理", revert_to_coordination: "退回协调",
  update_report: "更新报修信息", update_acceptance: "更新接单信息",
  update_revisit: "更新回访信息", import: "批量导入", resolve_diff: "处理差异",
};

const inputCls = "w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1">{label}</label>
      {children}
    </div>
  );
}

function InfoRow({ label, value, span2, highlight }: {
  label: string; value: string | null | undefined; span2?: boolean; highlight?: boolean;
}) {
  return (
    <div className={span2 ? "col-span-2" : ""}>
      <div className="text-xs text-gray-500 mb-0.5">{label}</div>
      <div className={`${highlight ? "text-orange-700 bg-orange-50 px-2 py-1 rounded" : "text-gray-900"}`}>
        {value || <span className="text-gray-400">-</span>}
      </div>
    </div>
  );
}

function SectionCard({
  title, incomplete, incompleteText, editing, canEdit, onEdit, onCancel, onSave, children,
}: {
  title: string;
  incomplete: boolean;
  incompleteText: string;
  editing: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={`bg-white rounded-lg shadow border p-5 ${incomplete ? "border-orange-300" : "border-gray-200"}`}>
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center space-x-2">
          <div className="font-semibold text-gray-900">{title}</div>
          {incomplete ? (
            <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded text-xs border border-orange-200">信息不齐</span>
          ) : (
            <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs">已齐全</span>
          )}
        </div>
        <div className="flex space-x-2">
          {canEdit && (editing ? (
            <>
              <button onClick={onCancel} className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded text-sm hover:bg-gray-50">取消</button>
              <button onClick={onSave} className="px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">保存</button>
            </>
          ) : (
            <button onClick={onEdit} className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded text-sm hover:bg-gray-50">编辑</button>
          ))}
        </div>
      </div>
      {incomplete && !editing && (
        <div className="mb-4 px-3 py-2 bg-orange-50 border border-orange-200 rounded text-sm text-orange-700">
          ⚠ {incompleteText}
        </div>
      )}
      {children}
    </div>
  );
}

function WorkOrderDetailPage() {
  const { id } = Route.useParams();
  const [detail, setDetail] = useState<WorkOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [editing, setEditing] = useState<"report" | "acceptance" | "revisit" | null>(null);

  const [reportForm, setReportForm] = useState<Partial<RepairReport>>({});
  const [acceptForm, setAcceptForm] = useState<Partial<MasterAcceptance>>({});
  const [revisitForm, setRevisitForm] = useState<Partial<AcceptanceRevisit>>({});

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await GET<WorkOrderDetail>(`/api/work-orders/${id}`);
      setDetail(data);
      setReportForm(data.repair_report || {});
      setAcceptForm(data.master_acceptance || {});
      setRevisitForm(data.acceptance_revisit || {});
    } catch (err: any) {
      showMsg("error", err.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  const showMsg = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const saveReport = async () => {
    try {
      await PUT(`/api/work-orders/${id}/repair-report`, reportForm);
      showMsg("success", "设施报修信息已更新");
      setEditing(null);
      loadDetail();
    } catch (err: any) {
      showMsg("error", err.message || "保存失败");
    }
  };

  const saveAcceptance = async () => {
    try {
      await PUT(`/api/work-orders/${id}/master-acceptance`, acceptForm);
      showMsg("success", "师傅接单信息已更新");
      setEditing(null);
      loadDetail();
    } catch (err: any) {
      showMsg("error", err.message || "保存失败");
    }
  };

  const saveRevisit = async () => {
    try {
      await PUT(`/api/work-orders/${id}/acceptance-revisit`, revisitForm);
      showMsg("success", "验收回访信息已更新");
      setEditing(null);
      loadDetail();
    } catch (err: any) {
      showMsg("error", err.message || "保存失败");
    }
  };

  const doTransition = async (target: string, remark?: string) => {
    try {
      await POST(`/api/work-orders/${id}/transition`, {
        target_status: target,
        remark: remark || undefined,
      });
      showMsg("success", "状态流转成功");
      loadDetail();
    } catch (err: any) {
      showMsg("error", err.message || "流转失败");
    }
  };

  const resolveDiff = async (diffId: number, resolution: string) => {
    const note = prompt("请输入处理备注（可选）：");
    try {
      await PUT(`/api/work-orders/${id}/diffs/${diffId}/resolve`, {
        resolution,
        resolution_note: note || undefined,
      });
      showMsg("success", "差异处理成功");
      loadDetail();
    } catch (err: any) {
      showMsg("error", err.message || "处理失败");
    }
  };

  if (loading || !detail) {
    return <div className="py-16 text-center text-gray-500">加载中...</div>;
  }

  const actions = detail.allowed_actions;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center space-x-3">
            <Link to={"/work-orders" as any} className="text-gray-500 hover:text-gray-700">← 返回列表</Link>
            <h1 className="text-2xl font-bold text-gray-900">维修工单详情</h1>
            <span className="font-mono text-sm text-gray-500">{detail.order_no}</span>
          </div>
          <div className="flex items-center space-x-3 mt-2">
            <span className="px-2.5 py-1 bg-blue-100 text-blue-800 rounded text-sm font-medium">{detail.status_label}</span>
            <span className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded text-sm">{detail.queue_label}</span>
            {detail.has_diff && (
              <span className="px-2.5 py-1 bg-purple-100 text-purple-700 rounded text-sm">存在导入差异</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.can_dispatch && (
            <button
              onClick={() => doTransition("in_progress")}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition text-sm font-medium"
            >
              派发工单
            </button>
          )}
          {actions.can_submit_to_manager && (
            <button
              onClick={() => doTransition("submit_to_manager")}
              className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 transition text-sm font-medium"
            >
              提交经理（→ 经理队列）
            </button>
          )}
          {actions.can_close && (
            <button
              onClick={() => doTransition("closed")}
              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition text-sm font-medium"
            >
              关闭工单
            </button>
          )}
          {actions.can_revert && detail.current_queue === "coordination" && (
            <button
              onClick={() => doTransition("pending_dispatch")}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition text-sm font-medium"
            >
              退回租务队列
            </button>
          )}
          {actions.can_revert && detail.current_queue === "management" && (
            <button
              onClick={() => doTransition("revert_to_coordination")}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition text-sm font-medium"
            >
              退回协调队列
            </button>
          )}
        </div>
      </div>

      {message && (
        <div className={`px-4 py-3 rounded-lg text-sm ${
          message.type === "success" ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"
        }`}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <SectionCard
            title="设施报修"
            incomplete={detail.report_incomplete}
            incompleteText="报修信息不完整，工单将停留在租务队列"
            editing={editing === "report"}
            canEdit={actions.can_edit_report}
            onEdit={() => setEditing("report")}
            onCancel={() => setEditing(null)}
            onSave={saveReport}
          >
            {editing === "report" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="设施类型">
                  <input className={inputCls} value={reportForm.facility_type || ""}
                    onChange={e => setReportForm({ ...reportForm, facility_type: e.target.value })} />
                </Field>
                <Field label="设施名称">
                  <input className={inputCls} value={reportForm.facility_name || ""}
                    onChange={e => setReportForm({ ...reportForm, facility_name: e.target.value })} />
                </Field>
                <Field label="联系人员">
                  <input className={inputCls} value={reportForm.contact_name || ""}
                    onChange={e => setReportForm({ ...reportForm, contact_name: e.target.value })} />
                </Field>
                <Field label="联系电话">
                  <input className={inputCls} value={reportForm.contact_phone || ""}
                    onChange={e => setReportForm({ ...reportForm, contact_phone: e.target.value })} />
                </Field>
                <div className="col-span-2">
                  <Field label="故障描述">
                    <textarea rows={3} className={inputCls} value={reportForm.fault_description || ""}
                      onChange={e => setReportForm({ ...reportForm, fault_description: e.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="维修照片（逗号分隔文件名）">
                    <input className={inputCls} value={(reportForm.photos || []).join(", ")}
                      onChange={e => setReportForm({ ...reportForm, photos: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="异常说明">
                    <textarea rows={2} className={inputCls} value={reportForm.exception_note || ""}
                      onChange={e => setReportForm({ ...reportForm, exception_note: e.target.value })} />
                  </Field>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <InfoRow label="设施类型" value={detail.repair_report?.facility_type} />
                <InfoRow label="设施名称" value={detail.repair_report?.facility_name} />
                <InfoRow label="联系人员" value={detail.repair_report?.contact_name} />
                <InfoRow label="联系电话" value={detail.repair_report?.contact_phone} />
                <InfoRow label="报修时间" value={fmtDate(detail.repair_report?.report_time || null)} span2 />
                <InfoRow label="故障描述" value={detail.repair_report?.fault_description} span2 />
                <InfoRow label="维修照片" value={detail.repair_report?.photos?.join(", ")} span2 />
                {detail.repair_report?.exception_note && (
                  <InfoRow label="异常说明" value={detail.repair_report.exception_note} span2 highlight />
                )}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="师傅接单"
            incomplete={detail.acceptance_incomplete}
            incompleteText="接单信息不完整，工单停留在协调队列，无法关闭"
            editing={editing === "acceptance"}
            canEdit={actions.can_edit_acceptance}
            onEdit={() => setEditing("acceptance")}
            onCancel={() => setEditing(null)}
            onSave={saveAcceptance}
          >
            {editing === "acceptance" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="维修师傅">
                  <input className={inputCls} value={acceptForm.master_name || ""}
                    onChange={e => setAcceptForm({ ...acceptForm, master_name: e.target.value })} />
                </Field>
                <Field label="接单时间">
                  <input type="datetime-local" className={inputCls}
                    value={acceptForm.accept_time ? acceptForm.accept_time.slice(0, 16) : ""}
                    onChange={e => setAcceptForm({ ...acceptForm, accept_time: e.target.value })} />
                </Field>
                <Field label="到场时间">
                  <input type="datetime-local" className={inputCls}
                    value={acceptForm.arrival_time ? acceptForm.arrival_time.slice(0, 16) : ""}
                    onChange={e => setAcceptForm({ ...acceptForm, arrival_time: e.target.value })} />
                </Field>
                <Field label="维修是否完成">
                  <select className={inputCls} value={acceptForm.is_complete ? "true" : "false"}
                    onChange={e => setAcceptForm({ ...acceptForm, is_complete: e.target.value === "true" })}>
                    <option value="false">否</option>
                    <option value="true">是</option>
                  </select>
                </Field>
                <div className="col-span-2">
                  <Field label="诊断说明">
                    <textarea rows={2} className={inputCls} value={acceptForm.diagnosis || ""}
                      onChange={e => setAcceptForm({ ...acceptForm, diagnosis: e.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="维修方案">
                    <textarea rows={2} className={inputCls} value={acceptForm.repair_plan || ""}
                      onChange={e => setAcceptForm({ ...acceptForm, repair_plan: e.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="维修前照片（逗号分隔）">
                    <input className={inputCls} value={(acceptForm.photos_before || []).join(", ")}
                      onChange={e => setAcceptForm({ ...acceptForm, photos_before: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="完成说明">
                    <textarea rows={2} className={inputCls} value={acceptForm.completion_note || ""}
                      onChange={e => setAcceptForm({ ...acceptForm, completion_note: e.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="异常说明">
                    <textarea rows={2} className={inputCls} value={acceptForm.exception_note || ""}
                      onChange={e => setAcceptForm({ ...acceptForm, exception_note: e.target.value })} />
                  </Field>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <InfoRow label="维修师傅" value={detail.master_acceptance?.master_name} />
                <InfoRow label="是否完成" value={
                  detail.master_acceptance?.is_complete ? "是" :
                  detail.master_acceptance?.is_complete === false ? "否" : "-"
                } />
                <InfoRow label="接单时间" value={fmtDate(detail.master_acceptance?.accept_time || null)} />
                <InfoRow label="到场时间" value={fmtDate(detail.master_acceptance?.arrival_time || null)} />
                <InfoRow label="诊断说明" value={detail.master_acceptance?.diagnosis} span2 />
                <InfoRow label="维修方案" value={detail.master_acceptance?.repair_plan} span2 />
                <InfoRow label="维修前照片" value={detail.master_acceptance?.photos_before?.join(", ")} span2 />
                <InfoRow label="完成说明" value={detail.master_acceptance?.completion_note} span2 />
                {detail.master_acceptance?.exception_note && (
                  <InfoRow label="异常说明" value={detail.master_acceptance.exception_note} span2 highlight />
                )}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="验收回访"
            incomplete={detail.revisit_incomplete}
            incompleteText="回访信息不完整，工单停留在经理队列，无法关闭"
            editing={editing === "revisit"}
            canEdit={actions.can_edit_revisit}
            onEdit={() => setEditing("revisit")}
            onCancel={() => setEditing(null)}
            onSave={saveRevisit}
          >
            {editing === "revisit" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="回访时间">
                  <input type="datetime-local" className={inputCls}
                    value={revisitForm.revisit_time ? revisitForm.revisit_time.slice(0, 16) : ""}
                    onChange={e => setRevisitForm({ ...revisitForm, revisit_time: e.target.value })} />
                </Field>
                <Field label="验收结果">
                  <select className={inputCls} value={revisitForm.result || "pending"}
                    onChange={e => setRevisitForm({ ...revisitForm, result: e.target.value })}>
                    <option value="pending">待处理</option>
                    <option value="pass">通过</option>
                    <option value="fail">不通过</option>
                  </select>
                </Field>
                <Field label="租客签字">
                  <input className={inputCls} value={revisitForm.tenant_signature || ""}
                    onChange={e => setRevisitForm({ ...revisitForm, tenant_signature: e.target.value })} />
                </Field>
                <Field label="满意度评分（1-5）">
                  <input type="number" min={1} max={5} className={inputCls}
                    value={revisitForm.feedback_score ?? "" as any}
                    onChange={e => setRevisitForm({ ...revisitForm, feedback_score: e.target.value ? parseInt(e.target.value) : null })} />
                </Field>
                <div className="col-span-2">
                  <Field label="验收后照片（逗号分隔）">
                    <input className={inputCls} value={(revisitForm.photos_after || []).join(", ")}
                      onChange={e => setRevisitForm({ ...revisitForm, photos_after: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="回访说明">
                    <textarea rows={2} className={inputCls} value={revisitForm.revisit_note || ""}
                      onChange={e => setRevisitForm({ ...revisitForm, revisit_note: e.target.value })} />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="异常说明">
                    <textarea rows={2} className={inputCls} value={revisitForm.exception_note || ""}
                      onChange={e => setRevisitForm({ ...revisitForm, exception_note: e.target.value })} />
                  </Field>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <InfoRow label="回访时间" value={fmtDate(detail.acceptance_revisit?.revisit_time || null)} />
                <InfoRow label="验收结果" value={
                  detail.acceptance_revisit?.result === "pass" ? "通过" :
                  detail.acceptance_revisit?.result === "fail" ? "不通过" :
                  detail.acceptance_revisit?.result === "pending" ? "待处理" : "-"
                } />
                <InfoRow label="租客签字" value={detail.acceptance_revisit?.tenant_signature} />
                <InfoRow label="满意度评分"
                  value={detail.acceptance_revisit?.feedback_score ? `${detail.acceptance_revisit.feedback_score} 分` : "-"} />
                <InfoRow label="验收后照片" value={detail.acceptance_revisit?.photos_after?.join(", ")} span2 />
                <InfoRow label="回访说明" value={detail.acceptance_revisit?.revisit_note} span2 />
                {detail.acceptance_revisit?.exception_note && (
                  <InfoRow label="异常说明" value={detail.acceptance_revisit.exception_note} span2 highlight />
                )}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
            <div className="font-semibold text-gray-900 mb-4">工单信息</div>
            <div className="space-y-3 text-sm">
              <InfoRow label="房间号" value={detail.apartment_no} />
              <InfoRow label="设施类型" value={detail.facility_type} />
              <InfoRow label="设施名称" value={detail.facility_name} />
              <InfoRow label="优先级" value={detail.priority_label} />
              <InfoRow label="数据来源" value={detail.source_label} />
              {detail.import_batch_no && <InfoRow label="导入批次" value={detail.import_batch_no} />}
              {detail.imported_by_name && <InfoRow label="导入人" value={detail.imported_by_name} />}
              <InfoRow label="截止时间" value={fmtDate(detail.deadline)} />
              <InfoRow label="创建时间" value={fmtDate(detail.created_at)} />
              <InfoRow label="租务专员" value={detail.reporter_name} />
              <InfoRow label="维修协调" value={detail.coordinator_name} />
              <InfoRow label="门店经理" value={detail.manager_name} />
              <InfoRow label="当前责任人" value={detail.responsible_name} />
              <InfoRow label="责任角色" value={detail.responsible_role} />
            </div>
          </div>

          {detail.diffs.length > 0 && (
            <div className="bg-white rounded-lg shadow border border-purple-200 p-5">
              <div className="font-semibold text-purple-900 mb-3 flex items-center">
                <span className="w-2 h-2 rounded-full bg-purple-500 mr-2"></span>
                线上记录与导入差异
              </div>
              <div className="text-xs text-purple-700 mb-3">
                导入数据与线上已有记录存在以下字段差异：
              </div>
              <div className="space-y-3">
                {detail.diffs.map((d) => (
                  <div key={d.id} className={`border rounded p-3 ${d.resolved ? "bg-gray-50 border-gray-200" : "bg-purple-50 border-purple-100"}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-sm font-medium text-gray-900">
                        {d.field_label || d.field_name}
                      </div>
                      {d.resolved ? (
                        <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs">已处理</span>
                      ) : (
                        <span className="px-2 py-0.5 bg-purple-200 text-purple-800 rounded text-xs">待处理</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs mb-2">
                      <div>
                        <div className="text-gray-500 mb-1">线上值</div>
                        <div className="px-2 py-1 bg-white rounded border border-gray-200 break-all">
                          {d.online_value || <span className="text-gray-400">（空）</span>}
                        </div>
                      </div>
                      <div>
                        <div className="text-gray-500 mb-1">导入值</div>
                        <div className={`px-2 py-1 bg-white rounded border break-all ${d.resolved ? "border-gray-200" : "border-purple-300 text-purple-900 font-medium"}`}>
                          {d.imported_value || <span className="text-gray-400">（空）</span>}
                        </div>
                      </div>
                    </div>
                    {d.resolved && (
                      <div className="text-xs text-gray-600 mt-2 border-t border-gray-100 pt-2">
                        <div>处理方式：{d.resolution === "keep_online" ? "保留线上值" : "使用导入值"}</div>
                        <div>处理人：{d.resolved_by_name || "-"}</div>
                        {d.resolution_note && <div>备注：{d.resolution_note}</div>}
                      </div>
                    )}
                    {!d.resolved && actions.can_resolve_diff && (
                      <div className="flex space-x-2 mt-2">
                        <button
                          onClick={() => resolveDiff(d.id, "keep_online")}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300"
                        >
                          保留线上值
                        </button>
                        <button
                          onClick={() => resolveDiff(d.id, "use_imported")}
                          className="px-3 py-1 bg-purple-600 text-white rounded text-xs hover:bg-purple-700"
                        >
                          使用导入值
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
            <div className="font-semibold text-gray-900 mb-4">审计轨迹</div>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {detail.audit_trails.map((t) => (
                <div key={t.id} className="flex space-x-3 text-sm">
                  <div className="flex flex-col items-center">
                    <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5"></div>
                    <div className="w-px h-full bg-gray-200"></div>
                  </div>
                  <div className="flex-1 pb-3">
                    <div className="flex items-center space-x-2">
                      <span className="font-medium text-gray-900">{t.user_name || "系统"}</span>
                      <span className="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">
                        {ACTION_LABELS[t.action] || t.action}
                      </span>
                      {t.old_status && t.new_status && (
                        <span className="text-xs text-gray-500">
                          {STATUS_LABELS[t.old_status] || t.old_status} → {STATUS_LABELS[t.new_status] || t.new_status}
                        </span>
                      )}
                    </div>
                    {t.remark && <div className="text-gray-600 mt-1">{t.remark}</div>}
                    <div className="text-xs text-gray-400 mt-1">{fmtDate(t.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

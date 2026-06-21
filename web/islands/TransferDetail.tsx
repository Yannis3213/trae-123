import { useState, useEffect } from "preact/hooks";
import { api, getRoleName, getStatusColor, getOperationName } from "../utils/api.ts";
import Layout from "./Layout.tsx";

interface TransferDetail {
  id: number;
  transfer_no: string;
  prescription_id: number;
  consultation_id: number;
  status: string;
  current_handler_role: string;
  current_handler_name: string | null;
  version: number;
  abnormal_type: string | null;
  abnormal_reason: string | null;
  evidence: string | null;
  supplement_content: string | null;
  original_value: string | null;
  is_overdue: number;
  is_returned: number;
  returned_reason: string | null;
  created_by: number;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  patient_name: string;
  patient_phone: string;
  visit_date: string;
  department: string;
  consultation_doctor: string;
  diagnosis: string;
  symptoms: string | null;
  tongue: string | null;
  pulse: string | null;
  prescription_no: string;
  prescription_date: string;
  prescription_doctor: string;
  herbs: string;
  dosage: string;
  frequency: string;
  notes: string | null;
  has_abnormal: number;
  prescription_abnormal_reason: string | null;
}

interface Version {
  id: number;
  transfer_order_id: number;
  version: number;
  status: string;
  handler_role: string;
  handler_id: number;
  handler_name: string | null;
  operation: string;
  remark: string | null;
  abnormal_reason: string | null;
  evidence: string | null;
  supplement_content: string | null;
  created_at: string;
}

interface AuditTrail {
  id: number;
  transfer_order_id: number;
  operation_type: string;
  operator_id: number;
  operator_name: string | null;
  operator_role: string;
  operator_role_display: string;
  operation_type_display: string;
  old_status: string | null;
  new_status: string | null;
  remark: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export default function TransferDetail({ id }: { id: number }) {
  const [transfer, setTransfer] = useState<TransferDetail | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [auditTrails, setAuditTrails] = useState<AuditTrail[]>([]);
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"info" | "versions" | "audit">("info");
  const [showSupplementModal, setShowSupplementModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [formData, setFormData] = useState({
    abnormal_reason: "",
    evidence: "",
    supplement_content: "",
    remark: "",
    returned_reason: "",
  });

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadData();
  }, [id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [transferResp, versionsResp, auditResp] = await Promise.all([
        api.getTransfer(id),
        api.getTransferVersions(id),
        api.getTransferAuditTrails(id),
      ]);

      if (transferResp.success && transferResp.data) {
        setTransfer(transferResp.data as TransferDetail);
        setFormData((prev) => ({
          ...prev,
          abnormal_reason: (transferResp.data as TransferDetail).abnormal_reason || "",
          evidence: (transferResp.data as TransferDetail).evidence || "",
          supplement_content: (transferResp.data as TransferDetail).supplement_content || "",
        }));
      }
      if (versionsResp.success && versionsResp.data) {
        setVersions(versionsResp.data as Version[]);
      }
      if (auditResp.success && auditResp.data) {
        setAuditTrails(auditResp.data as AuditTrail[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleAccept = async () => {
    try {
      const resp = await api.acceptTransfer(id);
      if (resp.success) {
        const data = resp.data as { current_handler_role?: string } | undefined;
        const nextRole = data?.current_handler_role;
        const nextRoleName = nextRole ? getRoleName(nextRole) : "下一环节";
        showMessage("success", `接单成功，已流转至${nextRoleName}`);
        loadData();
      } else {
        showMessage("error", resp.error || "操作失败");
      }
    } catch (err) {
      showMessage("error", err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleSupplement = async () => {
    try {
      const resp = await api.supplementTransfer(id, {
        abnormal_reason: formData.abnormal_reason || undefined,
        evidence: formData.evidence || undefined,
        supplement_content: formData.supplement_content || undefined,
        remark: formData.remark || undefined,
      });
      if (resp.success) {
        showMessage("success", "补正成功，已提交审核主管");
        setShowSupplementModal(false);
        loadData();
      } else {
        showMessage("error", resp.error || "操作失败");
      }
    } catch (err) {
      showMessage("error", err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleHandle = async () => {
    try {
      const resp = await api.handleTransfer(id, {
        remark: formData.remark || undefined,
      });
      if (resp.success) {
        showMessage("success", "办理成功，已提交复核负责人");
        loadData();
      } else {
        showMessage("error", resp.error || "操作失败");
      }
    } catch (err) {
      showMessage("error", err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleReturn = async () => {
    try {
      const resp = await api.returnTransfer(id, {
        returned_reason: formData.returned_reason || undefined,
        remark: formData.remark || undefined,
      });
      if (resp.success) {
        showMessage("success", "已退回补正");
        setShowReturnModal(false);
        loadData();
      } else {
        showMessage("error", resp.error || "操作失败");
      }
    } catch (err) {
      showMessage("error", err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleArchive = async () => {
    try {
      const resp = await api.archiveTransfer(id, {
        remark: formData.remark || undefined,
      });
      if (resp.success) {
        showMessage("success", "归档成功，处方流转单已验收通过");
        setShowArchiveModal(false);
        loadData();
      } else {
        showMessage("error", resp.error || "操作失败");
      }
    } catch (err) {
      showMessage("error", err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleMarkOverdue = async () => {
    try {
      const resp = await api.markTransferOverdue(id);
      if (resp.success) {
        showMessage("success", "已标记为逾期");
        loadData();
      } else {
        showMessage("error", resp.error || "操作失败");
      }
    } catch (err) {
      showMessage("error", err instanceof Error ? err.message : "操作失败");
    }
  };

  const canAccept = () => {
    if (!transfer || !user) return false;
    return (
      transfer.status === "待接单" &&
      transfer.current_handler_role === user.role
    );
  };

  const canSupplement = () => {
    if (!transfer || !user) return false;
    return (
      (transfer.status === "已接单" || transfer.is_returned === 1) &&
      transfer.current_handler_role === "registrar" &&
      user.role === "registrar"
    );
  };

  const canHandle = () => {
    if (!transfer || !user) return false;
    return (
      transfer.status === "已接单" &&
      transfer.current_handler_role === "auditor" &&
      user.role === "auditor"
    );
  };

  const canReturn = () => {
    if (!transfer || !user) return false;
    return (
      transfer.status === "已接单" &&
      ((transfer.current_handler_role === "auditor" && user.role === "auditor") ||
       (transfer.current_handler_role === "reviewer" && user.role === "reviewer"))
    );
  };

  const canArchive = () => {
    if (!transfer || !user) return false;
    return (
      transfer.status === "已接单" &&
      transfer.current_handler_role === "reviewer" &&
      user.role === "reviewer"
    );
  };

  if (loading) {
    return (
      <Layout activeTab="transfers">
        <div class="flex items-center justify-center h-64">
          <div class="text-gray-500">加载中...</div>
        </div>
      </Layout>
    );
  }

  if (!transfer) {
    return (
      <Layout activeTab="transfers">
        <div class="text-center py-12">
          <div class="text-gray-500">处方流转单不存在</div>
          <a href="/transfers" class="text-blue-600 hover:text-blue-800">
            返回列表
          </a>
        </div>
      </Layout>
    );
  }

  return (
    <Layout activeTab="transfers">
      <div class="mb-6">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-4">
            <a href="/transfers" class="text-gray-400 hover:text-gray-600">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            </a>
            <div>
              <h1 class="text-2xl font-bold text-gray-800">处方流转单详情</h1>
              <p class="text-gray-500">{transfer.transfer_no}</p>
            </div>
          </div>
          <span class={`inline-flex px-3 py-1.5 rounded-full text-sm font-medium ${getStatusColor(transfer.status)}`}>
            {transfer.status}
          </span>
        </div>
      </div>

      {message && (
        <div
          class={`mb-4 p-4 rounded-lg ${
            message.type === "success"
              ? "bg-green-50 border border-green-200 text-green-700"
              : "bg-red-50 border border-red-200 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <div class="grid lg:grid-cols-3 gap-6 mb-6">
        <div class="lg:col-span-2 space-y-6">
          <div class="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
            <button
              onClick={() => setActiveTab("info")}
              class={`px-4 py-2 rounded-md text-sm font-medium transition ${
                activeTab === "info"
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-600 hover:text-gray-800"
              }`}
            >
              基本信息
            </button>
            <button
              onClick={() => setActiveTab("versions")}
              class={`px-4 py-2 rounded-md text-sm font-medium transition ${
                activeTab === "versions"
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-600 hover:text-gray-800"
              }`}
            >
              版本历史 ({versions.length})
            </button>
            <button
              onClick={() => setActiveTab("audit")}
              class={`px-4 py-2 rounded-md text-sm font-medium transition ${
                activeTab === "audit"
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-600 hover:text-gray-800"
              }`}
            >
              审计轨迹 ({auditTrails.length})
            </button>
          </div>

          {activeTab === "info" && (
            <>
              <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h2 class="text-lg font-semibold text-gray-800 mb-4">问诊档案</h2>
                <div class="grid md:grid-cols-2 gap-4">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">患者姓名</label>
                    <p class="text-gray-800 font-medium">{transfer.patient_name}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">联系电话</label>
                    <p class="text-gray-800">{transfer.patient_phone}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">问诊日期</label>
                    <p class="text-gray-800">{transfer.visit_date}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">科室</label>
                    <p class="text-gray-800">{transfer.department}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">接诊医生</label>
                    <p class="text-gray-800">{transfer.consultation_doctor}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">诊断</label>
                    <p class="text-gray-800">{transfer.diagnosis}</p>
                  </div>
                  <div class="md:col-span-2">
                    <label class="block text-sm text-gray-500 mb-1">症状</label>
                    <p class="text-gray-800">{transfer.symptoms || "-"}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">舌诊</label>
                    <p class="text-gray-800">{transfer.tongue || "-"}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">脉诊</label>
                    <p class="text-gray-800">{transfer.pulse || "-"}</p>
                  </div>
                </div>
              </div>

              <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h2 class="text-lg font-semibold text-gray-800 mb-4">处方信息</h2>
                <div class="grid md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">处方编号</label>
                    <p class="text-gray-800 font-medium">{transfer.prescription_no}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">开具日期</label>
                    <p class="text-gray-800">{transfer.prescription_date}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">处方医生</label>
                    <p class="text-gray-800">{transfer.prescription_doctor}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">医嘱</label>
                    <p class="text-gray-800">{transfer.notes || "-"}</p>
                  </div>
                </div>
                <div class="space-y-3">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">药材组成</label>
                    <p class="text-gray-800 bg-gray-50 p-3 rounded-lg whitespace-pre-line">{transfer.herbs}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">剂量</label>
                    <p class="text-gray-800">{transfer.dosage}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">用法</label>
                    <p class="text-gray-800">{transfer.frequency}</p>
                  </div>
                </div>
                {transfer.has_abnormal && (
                  <div class="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p class="text-sm text-yellow-800">
                      <span class="font-medium">处方异常：</span>
                      {transfer.prescription_abnormal_reason}
                    </p>
                  </div>
                )}
              </div>

              <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <div class="flex items-center justify-between mb-4">
                  <h2 class="text-lg font-semibold text-gray-800">处方流转单信息</h2>
                  <div class="flex gap-2">
                    {transfer.is_overdue ? (
                      <span class="inline-flex items-center px-2.5 py-1 rounded text-xs font-medium bg-red-100 text-red-800">
                        逾期
                      </span>
                    ) : null}
                    {transfer.is_returned ? (
                      <span class="inline-flex items-center px-2.5 py-1 rounded text-xs font-medium bg-orange-100 text-orange-800">
                        退回
                      </span>
                    ) : null}
                    {transfer.abnormal_type ? (
                      <span class="inline-flex items-center px-2.5 py-1 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                        {transfer.abnormal_type}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div class="grid md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">流转单号</label>
                    <p class="text-gray-800 font-medium">{transfer.transfer_no}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">版本</label>
                    <p class="text-gray-800">v{transfer.version}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">创建人</label>
                    <p class="text-gray-800">{transfer.created_by_name || "-"}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">创建时间</label>
                    <p class="text-gray-800">{new Date(transfer.created_at).toLocaleString()}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">当前处理角色</label>
                    <p class="text-gray-800">{getRoleName(transfer.current_handler_role)}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">当前处理人</label>
                    <p class="text-gray-800">{transfer.current_handler_name || "待接单"}</p>
                  </div>
                </div>

                {transfer.original_value && (
                  <div class="mb-4">
                    <label class="block text-sm text-gray-500 mb-1">原记录</label>
                    <div class="bg-gray-100 p-4 rounded-lg border border-gray-200">
                      <p class="text-gray-700">{transfer.original_value}</p>
                    </div>
                  </div>
                )}

                {transfer.supplement_content && (
                  <div class="mb-4">
                    <label class="block text-sm text-gray-500 mb-1">补录记录</label>
                    <div class="bg-blue-50 p-4 rounded-lg border border-blue-200">
                      <p class="text-gray-700">{transfer.supplement_content}</p>
                    </div>
                  </div>
                )}

                {transfer.abnormal_reason && (
                  <div class="mb-4">
                    <label class="block text-sm text-gray-500 mb-1">异常原因</label>
                    <div class="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
                      <p class="text-gray-700">{transfer.abnormal_reason}</p>
                    </div>
                  </div>
                )}

                {transfer.evidence && (
                  <div class="mb-4">
                    <label class="block text-sm text-gray-500 mb-1">证据</label>
                    <div class="bg-gray-50 p-4 rounded-lg border border-gray-200">
                      <p class="text-gray-700">{transfer.evidence}</p>
                    </div>
                  </div>
                )}

                {transfer.returned_reason && (
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">退回原因</label>
                    <div class="bg-orange-50 p-4 rounded-lg border border-orange-200">
                      <p class="text-gray-700">{transfer.returned_reason}</p>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "versions" && (
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 class="text-lg font-semibold text-gray-800 mb-4">版本历史</h2>
              <div class="space-y-4">
                {versions.map((version) => (
                  <div
                    key={version.id}
                    class="border border-gray-200 rounded-lg p-4"
                  >
                    <div class="flex items-center justify-between mb-3">
                      <div class="flex items-center gap-3">
                        <span class="inline-flex items-center justify-center w-8 h-8 bg-blue-100 text-blue-700 rounded-full text-sm font-bold">
                          v{version.version}
                        </span>
                        <div>
                          <p class="font-medium text-gray-800">
                            {getOperationName(version.operation)} - {version.status}
                          </p>
                          <p class="text-sm text-gray-500">
                            {version.handler_name || getRoleName(version.handler_role)} · {new Date(version.created_at).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                    {version.remark && (
                      <div class="mb-2">
                        <span class="text-sm text-gray-500">备注：</span>
                        <span class="text-sm text-gray-700">{version.remark}</span>
                      </div>
                    )}
                    {version.abnormal_reason && (
                      <div class="mb-2">
                        <span class="text-sm text-gray-500">异常原因：</span>
                        <span class="text-sm text-yellow-700">{version.abnormal_reason}</span>
                      </div>
                    )}
                    {version.supplement_content && (
                      <div>
                        <span class="text-sm text-gray-500">补录内容：</span>
                        <span class="text-sm text-blue-700">{version.supplement_content}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "audit" && (
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 class="text-lg font-semibold text-gray-800 mb-4">审计轨迹</h2>
              <div class="space-y-4">
                {auditTrails.map((trail) => (
                  <div
                    key={trail.id}
                    class="flex gap-4 pb-4 border-b border-gray-100 last:border-0"
                  >
                    <div class="flex-shrink-0">
                      <div class="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                        <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                      </div>
                    </div>
                    <div class="flex-1">
                      <div class="flex items-center gap-2 mb-1">
                        <span class="font-medium text-gray-800">
                          {trail.operator_name || trail.operator_role_display}
                        </span>
                        <span class="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                          {trail.operator_role_display}
                        </span>
                        <span class="text-xs text-gray-500">
                          {trail.operation_type_display}
                        </span>
                      </div>
                      {trail.old_status && trail.new_status && (
                        <div class="flex items-center gap-2 text-sm mb-1">
                          <span class={`px-2 py-0.5 rounded text-xs ${getStatusColor(trail.old_status)}`}>
                            {trail.old_status}
                          </span>
                          <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                          </svg>
                          <span class={`px-2 py-0.5 rounded text-xs ${getStatusColor(trail.new_status)}`}>
                            {trail.new_status}
                          </span>
                        </div>
                      )}
                      {trail.remark && (
                        <p class="text-sm text-gray-600 mb-1">{trail.remark}</p>
                      )}
                      <p class="text-xs text-gray-400">
                        {new Date(trail.created_at).toLocaleString()}
                        {trail.ip_address && ` · IP: ${trail.ip_address}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div class="space-y-6">
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 sticky top-6">
            <h2 class="text-lg font-semibold text-gray-800 mb-4">操作</h2>
            <div class="space-y-3">
              {canAccept() && (
                <button
                  onClick={handleAccept}
                  class="w-full px-4 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition"
                >
                  接单
                </button>
              )}
              {canSupplement() && (
                <button
                  onClick={() => setShowSupplementModal(true)}
                  class="w-full px-4 py-3 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
                >
                  补正材料
                </button>
              )}
              {canHandle() && (
                <button
                  onClick={handleHandle}
                  class="w-full px-4 py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition"
                >
                  办理并提交复核
                </button>
              )}
              {canReturn() && (
                <button
                  onClick={() => setShowReturnModal(true)}
                  class="w-full px-4 py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition"
                >
                  退回补正
                </button>
              )}
              {canArchive() && (
                <button
                  onClick={() => setShowArchiveModal(true)}
                  class="w-full px-4 py-3 bg-green-700 text-white rounded-lg font-medium hover:bg-green-800 transition"
                >
                  归档（验收通过）
                </button>
              )}
              {!transfer.is_overdue && (
                <button
                  onClick={handleMarkOverdue}
                  class="w-full px-4 py-3 bg-gray-200 text-gray-700 rounded-lg font-medium hover:bg-gray-300 transition"
                >
                  标记逾期
                </button>
              )}
              {!canAccept() && !canSupplement() && !canHandle() && !canReturn() && !canArchive() && (
                <div class="text-center text-gray-500 py-4">
                  暂无可操作项
                </div>
              )}
            </div>

            <div class="mt-6 pt-6 border-t border-gray-100">
              <h3 class="text-sm font-medium text-gray-700 mb-3">状态流转图</h3>
              <div class="flex items-center justify-between">
                <div class="flex flex-col items-center">
                  <div class={`w-10 h-10 rounded-full flex items-center justify-center ${
                    transfer.status === "待接单" ? "bg-yellow-500 text-white" :
                    ["已接单", "验收通过"].includes(transfer.status) ? "bg-green-500 text-white" : "bg-gray-200 text-gray-500"
                  }`}>
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <span class="text-xs text-gray-600 mt-2">待接单</span>
                </div>
                <svg class={`w-8 h-8 ${
                  ["已接单", "验收通过"].includes(transfer.status) ? "text-green-500" : "text-gray-300"
                }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
                <div class="flex flex-col items-center">
                  <div class={`w-10 h-10 rounded-full flex items-center justify-center ${
                    transfer.status === "已接单" ? "bg-blue-500 text-white" :
                    transfer.status === "验收通过" ? "bg-green-500 text-white" : "bg-gray-200 text-gray-500"
                  }`}>
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <span class="text-xs text-gray-600 mt-2">已接单</span>
                </div>
                <svg class={`w-8 h-8 ${
                  transfer.status === "验收通过" ? "text-green-500" : "text-gray-300"
                }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
                <div class="flex flex-col items-center">
                  <div class={`w-10 h-10 rounded-full flex items-center justify-center ${
                    transfer.status === "验收通过" ? "bg-green-600 text-white" : "bg-gray-200 text-gray-500"
                  }`}>
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span class="text-xs text-gray-600 mt-2">验收通过</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showSupplementModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">补正材料</h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">异常原因</label>
                <textarea
                  value={formData.abnormal_reason}
                  onChange={(e) => setFormData({ ...formData, abnormal_reason: (e.target as HTMLTextAreaElement).value })}
                  rows={3}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">证据</label>
                <textarea
                  value={formData.evidence}
                  onChange={(e) => setFormData({ ...formData, evidence: (e.target as HTMLTextAreaElement).value })}
                  rows={3}
                  placeholder="描述证据来源，如扫描件页码、照片编号等"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">补录内容</label>
                <textarea
                  value={formData.supplement_content}
                  onChange={(e) => setFormData({ ...formData, supplement_content: (e.target as HTMLTextAreaElement).value })}
                  rows={3}
                  placeholder="请输入补录的正确信息"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">备注</label>
                <textarea
                  value={formData.remark}
                  onChange={(e) => setFormData({ ...formData, remark: (e.target as HTMLTextAreaElement).value })}
                  rows={2}
                  placeholder="可选"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>
            </div>
            <div class="flex gap-3 mt-6">
              <button
                onClick={() => setShowSupplementModal(false)}
                class="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
              >
                取消
              </button>
              <button
                onClick={handleSupplement}
                class="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition"
              >
                确认补正
              </button>
            </div>
          </div>
        </div>
      )}

      {showReturnModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-xl p-6 w-full max-w-md mx-4">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">退回补正</h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">退回原因</label>
                <textarea
                  value={formData.returned_reason}
                  onChange={(e) => setFormData({ ...formData, returned_reason: (e.target as HTMLTextAreaElement).value })}
                  rows={4}
                  placeholder="请说明退回原因"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none resize-none"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">备注</label>
                <textarea
                  value={formData.remark}
                  onChange={(e) => setFormData({ ...formData, remark: (e.target as HTMLTextAreaElement).value })}
                  rows={2}
                  placeholder="可选"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none resize-none"
                />
              </div>
            </div>
            <div class="flex gap-3 mt-6">
              <button
                onClick={() => setShowReturnModal(false)}
                class="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
              >
                取消
              </button>
              <button
                onClick={handleReturn}
                class="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition"
              >
                确认退回
              </button>
            </div>
          </div>
        </div>
      )}

      {showArchiveModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-xl p-6 w-full max-w-md mx-4">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">确认归档</h3>
            <p class="text-gray-600 mb-4">归档后处方流转单将变为「验收通过」状态，此操作不可撤销。</p>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">归档备注</label>
                <textarea
                  value={formData.remark}
                  onChange={(e) => setFormData({ ...formData, remark: (e.target as HTMLTextAreaElement).value })}
                  rows={3}
                  placeholder="请输入归档备注（可选）"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none resize-none"
                />
              </div>
            </div>
            <div class="flex gap-3 mt-6">
              <button
                onClick={() => setShowArchiveModal(false)}
                class="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
              >
                取消
              </button>
              <button
                onClick={handleArchive}
                class="flex-1 px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-800 transition"
              >
                确认归档
              </button>
            </div>
          </div>
        </div>
      )}

      {transfer.status === "验收通过" && (
        <div class="fixed bottom-6 right-6">
          <a
            href="/transfers"
            class="inline-flex items-center gap-2 px-5 py-3 bg-green-600 text-white rounded-full shadow-lg hover:bg-green-700 transition font-medium"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
            返回列表
          </a>
        </div>
      )}
    </Layout>
  );
}

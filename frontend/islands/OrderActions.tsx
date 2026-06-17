import { useState } from "preact/hooks";
import { apiRequest } from "../utils/api.ts";
import { ReplenishmentOrder, AuditTrailRequest, OrderStatus, ROLE_LABELS } from "../utils/types.ts";

interface OrderActionsProps {
  order: ReplenishmentOrder;
  userRole: string;
  userId: number;
  onSuccess: () => void;
}

interface ActionDef {
  key: string;
  label: string;
  color: string;
  allowedRoles: string[];
  allowedStatuses: string[];
  requireOwner: boolean;
}

const ACTION_DEFS: ActionDef[] = [
  { key: "submit", label: "提交审核", color: "bg-blue-600 hover:bg-blue-700", allowedRoles: ["clerk"], allowedStatuses: ["draft"], requireOwner: true },
  { key: "correct", label: "补正", color: "bg-yellow-600 hover:bg-yellow-700", allowedRoles: ["clerk"], allowedStatuses: ["returned"], requireOwner: true },
  { key: "return", label: "退回补正", color: "bg-orange-600 hover:bg-orange-700", allowedRoles: ["supervisor"], allowedStatuses: ["submitted", "corrected"], requireOwner: false },
  { key: "approve", label: "审核通过", color: "bg-green-600 hover:bg-green-700", allowedRoles: ["supervisor"], allowedStatuses: ["submitted", "corrected"], requireOwner: false },
  { key: "review", label: "复核通过", color: "bg-purple-600 hover:bg-purple-700", allowedRoles: ["reviewer"], allowedStatuses: ["approved"], requireOwner: false },
  { key: "archive", label: "归档", color: "bg-gray-600 hover:bg-gray-700", allowedRoles: ["reviewer"], allowedStatuses: ["reviewed"], requireOwner: false },
];

export default function OrderActions({ order, userRole, userId, onSuccess }: OrderActionsProps) {
  const [showModal, setShowModal] = useState(false);
  const [actionType, setActionType] = useState<string>("");
  const [evidence, setEvidence] = useState("");
  const [exceptionReason, setExceptionReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isOwner = order.created_by === userId;

  const getActionState = (def: ActionDef) => {
    const roleOk = def.allowedRoles.includes(userRole);
    const statusOk = def.allowedStatuses.includes(order.status);
    const ownerOk = !def.requireOwner || isOwner;
    if (roleOk && statusOk && ownerOk) return "enabled" as const;
    if (!roleOk) return "role_denied" as const;
    if (!statusOk) return "status_denied" as const;
    return "owner_denied" as const;
  };

  const enabledActions = ACTION_DEFS.filter((d) => getActionState(d) === "enabled");
  const deniedHints: { label: string; reason: string }[] = [];

  for (const def of ACTION_DEFS) {
    const state = getActionState(def);
    if (state === "role_denied") {
      deniedHints.push({
        label: def.label,
        reason: `需要${def.allowedRoles.map((r) => ROLE_LABELS[r]).join("/")}角色`,
      });
    } else if (state === "owner_denied") {
      deniedHints.push({
        label: def.label,
        reason: "只能操作自己创建的补货计划单",
      });
    } else if (state === "status_denied") {
      deniedHints.push({
        label: def.label,
        reason: `当前状态不支持，需要 ${def.allowedStatuses.join("/")} 状态`,
      });
    }
  }

  const openModal = (type: string) => {
    setActionType(type);
    setEvidence("");
    setExceptionReason("");
    setRemarks("");
    setError("");
    setShowModal(true);
  };

  const handleAction = async () => {
    if (actionType === "return" && !exceptionReason.trim()) {
      setError("退回操作必须填写异常原因");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const auditReq: AuditTrailRequest = {
        operation_type: actionType,
        evidence: evidence.trim() || undefined,
        exception_reason: exceptionReason.trim() || undefined,
        remarks: remarks.trim() || undefined,
      };

      let endpoint = "";

      switch (actionType) {
        case "submit":
          endpoint = `/replenishment-orders/${order.id}/submit`;
          break;
        case "return":
          endpoint = `/replenishment-orders/${order.id}/return`;
          break;
        case "approve":
          endpoint = `/replenishment-orders/${order.id}/approve`;
          break;
        case "review":
          endpoint = `/replenishment-orders/${order.id}/review`;
          break;
        case "archive":
          endpoint = `/replenishment-orders/${order.id}/archive`;
          break;
      }

      const response = await apiRequest<ReplenishmentOrder>(endpoint, {
        method: "PUT",
        body: JSON.stringify(auditReq),
      });

      if (response.code === 0) {
        setShowModal(false);
        onSuccess();
      } else {
        setError(response.message || "操作失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const handleCorrect = () => {
    window.location.href = `/orders/${order.id}/correct`;
  };

  return (
    <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
      <h3 class="text-lg font-semibold text-gray-900 mb-4">
        ⚙️ 操作区域
        <span class="ml-3 text-sm font-normal text-gray-500">
          当前角色：{ROLE_LABELS[userRole] || userRole}
          {!isOwner && <span class="ml-2 text-orange-600">(非创建人)</span>}
        </span>
      </h3>

      {enabledActions.length > 0 ? (
        <div class="flex flex-wrap gap-3">
          {enabledActions.map((def) =>
            def.key === "correct" ? (
              <button
                key={def.key}
                onClick={handleCorrect}
                class={`px-4 py-2 ${def.color} text-white font-medium rounded-lg transition`}
              >
                {def.label}
              </button>
            ) : (
              <button
                key={def.key}
                onClick={() => openModal(def.key)}
                class={`px-4 py-2 ${def.color} text-white font-medium rounded-lg transition`}
              >
                {def.label}
              </button>
            )
          )}
        </div>
      ) : (
        <p class="text-gray-500 text-sm">当前状态下无可执行的操作</p>
      )}

      {deniedHints.length > 0 && (
        <div class="mt-4 border-t border-gray-100 pt-4">
          <p class="text-xs font-medium text-gray-400 mb-2">权限说明</p>
          <div class="space-y-1">
            {deniedHints.map((h) => (
              <p class="text-xs text-gray-400">
                <span class="text-gray-500">{h.label}</span>：{h.reason}
              </p>
            ))}
          </div>
        </div>
      )}

      {showModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
            <h3 class="text-xl font-bold text-gray-900 mb-4">
              {ACTION_DEFS.find((d) => d.key === actionType)?.label || actionType}
            </h3>

            {error && (
              <div class="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  证据（可选）
                </label>
                <textarea
                  value={evidence}
                  onInput={(e) => setEvidence((e.target as HTMLTextAreaElement).value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  rows={2}
                  placeholder="请输入相关证据描述"
                />
              </div>

              {actionType === "return" && (
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    异常原因 <span class="text-red-500">*</span>
                  </label>
                  <textarea
                    value={exceptionReason}
                    onInput={(e) => setExceptionReason((e.target as HTMLTextAreaElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    rows={3}
                    placeholder="请详细描述异常原因"
                    required
                  />
                </div>
              )}

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  备注（可选）
                </label>
                <textarea
                  value={remarks}
                  onInput={(e) => setRemarks((e.target as HTMLTextAreaElement).value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  rows={2}
                  placeholder="请输入备注信息"
                />
              </div>
            </div>

            <div class="flex gap-3 mt-6">
              <button
                onClick={() => setShowModal(false)}
                class="flex-1 py-2 px-4 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
              >
                取消
              </button>
              <button
                onClick={handleAction}
                disabled={loading}
                class="flex-1 py-2 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition disabled:opacity-50"
              >
                {loading ? "处理中..." : "确认"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

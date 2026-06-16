import { useState } from "preact/hooks";
import { apiRequest } from "../utils/api.ts";
import { ReplenishmentOrder, AuditTrailRequest, OrderStatus, CreateOrderRequest } from "../utils/types.ts";

interface OrderActionsProps {
  order: ReplenishmentOrder;
  userRole: string;
  onSuccess: () => void;
}

export default function OrderActions({ order, userRole, onSuccess }: OrderActionsProps) {
  const [showModal, setShowModal] = useState(false);
  const [actionType, setActionType] = useState<string>("");
  const [evidence, setEvidence] = useState("");
  const [exceptionReason, setExceptionReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canSubmit = () => {
    if (userRole !== "clerk") return false;
    return ["draft", "corrected", "returned"].includes(order.status);
  };

  const canReturn = () => {
    if (userRole !== "supervisor") return false;
    return ["submitted", "corrected"].includes(order.status);
  };

  const canApprove = () => {
    if (userRole !== "supervisor") return false;
    return ["submitted", "corrected"].includes(order.status);
  };

  const canReview = () => {
    if (userRole !== "reviewer") return false;
    return order.status === "approved";
  };

  const canArchive = () => {
    if (userRole !== "reviewer") return false;
    return order.status === "reviewed";
  };

  const canCorrect = () => {
    if (userRole !== "clerk") return false;
    return order.status === "returned";
  };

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
      let method = "PUT";
      let body: unknown = auditReq;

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
        method,
        body: JSON.stringify(body),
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

  const getActionLabel = (type: string) => {
    const labels: Record<string, string> = {
      submit: "提交审核",
      return: "退回补正",
      approve: "审核通过",
      review: "复核通过",
      archive: "归档",
    };
    return labels[type] || type;
  };

  return (
    <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
      <h3 class="text-lg font-semibold text-gray-900 mb-4">⚙️ 操作区域</h3>
      
      <div class="flex flex-wrap gap-3">
        {canSubmit() && (
          <button
            onClick={() => openModal("submit")}
            class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition"
          >
            提交审核
          </button>
        )}
        {canReturn() && (
          <button
            onClick={() => openModal("return")}
            class="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-medium rounded-lg transition"
          >
            退回补正
          </button>
        )}
        {canApprove() && (
          <button
            onClick={() => openModal("approve")}
            class="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition"
          >
            审核通过
          </button>
        )}
        {canReview() && (
          <button
            onClick={() => openModal("review")}
            class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition"
          >
            复核通过
          </button>
        )}
        {canArchive() && (
          <button
            onClick={() => openModal("archive")}
            class="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white font-medium rounded-lg transition"
          >
            归档
          </button>
        )}
        {canCorrect() && (
          <button
            onClick={handleCorrect}
            class="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white font-medium rounded-lg transition"
          >
            补正
          </button>
        )}

        {!canSubmit() && !canReturn() && !canApprove() && !canReview() && !canArchive() && !canCorrect() && (
          <p class="text-gray-500 text-sm">当前状态下无可执行的操作</p>
        )}
      </div>

      {showModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
            <h3 class="text-xl font-bold text-gray-900 mb-4">
              {getActionLabel(actionType)}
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
                {loading ? "处理中..." : `确认${getActionLabel(actionType)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

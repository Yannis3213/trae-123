import { useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { receivablesApi, auditApi } from "~/lib/api";
import { useAuthStore } from "~/lib/store";
import { STATUS_DISPLAY, ROLE_DISPLAY, ReceivableStatus, UserRole } from "~/lib/types";
import { useState, useEffect } from "react";

export default function ReceivableDetail() {
  const { id } = useParams({ from: "/receivables/$id" });
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isClient, setIsClient] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [targetStatus, setTargetStatus] = useState<ReceivableStatus | null>(null);
  const [remark, setRemark] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !user) {
      navigate({ to: "/login" });
    }
  }, [user, isClient, navigate]);

  const { data: receivable, isLoading } = useQuery({
    queryKey: ["receivable", id],
    queryFn: () => receivablesApi.get(id),
    enabled: isClient && !!user && !!id,
  });

  const { data: auditTrail } = useQuery({
    queryKey: ["auditTrail", id],
    queryFn: () => auditApi.getTrail(id, { page_size: 50 }),
    enabled: isClient && !!user && !!id,
  });

  const statusMutation = useMutation({
    mutationFn: (data: {
      id: string;
      status: ReceivableStatus;
      remark?: string;
      correction_reason?: string;
    }) => receivablesApi.updateStatus(data.id, {
      status: data.status,
      remark: data.remark,
      correction_reason: data.correction_reason,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receivable", id] });
      queryClient.invalidateQueries({ queryKey: ["auditTrail", id] });
      queryClient.invalidateQueries({ queryKey: ["receivables"] });
      queryClient.invalidateQueries({ queryKey: ["statistics"] });
      setShowStatusModal(false);
      setRemark("");
      setCorrectionReason("");
    },
  });

  const getStatusBadgeClass = (s: string) => {
    switch (s) {
      case "pending_correction":
        return "badge badge-pending";
      case "under_review":
        return "badge badge-review";
      case "completed":
        return "badge badge-completed";
      default:
        return "badge";
    }
  };

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat("zh-CN", {
      style: "currency",
      currency: "CNY",
    }).format(amount);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const userRole = user?.role as UserRole;

  const getAvailableActions = (currentStatus: ReceivableStatus) => {
    const actions: { status: ReceivableStatus; label: string; type: string }[] = [];

    if (userRole === UserRole.Registrar && currentStatus === ReceivableStatus.PendingCorrection) {
      actions.push({ status: ReceivableStatus.UnderReview, label: "提交审核", type: "primary" });
    }

    if (userRole === UserRole.Auditor && currentStatus === ReceivableStatus.UnderReview) {
      actions.push({ status: ReceivableStatus.PendingCorrection, label: "退回补正", type: "warning" });
      actions.push({ status: ReceivableStatus.Completed, label: "提交复核", type: "success" });
    }

    if (userRole === UserRole.Reviewer && currentStatus === ReceivableStatus.UnderReview) {
      actions.push({ status: ReceivableStatus.Completed, label: "办结归档", type: "success" });
    }

    if (userRole === UserRole.Auditor && currentStatus === ReceivableStatus.PendingCorrection) {
      actions.push({ status: ReceivableStatus.UnderReview, label: "重新提交", type: "primary" });
    }

    return actions;
  };

  const handleStatusChange = (status: ReceivableStatus) => {
    setTargetStatus(status);
    setShowStatusModal(true);
  };

  const confirmStatusChange = () => {
    if (!targetStatus) return;
    statusMutation.mutate({
      id,
      status: targetStatus,
      remark: remark || undefined,
      correction_reason: targetStatus === "pending_correction" ? correctionReason : undefined,
    });
  };

  if (!isClient || !user) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="text-center py-12 text-gray-400">加载中...</div>
    );
  }

  if (!receivable) {
    return (
      <div className="text-center py-12 text-gray-400">未找到该应收确权单</div>
    );
  }

  const actions = getAvailableActions(receivable.status);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            className="text-gray-500 hover:text-gray-700"
            onClick={() => navigate({ to: "/receivables" })}
          >
            ← 返回列表
          </button>
          <h1 className="text-2xl font-bold text-gray-800">
            {receivable.receivable_no}
          </h1>
          <span className={getStatusBadgeClass(receivable.status)}>
            {STATUS_DISPLAY[receivable.status]}
          </span>
        </div>

        <div className="flex space-x-2">
          {actions.map((action) => (
            <button
              key={action.status}
              className={`btn ${
                action.type === "primary"
                  ? "btn-primary"
                  : action.type === "success"
                  ? "btn-success"
                  : "btn-warning"
              }`}
              onClick={() => handleStatusChange(action.status)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {receivable.correction_reason && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="text-sm font-medium text-yellow-800">补正原因：</div>
          <div className="text-yellow-700 mt-1">
            {receivable.correction_reason}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-700 mb-4">基本信息</h2>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-500">客户名称</span>
              <span className="text-gray-700">{receivable.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">客户编号</span>
              <span className="text-gray-700">{receivable.customer_id || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">金额</span>
              <span className="text-gray-700 font-medium">
                {formatAmount(receivable.amount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">币种</span>
              <span className="text-gray-700">{receivable.currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">到期日期</span>
              <span className="text-gray-700">{receivable.due_date}</span>
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-700 mb-4">业务信息</h2>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-500">合同编号</span>
              <span className="text-gray-700">{receivable.contract_no || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">发票编号</span>
              <span className="text-gray-700">{receivable.invoice_no || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">应收类型</span>
              <span className="text-gray-700">{receivable.receivable_type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">业务部门</span>
              <span className="text-gray-700">{receivable.business_unit}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">当前处理人</span>
              <span className="text-gray-700">{receivable.current_handler}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">版本与时间</h2>
        <div className="grid grid-cols-4 gap-4">
          <div>
            <div className="text-gray-500 text-sm">版本号</div>
            <div className="text-gray-700 font-medium mt-1">v{receivable.version}</div>
          </div>
          <div>
            <div className="text-gray-500 text-sm">创建时间</div>
            <div className="text-gray-700 mt-1">{formatDate(receivable.created_at)}</div>
          </div>
          <div>
            <div className="text-gray-500 text-sm">更新时间</div>
            <div className="text-gray-700 mt-1">{formatDate(receivable.updated_at)}</div>
          </div>
          <div>
            <div className="text-gray-500 text-sm">备注</div>
            <div className="text-gray-700 mt-1">{receivable.remark || "-"}</div>
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">审计轨迹</h2>
        <div className="space-y-4">
          {auditTrail?.items.map((trail, index) => (
            <div key={trail.id} className="flex">
              <div className="flex flex-col items-center mr-4">
                <div
                  className={`w-3 h-3 rounded-full ${
                    index === 0 ? "bg-primary-600" : "bg-gray-300"
                  }`}
                ></div>
                {index < (auditTrail?.items.length || 0) - 1 && (
                  <div className="w-0.5 bg-gray-200 flex-1 min-h-[60px]"></div>
                )}
              </div>
              <div className="flex-1 pb-4">
                <div className="flex items-center space-x-2">
                  <span className="font-medium text-gray-700">
                    {trail.action}
                  </span>
                  {trail.from_status && trail.to_status && (
                    <span className="text-sm text-gray-500">
                      {STATUS_DISPLAY[trail.from_status as ReceivableStatus] || trail.from_status}
                      {" → "}
                      <span className="text-primary-600">
                        {STATUS_DISPLAY[trail.to_status as ReceivableStatus] || trail.to_status}
                      </span>
                    </span>
                  )}
                </div>
                <div className="text-sm text-gray-500 mt-1">
                  {trail.operator_name}
                  {" · "}
                  {ROLE_DISPLAY[trail.operator_role as UserRole] || trail.operator_role}
                  {" · "}
                  {formatDate(trail.created_at)}
                </div>
                {trail.remark && (
                  <div className="text-sm text-gray-600 mt-2 bg-gray-50 p-3 rounded">
                    {trail.remark}
                  </div>
                )}
                {trail.batch_id && (
                  <div className="text-xs text-blue-500 mt-1">
                    关联批次: {trail.batch_id}
                  </div>
                )}
              </div>
            </div>
          ))}
          {(!auditTrail || auditTrail.items.length === 0) && (
            <div className="text-center text-gray-400 py-8">
              暂无审计记录
            </div>
          )}
        </div>
      </div>

      {showStatusModal && targetStatus && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">
              确认{STATUS_DISPLAY[targetStatus]}
            </h2>
            <p className="text-gray-600 mb-4">
              确定要将状态变更为
              <span className="font-medium text-primary-600">
                「{STATUS_DISPLAY[targetStatus]}」
              </span>
              吗？
            </p>

            {targetStatus === "pending_correction" && (
              <div className="mb-4">
                <label className="label">补正原因 *</label>
                <textarea
                  className="input"
                  rows={3}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="请输入补正原因"
                />
              </div>
            )}

            <div className="mb-4">
              <label className="label">备注</label>
              <textarea
                className="input"
                rows={2}
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="请输入备注信息"
              />
            </div>

            <div className="flex justify-end space-x-2">
              <button
                className="btn btn-secondary"
                onClick={() => setShowStatusModal(false)}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={confirmStatusChange}
                disabled={statusMutation.isPending}
              >
                {statusMutation.isPending ? "提交中..." : "确认提交"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

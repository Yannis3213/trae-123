import { useState, useMemo } from "react";
import { usePermissionStore, useReceivableSelectionStore, ViewType } from "~/lib/store";
import { ReceivableStatus, StatusTransitionInfo, BatchStatusUpdateResponse } from "~/lib/types";
import { receivablesApi } from "~/lib/api";
import { useMutation, useQueryClient } from "@tanstack/react-query";

interface BatchActionBarProps {
  viewType: ViewType;
}

const MAX_DISPLAY_FAILED_ITEMS = 20;

export default function BatchActionBar({ viewType }: BatchActionBarProps) {
  const { permissions, isLoading: permissionsLoading } = usePermissionStore();
  const { selectedIds, clearSelection } = useReceivableSelectionStore();
  const queryClient = useQueryClient();
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [batchAction, setBatchAction] = useState<{
    status: ReceivableStatus;
    label: string;
  } | null>(null);
  const [remark, setRemark] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [batchResult, setBatchResult] = useState<BatchStatusUpdateResponse | null>(null);

  const batchMutation = useMutation({
    mutationFn: (data: {
      ids: string[];
      status: ReceivableStatus;
      remark?: string;
      correction_reason?: string;
    }) =>
      receivablesApi.batchUpdateStatus({
        ids: data.ids,
        status: data.status,
        remark: data.remark,
        correction_reason: data.correction_reason,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["receivables"] });
      queryClient.invalidateQueries({ queryKey: ["statistics"] });
      queryClient.invalidateQueries({ queryKey: ["receivable"] });
      queryClient.invalidateQueries({ queryKey: ["auditTrail"] });
      setBatchResult(data);
      setShowConfirmModal(false);
      setShowResultModal(true);
      setRemark("");
      setCorrectionReason("");
      setBatchAction(null);
      clearSelection();
    },
  });

  const isActionForView = (action: StatusTransitionInfo, view: ViewType): boolean => {
    switch (view) {
      case "registration":
        return (
          action.from_status === ReceivableStatus.PendingCorrection ||
          action.to_status === ReceivableStatus.PendingCorrection
        );
      case "verification":
        return (
          action.from_status === ReceivableStatus.UnderReview ||
          action.to_status === ReceivableStatus.Completed
        );
      case "receivable":
      default:
        return (
          action.from_status === ReceivableStatus.PendingCorrection ||
          action.from_status === ReceivableStatus.UnderReview ||
          action.to_status === ReceivableStatus.Completed
        );
    }
  };

  const getButtonType = (toStatus: ReceivableStatus): string => {
    switch (toStatus) {
      case ReceivableStatus.PendingCorrection:
        return "warning";
      case ReceivableStatus.Completed:
        return "success";
      case ReceivableStatus.UnderReview:
      default:
        return "primary";
    }
  };

  const batchActions = useMemo(() => {
    if (!permissions?.allowed_actions) return [];

    const filteredActions = permissions.allowed_actions.filter((action) =>
      isActionForView(action, viewType)
    );

    const uniqueByStatus = new Map<ReceivableStatus, { status: ReceivableStatus; label: string; type: string }>();
    filteredActions.forEach((action) => {
      if (!uniqueByStatus.has(action.to_status)) {
        uniqueByStatus.set(action.to_status, {
          status: action.to_status,
          label: action.action_name,
          type: getButtonType(action.to_status),
        });
      }
    });

    return Array.from(uniqueByStatus.values());
  }, [permissions, viewType]);

  const handleBatchAction = (action: {
    status: ReceivableStatus;
    label: string;
  }) => {
    setBatchAction(action);
    setShowConfirmModal(true);
  };

  const confirmBatchAction = () => {
    if (!batchAction || selectedIds.length === 0) return;
    batchMutation.mutate({
      ids: selectedIds,
      status: batchAction.status,
      remark: remark || undefined,
      correction_reason:
        batchAction.status === ReceivableStatus.PendingCorrection
          ? correctionReason || undefined
          : undefined,
    });
  };

  const getButtonClass = (type: string) => {
    switch (type) {
      case "primary":
        return "btn-primary";
      case "success":
        return "btn-success";
      case "warning":
        return "btn-warning";
      default:
        return "btn-secondary";
    }
  };

  if (permissionsLoading) {
    return (
      <div className="card p-4">
        <div className="text-sm text-gray-400 text-center">加载权限中...</div>
      </div>
    );
  }

  if (batchActions.length === 0) {
    return null;
  }

  return (
    <>
      <div className="card p-4 flex items-center justify-between">
        <div className="text-sm text-gray-600">
          已选择{" "}
          <span className="font-medium text-primary-600">
            {selectedIds.length}
          </span>{" "}
          条
        </div>
        <div className="flex space-x-2">
          {batchActions.map((action) => (
            <button
              key={action.status}
              className={`btn ${getButtonClass(action.type)}`}
              disabled={selectedIds.length === 0 || batchMutation.isPending}
              onClick={() => handleBatchAction(action)}
            >
              {action.label}
            </button>
          ))}
          <button
            className="btn btn-secondary"
            onClick={clearSelection}
            disabled={selectedIds.length === 0}
          >
            取消选择
          </button>
        </div>
      </div>

      {showConfirmModal && batchAction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">
              确认{batchAction.label}
            </h2>
            <p className="text-gray-600 mb-4">
              确定要对{" "}
              <span className="font-medium text-primary-600">
                {selectedIds.length}
              </span>{" "}
              条记录执行
              <span className="font-medium text-primary-600">
                「{batchAction.label}」
              </span>
              吗？
            </p>

            {batchAction.status === ReceivableStatus.PendingCorrection && (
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
                onClick={() => {
                  setShowConfirmModal(false);
                  setRemark("");
                  setCorrectionReason("");
                  setBatchAction(null);
                }}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={confirmBatchAction}
                disabled={batchMutation.isPending}
              >
                {batchMutation.isPending ? "提交中..." : "确认提交"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showResultModal && batchResult && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-2xl max-h-[80vh] flex flex-col">
            <h2 className="text-xl font-semibold mb-4">批量操作结果</h2>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <div className="text-3xl font-bold text-green-600">
                  {batchResult.success_count}
                </div>
                <div className="text-sm text-green-700 mt-1">成功</div>
              </div>
              <div className="p-4 bg-red-50 rounded-lg border border-red-200">
                <div className="text-3xl font-bold text-red-600">
                  {batchResult.failed_count}
                </div>
                <div className="text-sm text-red-700 mt-1">失败</div>
              </div>
            </div>

            {batchResult.failed_items.length > 0 && (
              <div className="flex-1 overflow-hidden flex flex-col">
                <div className="text-sm font-medium text-gray-700 mb-3">
                  失败明细（共 {batchResult.failed_items.length} 条）
                </div>
                <div className="flex-1 overflow-y-auto border border-gray-200 rounded-lg">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left text-gray-600 font-medium">
                          单据号
                        </th>
                        <th className="px-3 py-2 text-left text-gray-600 font-medium">
                          客户名称
                        </th>
                        <th className="px-3 py-2 text-left text-gray-600 font-medium">
                          失败原因
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {batchResult.failed_items
                        .slice(0, MAX_DISPLAY_FAILED_ITEMS)
                        .map((item, index) => (
                          <tr key={index} className="bg-red-50">
                            <td className="px-3 py-2 text-gray-900">
                              {item.receivable_no || "-"}
                            </td>
                            <td className="px-3 py-2 text-gray-900">
                              {item.customer_name || "-"}
                            </td>
                            <td className="px-3 py-2 text-red-600">
                              {item.error}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  {batchResult.failed_items.length >
                    MAX_DISPLAY_FAILED_ITEMS && (
                    <div className="px-3 py-2 text-sm text-gray-500 text-center bg-gray-50 border-t border-gray-200">
                      仅显示前 {MAX_DISPLAY_FAILED_ITEMS} 条，共{" "}
                      {batchResult.failed_items.length} 条失败记录
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end mt-6 pt-4 border-t border-gray-200">
              <button
                className="btn btn-primary"
                onClick={() => {
                  setShowResultModal(false);
                  setBatchResult(null);
                }}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

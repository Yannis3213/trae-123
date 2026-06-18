import { useState } from "react";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { StatusBadge } from "~/components/StatusBadge";
import { AuditTrail } from "~/components/AuditTrail";
import { CorrectionModal } from "~/components/CorrectionModal";
import {
  getTicketDetail,
  getTicketAuditLogs,
  updateTicket,
} from "~/lib/api";
import { getCurrentUser } from "~/lib/auth";
import {
  TicketStatusDisplay,
  ProcessModuleDisplay,
  WarningLevelDisplay,
  RoleDisplay,
  CorrectionTypeDisplay,
  getAllowedActions,
  canEditCorrection,
} from "~/types";
import type { ProductionTicket, AuditLog, AllowedAction } from "~/types";

export async function loader({ params }: LoaderFunctionArgs) {
  const id = params.id;

  if (!id) {
    throw new Response("未找到工单", { status: 404 });
  }

  try {
    const [ticket, auditLogs] = await Promise.all([
      getTicketDetail(id),
      getTicketAuditLogs(id),
    ]);

    return json({ ticket, auditLogs });
  } catch (error) {
    throw new Response("获取工单详情失败", { status: 500 });
  }
}

export default function TicketDetail() {
  const { ticket, auditLogs } = useLoaderData<{
    ticket: ProductionTicket;
    auditLogs: AuditLog[];
  }>();
  const navigate = useNavigate();
  const user = getCurrentUser();

  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const allowedActions = getAllowedActions(user.role, ticket.status);
  const canEdit = canEditCorrection(user.role, ticket.status);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const handleStatusChange = async (
    newStatus: string,
    actionLabel: string,
    remark?: string
  ) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await updateTicket(ticket.id, {
        status: newStatus,
        remark,
        operator: user.username,
        operator_role: user.role,
      });

      window.location.reload();
    } catch (error) {
      const err = error as Error;
      setErrorMessage(
        `「${actionLabel}」操作失败：${err.message || "请重试"}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCorrectionSubmit = async (
    correctionNote: string,
    remark?: string
  ) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const targetStatus =
        ticket.status === "pending_correction"
          ? "under_review"
          : ticket.status;

      await updateTicket(ticket.id, {
        status: targetStatus,
        correction_note: correctionNote,
        remark,
        operator: user.username,
        operator_role: user.role,
      });

      setIsCorrectionModalOpen(false);
      window.location.reload();
    } catch (error) {
      const err = error as Error;
      setErrorMessage(
        `补正提交失败：${err.message || "请重试"}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActionClick = (action: AllowedAction) => {
    if (
      confirm(
        `确定要执行「${action.label}」操作吗？\n状态将从「${
          TicketStatusDisplay[ticket.status]
        }」变更为「${TicketStatusDisplay[action.targetStatus]}」`
      ) !== true
    )
      return;

    let remark: string | undefined;
    if (action.targetStatus === "pending_correction") {
      remark = prompt("请输入退回原因：") || undefined;
      if (remark === undefined) return;
    }

    handleStatusChange(action.targetStatus, action.label, remark);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="text-gray-500 hover:text-gray-700"
          >
            ← 返回列表
          </button>
          <h1 className="text-2xl font-bold text-gray-900">
            生产流转单详情
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {canEdit && (
            <button
              onClick={() => setIsCorrectionModalOpen(true)}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-white bg-yellow-600 rounded-md hover:bg-yellow-700 disabled:opacity-50"
            >
              补录信息
            </button>
          )}

          {allowedActions.map((action) => (
            <button
              key={action.targetStatus}
              onClick={() => handleActionClick(action)}
              disabled={isSubmitting}
              className={`px-4 py-2 text-sm font-medium text-white rounded-md disabled:opacity-50 ${
                action.targetStatus === "completed"
                  ? "bg-green-600 hover:bg-green-700"
                  : action.targetStatus === "pending_correction"
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {action.label}
            </button>
          ))}

          {ticket.current_handler === user.role && (
            <span className="text-sm text-gray-600 bg-gray-100 px-3 py-2 rounded">
              待您处理
            </span>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <span className="font-medium">操作失败：</span>
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-lg shadow">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">基本信息</h2>
            </div>
            <div className="p-4">
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-gray-500">流转单号</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">
                    {ticket.ticket_no}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">状态</dt>
                  <dd className="mt-1">
                    <StatusBadge status={ticket.status} type="status" />
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">产品名称</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">
                    {ticket.product_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">产品型号</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.product_model}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">批次号</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.batch_no}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">数量</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.quantity}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">流程模块</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ProcessModuleDisplay[ticket.process_module] ||
                      ticket.process_module}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">预警等级</dt>
                  <dd className="mt-1">
                    <StatusBadge status={ticket.warning_level} type="warning" />
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">责任人</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.responsible_person}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">当前处理人</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {RoleDisplay[ticket.current_handler] ||
                      ticket.current_handler}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">截止时间</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {formatDate(ticket.deadline)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">版本</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    V{ticket.version}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">补正信息</h2>
            </div>
            <div className="p-4">
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-gray-500">是否需要补正</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.correction_required ? "是" : "否"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">版本</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">
                    V{ticket.version}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-sm text-gray-500">补正备注</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.correction_note || "无"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500">审核备注</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.audit_remark || "无"}
                  </dd>
                </div>
                {ticket.last_correction_type && (
                  <>
                    <div>
                      <dt className="text-sm text-gray-500">最近补录类型</dt>
                      <dd className="mt-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                          {CorrectionTypeDisplay[ticket.last_correction_type] || ticket.last_correction_type}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-gray-500">最近补录操作人</dt>
                      <dd className="mt-1 text-sm text-gray-900">
                        {ticket.last_correction_operator || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-gray-500">补录版本变化</dt>
                      <dd className="mt-1 text-sm text-gray-900">
                        {ticket.last_correction_version_from != null &&
                        ticket.last_correction_version
                          ? `V${ticket.last_correction_version_from} → V${ticket.last_correction_version}`
                          : ticket.last_correction_version
                          ? `V${ticket.last_correction_version - 1} → V${ticket.last_correction_version}`
                          : "—"}
                      </dd>
                    </div>
                    {ticket.last_correction_audit_id && (
                      <div>
                        <dt className="text-sm text-gray-500">关联审计编号</dt>
                        <dd className="mt-1 text-sm text-gray-900">
                          <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs font-mono text-gray-700 break-all">
                            {ticket.last_correction_audit_id}
                          </code>
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
            </div>
          </div>

          <AuditTrail logs={auditLogs} title="审计轨迹" />
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">时间信息</h2>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex justify-between">
                <span className="text-sm text-gray-500">创建时间</span>
                <span className="text-sm text-gray-900">
                  {formatDate(ticket.created_at)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-500">更新时间</span>
                <span className="text-sm text-gray-900">
                  {formatDate(ticket.updated_at)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">操作指引</h2>
            </div>
            <div className="p-4 text-sm text-gray-600">
              <p className="mb-2">
                <strong>待补正：</strong>物料员补录信息后提交复核
              </p>
              <p className="mb-2">
                <strong>复核中：</strong>品质工程师审核，可通过或退回
              </p>
              <p className="mb-2">
                <strong>办结：</strong>生产经理可重启复核
              </p>
            </div>
          </div>
        </div>
      </div>

      <CorrectionModal
        isOpen={isCorrectionModalOpen}
        onClose={() => setIsCorrectionModalOpen(false)}
        onSubmit={handleCorrectionSubmit}
        initialNote={ticket.correction_note || ""}
        initialRemark={ticket.audit_remark || ""}
        ticketNo={ticket.ticket_no}
      />
    </div>
  );
}

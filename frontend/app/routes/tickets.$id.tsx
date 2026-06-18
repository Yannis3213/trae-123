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
} from "~/types";
import type { ProductionTicket, AuditLog } from "~/types";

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

  const canSubmitCorrection =
    ticket.status === "pending_correction" &&
    user.role === "material_clerk";

  const canReview =
    ticket.status === "under_review" &&
    user.role === "quality_engineer";

  const canReopen =
    ticket.status === "completed" &&
    user.role === "production_manager";

  const handleStatusChange = async (newStatus: string, remark?: string) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      await updateTicket(ticket.id, {
        status: newStatus,
        remark,
        operator: user.username,
        operator_role: user.role,
      });

      window.location.reload();
    } catch (error) {
      alert("操作失败，请重试");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCorrectionSubmit = async (correctionNote: string, remark?: string) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      await updateTicket(ticket.id, {
        status: "under_review",
        correction_note: correctionNote,
        remark,
        operator: user.username,
        operator_role: user.role,
      });

      setIsCorrectionModalOpen(false);
      window.location.reload();
    } catch (error) {
      alert("提交失败，请重试");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePassReview = () => {
    if (confirm("确认审核通过？工单将进入办结状态。")) {
      handleStatusChange("completed");
    }
  };

  const handleRejectReview = () => {
    const remark = prompt("请输入退回原因：");
    if (remark !== null) {
      handleStatusChange("pending_correction", remark);
    }
  };

  const handleReopen = () => {
    if (confirm("确认重启复核？工单将退回至复核中状态。")) {
      handleStatusChange("under_review");
    }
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
          {canSubmitCorrection && (
            <button
              onClick={() => setIsCorrectionModalOpen(true)}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-white bg-yellow-600 rounded-md hover:bg-yellow-700 disabled:opacity-50"
            >
              提交补正
            </button>
          )}

          {canReview && (
            <>
              <button
                onClick={handleRejectReview}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                退回补正
              </button>
              <button
                onClick={handlePassReview}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 disabled:opacity-50"
              >
                审核通过
              </button>
            </>
          )}

          {canReopen && (
            <button
              onClick={handleReopen}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              重启复核
            </button>
          )}
        </div>
      </div>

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
              <dl className="grid grid-cols-1 gap-4">
                <div>
                  <dt className="text-sm text-gray-500">是否需要补正</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {ticket.correction_required ? "是" : "否"}
                  </dd>
                </div>
                <div>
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

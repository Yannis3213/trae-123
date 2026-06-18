import { useState, useMemo } from "react";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { TicketTable } from "~/components/TicketTable";
import { StatusBadge } from "~/components/StatusBadge";
import { getTickets, batchUpdateTickets } from "~/lib/api";
import { getCurrentUser } from "~/lib/auth";
import {
  TicketStatusDisplay,
  getBatchAllowedStatuses,
  canSelectForBatch,
} from "~/types";
import type {
  TicketListResponse,
  BatchUpdateResult,
  ProductionTicket,
} from "~/types";

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || undefined;
  const page = parseInt(url.searchParams.get("page") || "1", 10);
  const page_size = parseInt(url.searchParams.get("page_size") || "50", 10);

  try {
    const data = await getTickets({
      status,
      page,
      page_size,
    });
    return json(data);
  } catch (error) {
    return json(
      {
        tickets: [],
        total: 0,
        page,
        page_size,
      } as TicketListResponse,
      { status: 500 }
    );
  }
}

export default function BatchPage() {
  const data = useLoaderData<TicketListResponse>();
  const navigate = useNavigate();
  const user = getCurrentUser();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetStatus, setTargetStatus] = useState("");
  const [remark, setRemark] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchUpdateResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const availableTransitions = getBatchAllowedStatuses(user.role);

  const processableTickets = useMemo(() => {
    if (!targetStatus) return data.tickets;
    return data.tickets.filter((t) =>
      canSelectForBatch(user.role, t.status, targetStatus)
    );
  }, [data.tickets, targetStatus, user.role]);

  const nonProcessableCount =
    data.tickets.length - processableTickets.length;

  const handleSelectChange = (ids: string[]) => {
    if (!targetStatus) {
      setSelectedIds(ids);
      return;
    }
    const validIds = ids.filter((id) => {
      const ticket = data.tickets.find((t) => t.id === id);
      return (
        ticket &&
        canSelectForBatch(user.role, ticket.status, targetStatus)
      );
    });
    setSelectedIds(validIds);
  };

  const handleBatchSubmit = async () => {
    if (!targetStatus || selectedIds.length === 0 || isSubmitting)
      return;

    if (
      confirm(
        `确认将选中的 ${selectedIds.length} 张工单状态变更为「${TicketStatusDisplay[targetStatus]}」吗？`
      ) !== true
    ) {
      return;
    }

    setIsSubmitting(true);
    setBatchResult(null);
    setErrorMessage(null);
    try {
      const result = await batchUpdateTickets({
        ticket_ids: selectedIds,
        status: targetStatus,
        remark: remark || undefined,
        operator: user.username,
        operator_role: user.role,
      });

      setBatchResult(result);

      if (result.success_count > 0) {
        setTimeout(() => {
          window.location.reload();
        }, 3000);
      }
    } catch (error) {
      const err = error as Error;
      setErrorMessage(`批量操作失败：${err.message || "请重试"}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTargetStatusChange = (status: string) => {
    setTargetStatus(status);
    setSelectedIds([]);
    setBatchResult(null);
    setErrorMessage(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="text-gray-500 hover:text-gray-700"
          >
            ← 返回列表
          </button>
          <h1 className="text-2xl font-bold text-gray-900">批量处理</h1>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <span className="font-medium">操作失败：</span>
          {errorMessage}
        </div>
      )}

      {batchResult && (
        <div
          className={`p-4 rounded-lg ${
            batchResult.failed_count === 0
              ? "bg-green-50 border border-green-200"
              : "bg-yellow-50 border border-yellow-200"
          }`}
        >
          <div className="text-sm">
            <span className="font-medium">批量操作完成：</span>
            成功 {batchResult.success_count} 条，失败 {batchResult.failed_count} 条
          </div>
          {batchResult.failures.length > 0 && (
            <div className="mt-3">
              <div className="font-medium text-sm text-red-700 mb-2">
                失败详情（{batchResult.failures.length} 条）：
              </div>
              <div className="bg-white border border-red-200 rounded-md overflow-hidden max-h-60 overflow-y-auto">
                <table className="min-w-full divide-y divide-red-100">
                  <thead className="bg-red-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-red-700">
                        流转单号
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-red-700">
                        失败原因
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-100">
                    {batchResult.failures.map((failure) => (
                      <tr key={failure.ticket_id} className="bg-red-50/30">
                        <td className="px-4 py-2 text-sm font-medium text-gray-900">
                          {failure.ticket_no}
                        </td>
                        <td className="px-4 py-2 text-sm text-red-600">
                          {failure.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {batchResult.success_count > 0 && (
            <div className="mt-2 text-xs text-green-600">
              成功的工单将在 3 秒后自动刷新...
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-4">
        {targetStatus && nonProcessableCount > 0 && (
          <div className="mb-4 bg-blue-50 border border-blue-200 rounded-md p-3">
            <p className="text-sm text-blue-700">
              <span className="font-medium">提示：</span>
              当前选择的目标状态为「{TicketStatusDisplay[targetStatus]}」，
              共 {data.tickets.length} 条记录中，有 {nonProcessableCount} 条不符合流转条件，已自动过滤。
              下方仅显示可处理的 {processableTickets.length} 条工单。
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              筛选状态
            </label>
            <select
              defaultValue=""
              onChange={(e) => {
                const params = new URLSearchParams(window.location.search);
                if (e.target.value) {
                  params.set("status", e.target.value);
                } else {
                  params.delete("status");
                }
                window.location.search = params.toString();
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部状态</option>
              {Object.entries(TicketStatusDisplay).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              目标状态 <span className="text-red-500">*</span>
            </label>
            <select
              value={targetStatus}
              onChange={(e) => handleTargetStatusChange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">请选择目标状态</option>
              {availableTransitions.map((status) => (
                <option key={status} value={status}>
                  {TicketStatusDisplay[status]}
                </option>
              ))}
            </select>
            {availableTransitions.length === 0 && (
              <p className="mt-1 text-xs text-red-500">
                您当前的角色没有可用的批量操作权限
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              批量操作
            </label>
            <button
              onClick={handleBatchSubmit}
              disabled={
                selectedIds.length === 0 ||
                !targetStatus ||
                isSubmitting ||
                availableTransitions.length === 0
              }
              className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? "处理中..."
                : `批量处理 (${selectedIds.length} 条)`}
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            备注（可选）
          </label>
          <textarea
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder="请输入批量操作备注..."
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows={2}
          />
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <div className="text-sm text-gray-600">
            共 <span className="font-medium">{data.total}</span> 条记录
            {targetStatus && (
              <span className="ml-2 text-blue-600">
                （可处理 {processableTickets.length} 条）
              </span>
            )}
          </div>
          {selectedIds.length > 0 && (
            <div className="text-sm text-blue-600">
              已选择 <span className="font-medium">{selectedIds.length}</span> 条
            </div>
          )}
        </div>

        <TicketTable
          tickets={targetStatus ? processableTickets : data.tickets}
          selectedIds={selectedIds}
          onSelectChange={handleSelectChange}
          showCheckbox={availableTransitions.length > 0}
          currentUserRole={user.role}
        />

        {data.total > data.page_size && (
          <div className="px-4 py-3 border-t border-gray-200 text-center text-sm text-gray-500">
            仅显示前 {data.page_size} 条，请使用筛选缩小范围
          </div>
        )}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-sm font-medium text-blue-900 mb-2">
          操作说明（当前角色：{user.role_display}）
        </h3>
        <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>物料员：可批量将待补正工单提交至复核中</li>
          <li>品质工程师：可批量将复核中工单通过或退回</li>
          <li>生产经理：可批量将已办结工单重启复核</li>
          <li>选择目标状态后，系统会自动过滤不可处理的工单</li>
          <li>失败工单会逐条显示具体原因，可针对性处理后重试</li>
          <li>所有操作均会记录审计日志，包含操作人、前后状态和失败原因</li>
        </ul>
      </div>
    </div>
  );
}

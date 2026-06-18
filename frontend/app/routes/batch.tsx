import { useState } from "react";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { TicketTable } from "~/components/TicketTable";
import { StatusBadge } from "~/components/StatusBadge";
import { getTickets, batchUpdateTickets } from "~/lib/api";
import { getCurrentUser } from "~/lib/auth";
import { TicketStatusDisplay } from "~/types";
import type { TicketListResponse, BatchUpdateResult } from "~/types";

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

  const getAvailableTransitions = () => {
    const statuses: string[] = [];

    if (user.role === "material_clerk") {
      statuses.push("under_review");
    }

    if (user.role === "quality_engineer") {
      statuses.push("completed", "pending_correction");
    }

    if (user.role === "production_manager") {
      statuses.push("under_review");
    }

    return statuses;
  };

  const handleBatchSubmit = async () => {
    if (!targetStatus || selectedIds.length === 0 || isSubmitting) return;

    if (
      !confirm(
        `确认将选中的 ${selectedIds.length} 张工单状态变更为 ${TicketStatusDisplay[targetStatus]} 吗？`
      )
    ) {
      return;
    }

    setIsSubmitting(true);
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
        }, 2000);
      }
    } catch (error) {
      alert("批量操作失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  const availableTransitions = getAvailableTransitions();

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
            <div className="mt-2 text-sm text-red-600">
              <div className="font-medium mb-1">失败详情：</div>
              <ul className="list-disc list-inside">
                {batchResult.failures.map((failure) => (
                  <li key={failure.ticket_id}>
                    {failure.ticket_no} - {failure.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-4">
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
              onChange={(e) => setTargetStatus(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">请选择目标状态</option>
              {availableTransitions.map((status) => (
                <option key={status} value={status}>
                  {TicketStatusDisplay[status]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              批量操作
            </label>
            <button
              onClick={handleBatchSubmit}
              disabled={
                selectedIds.length === 0 || !targetStatus || isSubmitting
              }
              className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "处理中..." : `批量处理 (${selectedIds.length} 条)`}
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
          </div>
          {selectedIds.length > 0 && (
            <div className="text-sm text-blue-600">
              已选择 <span className="font-medium">{selectedIds.length}</span> 条
            </div>
          )}
        </div>

        <TicketTable
          tickets={data.tickets}
          selectedIds={selectedIds}
          onSelectChange={setSelectedIds}
          showCheckbox={true}
        />

        {data.total > data.page_size && (
          <div className="px-4 py-3 border-t border-gray-200 text-center text-sm text-gray-500">
            仅显示前 {data.page_size} 条，请使用筛选缩小范围
          </div>
        )}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-sm font-medium text-blue-900 mb-2">操作说明</h3>
        <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>物料员：可批量将待补正工单提交至复核中</li>
          <li>品质工程师：可批量将复核中工单通过或退回</li>
          <li>生产经理：可批量将已办结工单重启复核</li>
          <li>批量操作会跳过无效的状态流转，仅处理有效的工单</li>
        </ul>
      </div>
    </div>
  );
}

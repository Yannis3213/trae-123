import { useState } from "react";
import { useLoaderData, useSearchParams } from "@remix-run/react";
import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { TicketTable } from "~/components/TicketTable";
import { StatusBadge } from "~/components/StatusBadge";
import { CorrectionModal } from "~/components/CorrectionModal";
import { getTickets, exportTickets, updateTicket } from "~/lib/api";
import { getCurrentUser } from "~/lib/auth";
import {
  TicketStatusDisplay,
  ProcessModuleDisplay,
  WarningLevelDisplay,
  CorrectionTypeDisplay,
  getAllowedActions,
} from "~/types";
import type {
  TicketListResponse,
  ProductionTicket,
  AllowedAction,
} from "~/types";

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || undefined;
  const process_module = url.searchParams.get("process_module") || undefined;
  const warning_level = url.searchParams.get("warning_level") || undefined;
  const responsible_person =
    url.searchParams.get("responsible_person") || undefined;
  const correction_type = url.searchParams.get("correction_type") || undefined;
  const last_correction_operator =
    url.searchParams.get("last_correction_operator") || undefined;
  const version_min_raw = url.searchParams.get("version_min");
  const version_max_raw = url.searchParams.get("version_max");
  const version_min = version_min_raw
    ? parseInt(version_min_raw, 10)
    : undefined;
  const version_max = version_max_raw
    ? parseInt(version_max_raw, 10)
    : undefined;
  const keyword = url.searchParams.get("keyword") || undefined;
  const page = parseInt(url.searchParams.get("page") || "1", 10);
  const page_size = parseInt(url.searchParams.get("page_size") || "20", 10);

  try {
    const data = await getTickets({
      status,
      process_module,
      warning_level,
      responsible_person,
      correction_type,
      last_correction_operator,
      version_min,
      version_max,
      keyword,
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

export default function Index() {
  const data = useLoaderData<TicketListResponse>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
  const [currentTicket, setCurrentTicket] = useState<ProductionTicket | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const user = getCurrentUser();

  const handleFilterChange = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    params.set("page", "1");
    setSearchParams(params);
  };

  const handleSearch = (keyword: string) => {
    handleFilterChange("keyword", keyword);
  };

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", page.toString());
    setSearchParams(params);
  };

  const handleCorrection = (ticket: ProductionTicket) => {
    setCurrentTicket(ticket);
    setIsCorrectionModalOpen(true);
    setErrorMessage(null);
  };

  const handleCorrectionSubmit = async (correctionNote: string, remark?: string) => {
    if (!currentTicket || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const targetStatus =
        currentTicket.status === "pending_correction"
          ? "under_review"
          : currentTicket.status;

      await updateTicket(currentTicket.id, {
        status: targetStatus,
        correction_note: correctionNote,
        remark,
        operator: user.username,
        operator_role: user.role,
      });

      setIsCorrectionModalOpen(false);
      setCurrentTicket(null);
      window.location.reload();
    } catch (error) {
      const err = error as Error;
      setErrorMessage(err.message || "提交失败，请重试");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (
    ticket: ProductionTicket,
    action: AllowedAction
  ) => {
    if (isSubmitting) return;

    if (
      confirm(
        `确定要对 [${ticket.ticket_no}] 执行「${action.label}」操作吗？`
      ) !== true
    )
      return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await updateTicket(ticket.id, {
        status: action.targetStatus,
        operator: user.username,
        operator_role: user.role,
      });

      window.location.reload();
    } catch (error) {
      const err = error as Error;
      setErrorMessage(
        `${ticket.ticket_no} 操作失败：${err.message || "请重试"}`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = async () => {
    try {
      const params: Record<string, string> = {};
      searchParams.forEach((value, key) => {
        if (key !== "page" && key !== "page_size") {
          params[key] = value;
        }
      });

      const blob = await exportTickets(params);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `生产流转单_${new Date().toLocaleDateString("zh-CN")}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      alert("导出失败");
    }
  };

  const totalPages = Math.ceil(data.total / data.page_size);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">生产流转单列表</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => (window.location.href = "/batch")}
            className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700"
          >
            批量处理
          </button>
          <button
            onClick={handleExport}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
          >
            导出数据
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              关键词搜索
            </label>
            <input
              type="text"
              defaultValue={searchParams.get("keyword") || ""}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="流转单号/产品/批次/补正备注..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              状态
            </label>
            <select
              value={searchParams.get("status") || ""}
              onChange={(e) => handleFilterChange("status", e.target.value)}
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
              流程模块
            </label>
            <select
              value={searchParams.get("process_module") || ""}
              onChange={(e) => handleFilterChange("process_module", e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部模块</option>
              {Object.entries(ProcessModuleDisplay).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              预警等级
            </label>
            <select
              value={searchParams.get("warning_level") || ""}
              onChange={(e) => handleFilterChange("warning_level", e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部等级</option>
              {Object.entries(WarningLevelDisplay).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              责任人
            </label>
            <input
              type="text"
              defaultValue={searchParams.get("responsible_person") || ""}
              onChange={(e) => handleFilterChange("responsible_person", e.target.value)}
              placeholder="请输入责任人..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="mt-4 border-t border-gray-100 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700">
              补录追溯筛选
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                补录类型
              </label>
              <select
                value={searchParams.get("correction_type") || ""}
                onChange={(e) => handleFilterChange("correction_type", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">全部类型</option>
                {Object.entries(CorrectionTypeDisplay).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                补录操作人
              </label>
              <input
                type="text"
                defaultValue={searchParams.get("last_correction_operator") || ""}
                onChange={(e) =>
                  handleFilterChange("last_correction_operator", e.target.value)
                }
                placeholder="请输入操作人姓名..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                版本区间（最小）
              </label>
              <input
                type="number"
                min="1"
                defaultValue={searchParams.get("version_min") || ""}
                onChange={(e) => handleFilterChange("version_min", e.target.value)}
                placeholder="如 2"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                版本区间（最大）
              </label>
              <input
                type="number"
                min="1"
                defaultValue={searchParams.get("version_max") || ""}
                onChange={(e) => handleFilterChange("version_max", e.target.value)}
                placeholder="如 5"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              onClick={() => {
                const params = new URLSearchParams();
                setSearchParams(params);
              }}
              className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded hover:bg-gray-200"
            >
              重置全部筛选
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <div className="text-sm text-gray-600">
            共 <span className="font-medium">{data.total}</span> 条记录，
            当前第 <span className="font-medium">{data.page}</span> 页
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
          showActions={true}
          onCorrection={handleCorrection}
          onStatusChange={handleStatusChange}
          currentUserRole={user.role}
        />

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
            <button
              onClick={() => handlePageChange(data.page - 1)}
              disabled={data.page <= 1}
              className="px-3 py-1 text-sm border rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              上一页
            </button>
            <div className="text-sm text-gray-600">
              第 {data.page} / {totalPages} 页
            </div>
            <button
              onClick={() => handlePageChange(data.page + 1)}
              disabled={data.page >= totalPages}
              className="px-3 py-1 text-sm border rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <span className="font-medium">操作失败：</span>
          {errorMessage}
        </div>
      )}

      <CorrectionModal
        isOpen={isCorrectionModalOpen}
        onClose={() => {
          setIsCorrectionModalOpen(false);
          setCurrentTicket(null);
          setErrorMessage(null);
        }}
        onSubmit={handleCorrectionSubmit}
        initialNote={currentTicket?.correction_note || ""}
        initialRemark={currentTicket?.audit_remark || ""}
        ticketNo={currentTicket?.ticket_no}
        isSubmitting={isSubmitting}
        errorMessage={errorMessage}
      />
    </div>
  );
}

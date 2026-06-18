import { Link } from "@remix-run/react";
import { StatusBadge } from "~/components/StatusBadge";
import {
  ProcessModuleDisplay,
  RoleDisplay,
  CorrectionTypeDisplay,
  getAllowedActions,
  canEditCorrection,
} from "~/types";
import type { ProductionTicket, AllowedAction } from "~/types";

interface TicketTableProps {
  tickets: ProductionTicket[];
  selectedIds?: string[];
  onSelectChange?: (ids: string[]) => void;
  showCheckbox?: boolean;
  showActions?: boolean;
  onCorrection?: (ticket: ProductionTicket) => void;
  onStatusChange?: (ticket: ProductionTicket, action: AllowedAction) => void;
  currentUserRole?: string;
}

export function TicketTable({
  tickets,
  selectedIds = [],
  onSelectChange,
  showCheckbox = false,
  showActions = false,
  onCorrection,
  onStatusChange,
  currentUserRole,
}: TicketTableProps) {
  const handleSelectAll = (checked: boolean) => {
    if (!onSelectChange) return;
    if (checked) {
      onSelectChange(tickets.map((t) => t.id));
    } else {
      onSelectChange([]);
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    if (!onSelectChange) return;
    if (checked) {
      onSelectChange([...selectedIds, id]);
    } else {
      onSelectChange(selectedIds.filter((i) => i !== id));
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            {showCheckbox && (
              <th className="px-4 py-3 text-left">
                <input
                  type="checkbox"
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  checked={tickets.length > 0 && selectedIds.length === tickets.length}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                />
              </th>
            )}
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              流转单号
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              产品信息
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              批次号
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              数量
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              流程模块
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              状态
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              预警等级
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              责任人
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              截止时间
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              版本
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              最近补录
            </th>
            {showActions && (
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                操作
              </th>
            )}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {tickets.length === 0 ? (
            <tr>
              <td
                colSpan={showCheckbox ? (showActions ? 13 : 12) : (showActions ? 12 : 11)}
                className="px-4 py-8 text-center text-gray-500"
              >
                暂无数据
              </td>
            </tr>
          ) : (
            tickets.map((ticket) => (
              <tr
                key={ticket.id}
                className="hover:bg-gray-50 cursor-pointer transition-colors"
              >
                {showCheckbox && (
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      checked={selectedIds.includes(ticket.id)}
                      onChange={(e) => handleSelectOne(ticket.id, e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </td>
                )}
                <td className="px-4 py-3 whitespace-nowrap">
                  <Link
                    to={`/tickets/${ticket.id}`}
                    className="text-blue-600 hover:text-blue-800 font-medium"
                  >
                    {ticket.ticket_no}
                  </Link>
                  {ticket.correction_required && (
                    <span className="ml-2 text-xs text-red-600">待补正</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="text-sm font-medium text-gray-900">
                    {ticket.product_name}
                  </div>
                  <div className="text-sm text-gray-500">{ticket.product_model}</div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                  {ticket.batch_no}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                  {ticket.quantity}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                  {ProcessModuleDisplay[ticket.process_module] ||
                    ticket.process_module}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <StatusBadge status={ticket.status} type="status" />
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <StatusBadge status={ticket.warning_level} type="warning" />
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                  {ticket.responsible_person}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                  {formatDate(ticket.deadline)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                  V{ticket.version}
                </td>
                <td className="px-4 py-3 text-sm">
                  {ticket.last_correction_type ? (
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                          {CorrectionTypeDisplay[ticket.last_correction_type] || ticket.last_correction_type}
                        </span>
                        <span className="text-gray-400">
                          {ticket.last_correction_version_from != null
                            ? `V${ticket.last_correction_version_from}→V${ticket.last_correction_version}`
                            : `v${ticket.last_correction_version}`}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {ticket.last_correction_operator}
                      </div>
                      {ticket.correction_note && (
                        <div className="text-xs text-gray-400 mt-0.5 truncate max-w-[200px]" title={ticket.correction_note}>
                          {ticket.correction_note}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-gray-300">—</span>
                  )}
                </td>
                {showActions && (
                  <td className="px-4 py-3 whitespace-nowrap text-sm">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/tickets/${ticket.id}`}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        详情
                      </Link>
                      {currentUserRole && (
                        <>
                          {canEditCorrection(currentUserRole, ticket.status) &&
                            onCorrection && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCorrection(ticket);
                                }}
                                className="text-yellow-600 hover:text-yellow-800 font-medium"
                              >
                                补录
                              </button>
                            )}
                          {getAllowedActions(currentUserRole, ticket.status).map(
                            (action) => (
                              <button
                                key={action.targetStatus}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onStatusChange?.(ticket, action);
                                }}
                                className={`px-2 py-1 text-xs font-medium rounded ${
                                  action.targetStatus === "completed"
                                    ? "bg-green-100 text-green-800 hover:bg-green-200"
                                    : action.targetStatus === "pending_correction"
                                    ? "bg-red-100 text-red-800 hover:bg-red-200"
                                    : "bg-blue-100 text-blue-800 hover:bg-blue-200"
                                }`}
                              >
                                {action.label}
                              </button>
                            )
                          )}
                          {ticket.current_handler === currentUserRole && (
                            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                              待您处理
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default TicketTable;

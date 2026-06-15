import { useNavigate } from "@tanstack/react-router";
import type { Receivable } from "~/lib/types";
import { STATUS_DISPLAY } from "~/lib/types";
import { ViewType, useReceivableSelectionStore } from "~/lib/store";

interface ReceivableTableProps {
  items: Receivable[];
  loading: boolean;
  viewType: ViewType;
  onViewDetail?: (id: string) => void;
}

export default function ReceivableTable({
  items,
  loading,
  viewType,
  onViewDetail,
}: ReceivableTableProps) {
  const navigate = useNavigate();
  const { selectedIds, toggleSelection, toggleAll } = useReceivableSelectionStore();

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat("zh-CN", {
      style: "currency",
      currency: "CNY",
    }).format(amount);
  };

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

  const handleViewDetail = (id: string) => {
    if (onViewDetail) {
      onViewDetail(id);
    } else {
      navigate({
        to: "/receivables/$id",
        params: { id },
      });
    }
  };

  const itemIds = items.map((item) => item.id);
  const allSelected =
    items.length > 0 && itemIds.every((id) => selectedIds.includes(id));

  const getColumns = () => {
    const baseColumns = [
      { key: "receivable_no", label: "确权单号" },
      { key: "customer_name", label: "客户名称" },
      { key: "amount", label: "金额" },
    ];

    switch (viewType) {
      case "receivable":
        return [
          ...baseColumns,
          { key: "receivable_type", label: "类型" },
          { key: "due_date", label: "到期日" },
          { key: "status", label: "状态" },
        ];
      case "registration":
        return [
          ...baseColumns,
          { key: "current_handler", label: "当前处理人" },
          { key: "version", label: "版本" },
          { key: "status", label: "状态" },
        ];
      case "verification":
        return [
          ...baseColumns,
          { key: "due_date", label: "到期日" },
          { key: "status", label: "状态" },
          { key: "business_unit", label: "业务部门" },
        ];
      default:
        return baseColumns;
    }
  };

  const columns = getColumns();

  const renderCell = (item: Receivable, key: string) => {
    switch (key) {
      case "receivable_no":
        return <span className="font-mono">{item.receivable_no}</span>;
      case "amount":
        return (
          <span className="font-medium">{formatAmount(item.amount)}</span>
        );
      case "status":
        return (
          <span className={getStatusBadgeClass(item.status)}>
            {STATUS_DISPLAY[item.status as keyof typeof STATUS_DISPLAY]}
          </span>
        );
      case "version":
        return <span>v{item.version}</span>;
      default:
        return <span>{(item as any)[key] || "-"}</span>;
    }
  };

  return (
    <div className="card overflow-hidden">
      <table className="table">
        <thead>
          <tr>
            <th className="w-10">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                checked={allSelected}
                onChange={() => toggleAll(itemIds)}
              />
            </th>
            {columns.map((col) => (
              <th key={col.key}>{col.label}</th>
            ))}
            <th className="w-20">操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  checked={selectedIds.includes(item.id)}
                  onChange={() => toggleSelection(item.id)}
                />
              </td>
              {columns.map((col) => (
                <td key={col.key}>{renderCell(item, col.key)}</td>
              ))}
              <td>
                <button
                  className="text-primary-600 hover:text-primary-800 text-sm"
                  onClick={() => handleViewDetail(item.id)}
                >
                  查看
                </button>
              </td>
            </tr>
          ))}
          {loading && (
            <tr>
              <td
                colSpan={columns.length + 2}
                className="text-center py-8 text-gray-400"
              >
                加载中...
              </td>
            </tr>
          )}
          {!loading && items.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + 2}
                className="text-center py-8 text-gray-400"
              >
                暂无数据
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

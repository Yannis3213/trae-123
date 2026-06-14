export interface BatchAction {
  key: string;
  label: string;
  onClick: (selectedIds: string[]) => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  icon?: React.ReactNode;
}

interface BatchOperationBarProps {
  selectedCount: number;
  totalCount?: number;
  selectedIds: string[];
  actions: BatchAction[];
  onClear: () => void;
  onSelectAll?: () => void;
}

const VARIANT_CLASSES: Record<string, string> = {
  primary: "bg-primary-600 hover:bg-primary-700 text-white",
  secondary: "bg-white border border-gray-300 hover:bg-gray-50 text-gray-700",
  danger: "bg-red-600 hover:bg-red-700 text-white",
};

export function BatchOperationBar({
  selectedCount,
  totalCount,
  selectedIds,
  actions,
  onClear,
  onSelectAll,
}: BatchOperationBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="sticky top-0 z-30 bg-primary-50 border border-primary-200 rounded-xl p-4 mb-4">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 bg-primary-600 text-white text-sm font-medium rounded-full">
              {selectedCount}
            </span>
            <span className="text-sm font-medium text-primary-900">
              已选择 {selectedCount} 项
            </span>
            {totalCount !== undefined && (
              <span className="text-sm text-primary-700">
                / 共 {totalCount} 项
              </span>
            )}
          </div>
          {onSelectAll && selectedCount < totalCount! && (
            <button
              type="button"
              onClick={onSelectAll}
              className="text-sm text-primary-600 hover:text-primary-700 font-medium"
            >
              全选
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            取消选择
          </button>
        </div>
        <div className="flex items-center gap-2">
          {actions.map((action) => (
            <button
              key={action.key}
              type="button"
              onClick={() => action.onClick(selectedIds)}
              disabled={action.disabled}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                VARIANT_CLASSES[action.variant || "secondary"]
              }`}
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

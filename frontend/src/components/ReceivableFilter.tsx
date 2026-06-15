import { useEffect, useMemo } from "react";
import { usePermissionStore, useReceivableFilterStore, ViewType } from "~/lib/store";
import { ReceivableStatus, STATUS_DISPLAY } from "~/lib/types";

interface ReceivableFilterProps {
  viewType: ViewType;
  onSearch?: () => void;
}

export default function ReceivableFilter({ viewType, onSearch }: ReceivableFilterProps) {
  const { permissions, isLoading } = usePermissionStore();
  const {
    status,
    keyword,
    receivable_type,
    customer_name,
    setStatus,
    setKeyword,
    setReceivableType,
    setCustomerName,
  } = useReceivableFilterStore();

  useEffect(() => {
    if (!permissions) return;
    if (viewType === "registration" && status === "") {
      setStatus(ReceivableStatus.PendingCorrection);
    } else if (viewType === "verification" && status === "") {
      setStatus(ReceivableStatus.UnderReview);
    }
  }, [viewType, permissions, status, setStatus]);

  const statusOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [
      { value: "", label: "全部状态" },
    ];
    if (permissions?.viewable_statuses) {
      permissions.viewable_statuses.forEach((s) => {
        options.push({ value: s, label: STATUS_DISPLAY[s] });
      });
    }
    return options;
  }, [permissions]);

  const handleSearch = () => {
    onSearch?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  const getViewDescription = () => {
    switch (viewType) {
      case "receivable":
        return "侧重金额与到期日管理";
      case "registration":
        return "侧重登记进度与处理流程";
      case "verification":
        return "侧重回款核销与业务归属";
      default:
        return "";
    }
  };

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-4">
        <div className="text-sm text-gray-500">{getViewDescription()}</div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="label">状态</label>
          <select
            className="input"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              onSearch?.();
            }}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">关键字搜索</label>
          <input
            type="text"
            className="input"
            placeholder="单号/客户名称"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>

        <div>
          <label className="label">应收类型</label>
          <select
            className="input"
            value={receivable_type}
            onChange={(e) => {
              setReceivableType(e.target.value);
              onSearch?.();
            }}
          >
            <option value="">全部类型</option>
            <option value="应收账款">应收账款</option>
            <option value="应收票据">应收票据</option>
          </select>
        </div>

        <div>
          <label className="label">客户名称</label>
          <input
            type="text"
            className="input"
            placeholder="请输入客户名称"
            value={customer_name}
            onChange={(e) => setCustomerName(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>
      </div>

      <div className="flex justify-end mt-4">
        <button className="btn btn-primary" onClick={handleSearch}>
          搜索
        </button>
      </div>
    </div>
  );
}

export { STATUS_DISPLAY };

import { useState } from "react";

export interface FilterField {
  key: string;
  label: string;
  type: "text" | "select" | "date" | "daterange" | "multiselect";
  options?: { value: string; label: string }[];
  placeholder?: string;
}

interface FilterBarProps {
  fields: FilterField[];
  onFilter: (filters: Record<string, string>) => void;
  onReset: () => void;
  initialFilters?: Record<string, string>;
}

export function FilterBar({
  fields,
  onFilter,
  onReset,
  initialFilters = {},
}: FilterBarProps) {
  const [filters, setFilters] = useState<Record<string, string>>(initialFilters);
  const [isExpanded, setIsExpanded] = useState(false);

  const handleChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onFilter(filters);
  };

  const handleReset = () => {
    setFilters({});
    onReset();
  };

  const visibleFields = isExpanded ? fields : fields.slice(0, 4);
  const hasMore = fields.length > 4;

  const renderField = (field: FilterField) => {
    const value = filters[field.key] || "";

    switch (field.type) {
      case "select":
        return (
          <select
            key={field.key}
            value={value}
            onChange={(e) => handleChange(field.key, e.target.value)}
            className="input-field text-sm"
          >
            <option value="">{field.placeholder || `请选择${field.label}`}</option>
            {field.options?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        );
      case "date":
        return (
          <input
            key={field.key}
            type="date"
            value={value}
            onChange={(e) => handleChange(field.key, e.target.value)}
            className="input-field text-sm"
            placeholder={field.placeholder}
          />
        );
      case "daterange":
        return (
          <div key={field.key} className="flex items-center gap-2">
            <input
              type="date"
              value={filters[`${field.key}_start`] || ""}
              onChange={(e) => handleChange(`${field.key}_start`, e.target.value)}
              className="input-field text-sm flex-1"
              placeholder="开始日期"
            />
            <span className="text-gray-500">至</span>
            <input
              type="date"
              value={filters[`${field.key}_end`] || ""}
              onChange={(e) => handleChange(`${field.key}_end`, e.target.value)}
              className="input-field text-sm flex-1"
              placeholder="结束日期"
            />
          </div>
        );
      default:
        return (
          <input
            key={field.key}
            type="text"
            value={value}
            onChange={(e) => handleChange(field.key, e.target.value)}
            className="input-field text-sm"
            placeholder={field.placeholder || `请输入${field.label}`}
          />
        );
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 mb-4">
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleFields.map((field) => (
            <div key={field.key} className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700">
                {field.label}
              </label>
              {renderField(field)}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
          {hasMore && (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1"
            >
              {isExpanded ? "收起筛选" : "更多筛选"}
              <svg
                className={`w-4 h-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          )}
          {!hasMore && <div></div>}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="btn-secondary text-sm px-4 py-2"
            >
              重置
            </button>
            <button type="submit" className="btn-primary text-sm px-6 py-2">
              筛选
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

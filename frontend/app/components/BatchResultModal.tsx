import { useEffect } from "react";
import clsx from "clsx";
import type { BatchUpdateResultItem, BatchImportResultItem } from "~/utils/types";

type BatchResultModalProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  results: BatchUpdateResultItem[] | BatchImportResultItem[];
};

export default function BatchResultModal({
  open,
  onClose,
  title = "批量操作结果",
  results,
}: BatchResultModalProps) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  const total = results.length;
  const success = results.filter((r) => r.success).length;
  const failed = total - success;
  const successRate = total > 0 ? Math.round((success / total) * 100) : 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content w-[90vw] max-w-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="p-5 border-b border-gray-100 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="p-5 border-b border-gray-100">
          <div className="grid grid-cols-3 gap-4 mb-4">
            <div className="p-4 bg-gray-50 rounded-xl text-center">
              <p className="text-2xl font-bold text-gray-800">{total}</p>
              <p className="text-xs text-gray-500 mt-0.5">总数</p>
            </div>
            <div className="p-4 bg-green-50 rounded-xl text-center">
              <p className="text-2xl font-bold text-green-600">{success}</p>
              <p className="text-xs text-gray-500 mt-0.5">成功</p>
            </div>
            <div className="p-4 bg-red-50 rounded-xl text-center">
              <p className="text-2xl font-bold text-red-600">{failed}</p>
              <p className="text-xs text-gray-500 mt-0.5">失败</p>
            </div>
          </div>

          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={clsx(
                "h-full transition-all duration-500",
                successRate >= 80
                  ? "bg-green-500"
                  : successRate >= 50
                  ? "bg-yellow-500"
                  : "bg-red-500"
              )}
              style={{ width: `${successRate}%` }}
            ></div>
          </div>
          <p className="text-xs text-gray-500 mt-2 text-center">
            成功率 <span className="font-medium text-gray-700">{successRate}%</span>
          </p>
        </div>

        <div className="flex-1 overflow-auto p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-gray-700">明细列表</p>
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500"></span>
                成功
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                失败
              </span>
            </div>
          </div>

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-16">
                    行/ID
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">
                    记录编号
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600 w-20">
                    状态
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">
                    原因/消息
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-gray-400 text-sm">
                      无数据
                    </td>
                  </tr>
                ) : (
                  results.map((item, idx) => (
                    <tr
                      key={idx}
                      className={clsx(
                        "border-b border-gray-100 last:border-b-0",
                        !item.success && "bg-red-50/50"
                      )}
                    >
                      <td className="px-4 py-3 text-sm text-gray-500 font-mono">
                        {("row" in item ? item.row : item.id) ?? idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm">
                          {item.recordNo && (
                            <p className="font-mono text-xs text-gray-700">{item.recordNo}</p>
                          )}
                          {!item.recordNo && item.id && (
                            <p className="font-mono text-xs text-gray-700">{String(item.id)}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {item.success ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700 border border-green-200">
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                            成功
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700 border border-red-200">
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M6 18L18 6M6 6l12 12"
                              />
                            </svg>
                            失败
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {item.error || (item.success ? "操作成功" : "操作失败")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-5 border-t border-gray-100 flex items-center justify-end gap-2">
          <button onClick={onClose} className="btn btn-primary">
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

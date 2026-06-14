import { useEffect } from "react";
import clsx from "clsx";
import type { BatchUpdateResultItem, BatchImportResultItem } from "~/utils/types";

type BatchResultModalProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  results: BatchUpdateResultItem[] | BatchImportResultItem[];
};

const FlagBadge = ({ flag, label, color }: { flag: boolean | undefined; label: string; color: string }) => {
  if (!flag) return null;
  const colorMap: Record<string, string> = {
    orange: "bg-orange-100 text-orange-700 border-orange-200",
    red: "bg-red-100 text-red-700 border-red-200",
    purple: "bg-purple-100 text-purple-700 border-purple-200",
    blue: "bg-blue-100 text-blue-700 border-blue-200",
  };
  return (
    <span className={clsx(
      "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border",
      colorMap[color] || colorMap.blue
    )}>
      {label}
    </span>
  );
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
      <div className="modal-content w-[95vw] max-w-5xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="p-5 border-b border-gray-100 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">{title}</h2>
            <p className="text-xs text-gray-500 mt-1">失败条目可根据下方原因和留痕编号重试追溯</p>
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

        <div className="p-5 border-b border-gray-100 shrink-0">
          <div className="grid grid-cols-5 gap-3 mb-4">
            <div className="p-3 bg-gray-50 rounded-xl text-center">
              <p className="text-xl font-bold text-gray-800">{total}</p>
              <p className="text-xs text-gray-500 mt-0.5">总数</p>
            </div>
            <div className="p-3 bg-green-50 rounded-xl text-center">
              <p className="text-xl font-bold text-green-600">{success}</p>
              <p className="text-xs text-gray-500 mt-0.5">成功</p>
            </div>
            <div className="p-3 bg-red-50 rounded-xl text-center">
              <p className="text-xl font-bold text-red-600">{failed}</p>
              <p className="text-xs text-gray-500 mt-0.5">失败</p>
            </div>
            <div className="p-3 bg-orange-50 rounded-xl text-center">
              <p className="text-xl font-bold text-orange-600">
                {results.filter((r) => "flags" in r && r.flags?.duplicate).length}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">重复</p>
            </div>
            <div className="p-3 bg-purple-50 rounded-xl text-center">
              <p className="text-xl font-bold text-purple-600">
                {results.filter((r) => "flags" in r && r.flags?.override).length}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">覆盖</p>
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
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500"></span>成功
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>失败
              </span>
              <span className="inline-flex items-center gap-1">
                <FlagBadge flag={true} label="重复" color="orange" />
              </span>
              <span className="inline-flex items-center gap-1">
                <FlagBadge flag={true} label="冲突" color="red" />
              </span>
              <span className="inline-flex items-center gap-1">
                <FlagBadge flag={true} label="覆盖" color="purple" />
              </span>
            </div>
          </div>

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200 sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600 w-20">
                    行/ID
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600">
                    记录编号
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600 w-20">
                    结果
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600 w-32">
                    差异标记
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600 w-36">
                    留痕编号
                  </th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600">
                    失败原因 / 消息
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">
                      无数据
                    </td>
                  </tr>
                ) : (
                  results.map((item, idx) => {
                    const flags = ("flags" in item ? item.flags : undefined) || {};
                    const processLogId = "processLogId" in item ? item.processLogId : undefined;
                    const auditNoteId = "auditNoteId" in item ? item.auditNoteId : undefined;
                    return (
                      <tr
                        key={idx}
                        className={clsx(
                          "border-b border-gray-100 last:border-b-0 align-top",
                          !item.success && "bg-red-50/30"
                        )}
                      >
                        <td className="px-3 py-2.5 text-sm text-gray-500 font-mono">
                          {("row" in item ? item.row : item.id) ?? idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-sm">
                            {item.recordNo && (
                              <p className="font-mono text-xs text-gray-700">{item.recordNo}</p>
                            )}
                            {!item.recordNo && item.id && (
                              <p className="font-mono text-xs text-gray-700">{String(item.id)}</p>
                            )}
                            {!item.recordNo && !item.id && (
                              <p className="text-xs text-gray-400">-</p>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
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
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1 items-center min-h-[24px]">
                            <FlagBadge flag={flags.duplicate} label="重复" color="orange" />
                            <FlagBadge flag={flags.conflict} label="冲突" color="red" />
                            <FlagBadge flag={flags.override} label="覆盖" color="purple" />
                            {!flags.duplicate && !flags.conflict && !flags.override && (
                              <span className="text-xs text-gray-400">-</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="space-y-0.5">
                            {processLogId ? (
                              <p className="font-mono text-[11px] text-gray-700">
                                <span className="text-gray-400">LOG#</span>{processLogId}
                              </p>
                            ) : (
                              <p className="text-[11px] text-gray-400">LOG#-</p>
                            )}
                            {auditNoteId ? (
                              <p className="font-mono text-[11px] text-gray-700">
                                <span className="text-gray-400">AUD#</span>{auditNoteId}
                              </p>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-sm">
                          {item.error ? (
                            <p className="text-red-600 break-all whitespace-pre-line leading-relaxed">
                              {item.error}
                            </p>
                          ) : (
                            <p className="text-green-700">
                              操作成功
                              {"fromStatus" in item && item.fromStatus && " → " + item.toStatus
                                ? `（${item.fromStatus} → ${item.toStatus}）`
                                : ""}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-5 border-t border-gray-100 flex items-center justify-between shrink-0">
          <p className="text-xs text-gray-500">
            注：失败条目可按「记录编号」重新导出修正后重试，留痕编号（LOG# / AUD#）可用于后台直接追溯责任
          </p>
          <button onClick={onClose} className="btn btn-primary">
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

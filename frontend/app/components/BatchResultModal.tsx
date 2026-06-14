import { useState, useEffect } from "react";
import type { BatchProcessResult } from "~/utils/types";
import { getStatusName, getStatusColor } from "~/utils/helpers";

interface BatchResultModalProps {
  isOpen: boolean;
  title?: string;
  results: BatchProcessResult[];
  onClose: () => void;
  onRetry?: (failedItems: BatchProcessResult[]) => void;
  onExport?: (results: BatchProcessResult[]) => void;
}

export function BatchResultModal({
  isOpen,
  title = "批量处理结果",
  results,
  onClose,
  onRetry,
  onExport,
}: BatchResultModalProps) {
  const [activeTab, setActiveTab] = useState<"all" | "success" | "failed">("all");

  const totalCount = results.length;
  const successCount = results.filter((r) => r.success).length;
  const failedCount = results.filter((r) => !r.success).length;
  const failedItems = results.filter((r) => !r.success);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getFilteredResults = () => {
    switch (activeTab) {
      case "success":
        return results.filter((r) => r.success);
      case "failed":
        return results.filter((r) => !r.success);
      default:
        return results;
    }
  };

  const filteredResults = getFilteredResults();

  const handleRetry = () => {
    if (onRetry && failedItems.length > 0) {
      onRetry(failedItems);
    }
  };

  const handleExport = () => {
    if (onExport) {
      const exportData = results.map((r) => ({
        预约单号: r.appointment_no,
        访客姓名: r.visitor_name,
        处理结果: r.success ? "成功" : "失败",
        新状态: r.new_status_name || "",
        错误原因: r.error || "",
        错误详情: r.error_detail || "",
        需补正方: r.correction_required || "",
      }));

      const csvContent = [
        Object.keys(exportData[0]).join(","),
        ...exportData.map((row) =>
          Object.values(row).map((v) => `"${v}"`).join(",")
        ),
      ].join("\n");

      const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `批量处理结果_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();

      onExport(results);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      ></div>
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-4xl mx-4 max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
            <button
              onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 transition-colors">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white rounded-xl p-4 text-center border border-gray-200">
              <p className="text-sm text-gray-500 mb-1">处理总数</p>
              <p className="text-3xl font-bold text-gray-900">{totalCount}</p>
            </div>
            <div className="bg-white rounded-xl p-4 text-center border border-green-200">
              <p className="text-sm text-gray-500 mb-1">成功</p>
              <p className="text-3xl font-bold text-green-600">{successCount}</p>
            </div>
            <div className="bg-white rounded-xl p-4 text-center border border-red-200">
              <p className="text-sm text-gray-500 mb-1">失败</p>
              <p className="text-3xl font-bold text-red-600">{failedCount}</p>
            </div>
          </div>
          {totalCount > 0 && (
            <div className="mt-4">
              <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 transition-all duration-500"
                  style={{ width: `${(successCount / totalCount) * 100}%`}
                ></div>
              </div>
              <p className="text-xs text-gray-500 mt-1 text-center">
                成功率: {((successCount / totalCount * 100).toFixed(1)}%
              </p>
            </div>
          )}
        </div>

        <div className="px-6 py-3 bg-white border-b border-gray-200">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("all")}
              className={`px-4 py-2 text-sm rounded-lg transition-colors ${
                activeTab === "all"
                  ? "bg-primary-100 text-primary-700 font-medium"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              全部 ({totalCount})
            </button>
            <button
              onClick={() => setActiveTab("success")}
              className={`px-4 py-2 text-sm rounded-lg transition-colors ${
                activeTab === "success"
                  ? "bg-green-100 text-green-700 font-medium"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              成功 ({successCount})
            </button>
            <button
              onClick={() => setActiveTab("failed")}
              className={`px-4 py-2 text-sm rounded-lg transition-colors ${
                activeTab === "failed"
                  ? "bg-red-100 text-red-700 font-medium"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              失败 ({failedCount})
            </button>
          </div>
        </div>

        <div className="px-6 py-4 overflow-y-auto" style={{ maxHeight: "40vh" }}>
          {filteredResults.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
            <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p>暂无数据</p>
          </div>
          ) : (
            <div className="space-y-3">
              {filteredResults.map((result) => (
              <div
                key={result.id}
                className={`rounded-xl border p-4 ${
                  result.success
                    ? "bg-green-50 border-green-200"
                    : "bg-red-50 border-red-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {result.success ? (
                        <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                          <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                      ) : (
                        <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                          <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-gray-900">{result.appointment_no}</span>
                          <span className="text-gray-600">-</span>
                          <span className="text-gray-700">{result.visitor_name}</span>
                        </div>
                        {result.success && result.new_status && (
                          <div className="flex items-center gap-1 mt-1">
                            <span className="text-xs text-gray-500">新状态：</span>
                            <span className={`px-2 py-0.5 rounded-full text-xs ${getStatusColor(result.new_status)}`}>
                              {result.new_status_name || getStatusName(result.new_status)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                    {!result.success && (
                      <div className="ml-11 space-y-2">
                        {result.error && (
                          <div className="text-sm text-red-700">
                            <span className="font-medium">错误原因：</span>
                            {result.error}
                          </div>
                        )}
                        {result.error_detail && (
                          <div className="text-sm text-red-600">
                            <span className="font-medium">错误详情：</span>
                            {result.error_detail}
                          </div>
                        )}
                        {result.correction_required && (
                          <div className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 text-xs rounded-lg">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            需 {result.correction_required} 补正
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-sm text-gray-500">
                    {result.success ? (
                      <span className="text-green-600 font-medium">成功</span>
                    ) : (
                      <span className="text-red-600 font-medium">失败</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <button
            onClick={handleExport}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            导出结果
          </button>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              关闭
            </button>
            {failedCount > 0 && onRetry && (
              <button
                onClick={handleRetry}
                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                重试失败项 ({failedCount})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
}

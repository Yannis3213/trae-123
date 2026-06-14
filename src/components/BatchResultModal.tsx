import { CheckCircle, XCircle, X, Clock, Lock, RefreshCw, FileText } from 'lucide-react';
import type { BatchResult } from '../../shared/types';

interface BatchResultModalProps {
  results: BatchResult[];
  onClose: () => void;
}

function getFailureIcon(reason: string | null) {
  if (!reason) return null;
  if (reason.includes('时限超期')) {
    return <Clock size={16} className="text-red-600 shrink-0" />;
  }
  if (reason.includes('权限不足')) {
    return <Lock size={16} className="text-amber-600 shrink-0" />;
  }
  if (reason.includes('状态冲突')) {
    return <RefreshCw size={16} className="text-blue-600 shrink-0" />;
  }
  if (reason.includes('附件') || reason.includes('材料')) {
    return <FileText size={16} className="text-purple-600 shrink-0" />;
  }
  return null;
}

export default function BatchResultModal({ results, onClose }: BatchResultModalProps) {
  const successCount = results.filter((r) => r.success).length;
  const failCount = results.length - successCount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-800">批量处理结果</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200">
          <div className="text-sm font-medium text-gray-700">
            共<span className="text-gray-900 mx-1">{results.length}</span>条：
            <span className="text-green-600 mx-1">成功{successCount}条</span>，
            <span className="text-red-600 mx-1">失败{failCount}条</span>
          </div>
        </div>

        {failCount > 0 && (
          <div className="px-6 py-2 border-b border-gray-100">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              <span className="font-medium">图例：</span>
              <span className="inline-flex items-center gap-1">
                <Clock size={14} className="text-red-600" /> 时限超期
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock size={14} className="text-amber-600" /> 权限不足
              </span>
              <span className="inline-flex items-center gap-1">
                <RefreshCw size={14} className="text-blue-600" /> 状态冲突
              </span>
              <span className="inline-flex items-center gap-1">
                <FileText size={14} className="text-purple-600" /> 附件/材料
              </span>
            </div>
          </div>
        )}

        <div className="px-6 pb-4 pt-2 max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-2 text-gray-500 font-medium w-10"></th>
                <th className="text-left py-2 text-gray-500 font-medium">编号</th>
                <th className="text-left py-2 text-gray-500 font-medium">结果</th>
                <th className="text-left py-2 text-gray-500 font-medium">说明</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => {
                const icon = r.success ? null : getFailureIcon(r.reason);
                return (
                  <tr key={i} className="border-b border-gray-50">
                    <td className="py-2 w-10">
                      {icon}
                    </td>
                    <td className="py-2 text-gray-700 font-mono text-xs">{r.recordNo}</td>
                    <td className="py-2">
                      {r.success ? (
                        <span className="inline-flex items-center gap-1 text-green-600">
                          <CheckCircle size={14} /> 成功
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600">
                          <XCircle size={14} /> 失败
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-gray-500 text-xs">{r.reason || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700 transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

import { CheckCircle, XCircle, X } from 'lucide-react';
import type { BatchResult } from '../../shared/types';

interface BatchResultModalProps {
  results: BatchResult[];
  onClose: () => void;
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

        <div className="px-6 py-3 flex gap-4 text-sm">
          <span className="text-green-600 font-medium">
            成功: {successCount}
          </span>
          <span className="text-red-600 font-medium">
            失败: {failCount}
          </span>
        </div>

        <div className="px-6 pb-4 max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-2 text-gray-500 font-medium">编号</th>
                <th className="text-left py-2 text-gray-500 font-medium">结果</th>
                <th className="text-left py-2 text-gray-500 font-medium">说明</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className="border-b border-gray-50">
                  <td className="py-2 text-gray-700">{r.recordNo}</td>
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
                  <td className="py-2 text-gray-500">{r.reason || '-'}</td>
                </tr>
              ))}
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

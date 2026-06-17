import { X, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { BatchResult, EXCEPTION_REASON_LABELS } from '../types';
import { useApplicationStore } from '../store/applicationStore';

export function BatchResultModal() {
  const { batchResult, clearBatchResult } = useApplicationStore();

  if (!batchResult) return null;

  const getReasonIcon = (reason: string) => {
    switch (reason) {
      case 'missing_evidence':
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case 'unauthorized':
        return <XCircle className="w-4 h-4 text-red-500" />;
      case 'old_version':
        return <AlertTriangle className="w-4 h-4 text-orange-500" />;
      case 'status_conflict':
        return <XCircle className="w-4 h-4 text-red-500" />;
      default:
        return <XCircle className="w-4 h-4 text-gray-500" />;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden animate-slide-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-primary-700 text-white">
          <h2 className="font-display text-xl font-bold">批量处理结果</h2>
          <button
            onClick={clearBatchResult}
            className="p-1 hover:bg-primary-800 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-4 bg-green-50 rounded-lg text-center">
              <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-green-700">{batchResult.success.length}</p>
              <p className="text-sm text-green-600">处理成功</p>
            </div>
            <div className="p-4 bg-red-50 rounded-lg text-center">
              <XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-red-700">{batchResult.failed.length}</p>
              <p className="text-sm text-red-600">处理失败</p>
            </div>
          </div>

          {batchResult.success.length > 0 && (
            <div className="mb-6">
              <h3 className="font-medium text-gray-900 mb-2">成功列表</h3>
              <div className="space-y-1">
                {batchResult.success.map((id) => (
                  <div key={id} className="flex items-center gap-2 p-2 bg-green-50 rounded text-sm">
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-green-700">{id}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {batchResult.failed.length > 0 && (
            <div>
              <h3 className="font-medium text-gray-900 mb-2">失败列表</h3>
              <div className="space-y-2">
                {batchResult.failed.map((failure) => (
                  <div
                    key={failure.id}
                    className="flex items-start gap-2 p-3 bg-red-50 rounded-lg text-sm"
                  >
                    {getReasonIcon(failure.reason)}
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">{failure.id}</span>
                        <span className="px-1.5 py-0.5 bg-red-200 text-red-700 text-xs rounded">
                          {EXCEPTION_REASON_LABELS[failure.reason]}
                        </span>
                      </div>
                      <p className="text-red-600 mt-0.5">{failure.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end mt-6 pt-4 border-t border-gray-200">
            <button
              onClick={clearBatchResult}
              className="px-6 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors"
            >
              确定
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

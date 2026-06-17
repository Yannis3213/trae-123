import React from 'react';
import { X, CheckCircle, AlertCircle } from 'lucide-react';
import { BatchResult, ERROR_LABELS } from '@/types';

interface BatchResultToastProps {
  results: BatchResult[];
  onClose: () => void;
}

export const BatchResultToast: React.FC<BatchResultToastProps> = ({ results, onClose }) => {
  const successCount = results.filter(r => r.success).length;
  const failCount = results.length - successCount;

  return (
    <div className="fixed bottom-6 right-6 w-96 bg-white rounded-xl shadow-2xl border border-gray-100 animate-slide-in-right z-50">
      <div className="p-4 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
            failCount === 0 ? 'bg-green-100' : 'bg-orange-100'
          }`}>
            {failCount === 0 ? (
              <CheckCircle className="w-5 h-5 text-green-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-orange-600" />
            )}
          </div>
          <div>
            <div className="font-medium">批量处理结果</div>
            <div className="text-xs text-gray-500">
              成功 {successCount} 条，失败 {failCount} 条
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      
      <div className="max-h-64 overflow-y-auto p-2">
        {results.map((result) => (
          <div
            key={result.appointmentId}
            className="p-3 rounded-lg mb-2 last:mb-0"
            style={{ backgroundColor: result.success ? '#f0fdf4' : '#fef2f2' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                预约记录 {result.appointmentId}
              </span>
              {result.success ? (
                <span className="text-xs text-green-600 font-medium">成功</span>
              ) : (
                <span className="text-xs text-red-600 font-medium">失败</span>
              )}
            </div>
            {!result.success && result.errorCode && (
              <div className="text-xs text-red-500 mt-1">
                {ERROR_LABELS[result.errorCode] || result.errorMessage}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

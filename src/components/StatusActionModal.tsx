import React, { useState } from 'react';
import { X } from 'lucide-react';
import { AppointmentStatus, STATUS_LABELS } from '@/types';
import { api } from '@/utils/api';

interface StatusActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  appointmentId: string;
  currentStatus: AppointmentStatus;
  targetStatus: AppointmentStatus;
  version: number;
  onSuccess: () => void;
}

export const StatusActionModal: React.FC<StatusActionModalProps> = ({
  isOpen,
  onClose,
  appointmentId,
  currentStatus,
  targetStatus,
  version,
  onSuccess,
}) => {
  const [remark, setRemark] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.updateStatus(
        appointmentId,
        targetStatus,
        remark,
        version
      ) as { success: boolean; errorCode?: string; errorMessage?: string };
      
      if (result.success) {
        onSuccess();
        onClose();
        setRemark('');
      } else {
        setError(result.errorMessage || '操作失败');
      }
    } catch (e: any) {
      setError(e.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 animate-scale-in">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">状态变更确认</h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="mb-4">
          <div className="flex items-center gap-3 mb-4">
            <span className="px-3 py-1 bg-gray-100 rounded-full text-sm">
              {STATUS_LABELS[currentStatus]}
            </span>
            <span className="text-gray-400">→</span>
            <span className="px-3 py-1 bg-primary-100 text-primary-600 rounded-full text-sm">
              {STATUS_LABELS[targetStatus]}
            </span>
          </div>
          
          <label className="block text-sm font-medium text-gray-700 mb-2">
            处理备注
          </label>
          <textarea
            className="input-field resize-none h-24"
            placeholder="请输入处理备注信息..."
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
          />
        </div>
        
        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
            {error}
          </div>
        )}
        
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="btn-secondary flex-1"
            disabled={loading}
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            className="btn-primary flex-1"
            disabled={loading}
          >
            {loading ? '处理中...' : '确认提交'}
          </button>
        </div>
      </div>
    </div>
  );
};

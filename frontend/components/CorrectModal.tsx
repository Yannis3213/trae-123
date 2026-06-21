'use client';

import { useState } from 'react';
import { X, FileEdit, ArrowLeft, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CorrectTarget = 'adjust' | 'dept_confirm' | 'register';

interface CorrectModalProps {
  open: boolean;
  onClose: () => void;
  docId: string;
  rejectNode?: CorrectTarget | 'other';
  onConfirm: (data: { action: string }) => Promise<void> | void;
}

const targets: { key: CorrectTarget; label: string; desc: string }[] = [
  { key: 'adjust', label: '返回预算调整', desc: '由预算调整员重新处理调整意见' },
  { key: 'dept_confirm', label: '返回部门确认', desc: '由部门确认人重新确认' },
  { key: 'register', label: '返回登记', desc: '由登记员重新进行登记' },
];

export default function CorrectModal({
  open,
  onClose,
  rejectNode,
  onConfirm,
}: CorrectModalProps) {
  const [target, setTarget] = useState<CorrectTarget>('adjust');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const targetToAction = (t: CorrectTarget): string => {
    const map: Record<CorrectTarget, string> = {
      adjust: 'adjust',
      dept_confirm: 'dept',
      register: 'register',
    };
    return map[t];
  };

  const handleSubmit = async () => {
    if (!reason.trim()) {
      alert('请填写补正原因');
      return;
    }
    setLoading(true);
    try {
      await onConfirm({ action: targetToAction(target) });
      setReason('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-orange-500 to-amber-600 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3 text-white">
            <FileEdit className="h-6 w-6" />
            <h2 className="text-lg font-bold">补正处理</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 transition-colors text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {rejectNode && (
            <div className="flex items-start gap-3 p-4 bg-red-50/70 rounded-xl border border-red-100">
              <AlertTriangle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
              <div className="text-sm">
                <p className="font-medium text-red-700 mb-1">单据已被退回</p>
                <p className="text-red-600/80">
                  请根据各节点的异常说明进行补正，选择要返回的节点重新处理。
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              选择返回节点 <span className="text-red-500">*</span>
            </label>
            <div className="space-y-2">
              {targets.map((t) => {
                const active = target === t.key;
                return (
                  <button
                    key={t.key}
                    onClick={() => setTarget(t.key)}
                    className={cn(
                      'w-full text-left p-4 rounded-xl border-2 transition-all',
                      active
                        ? 'border-orange-400 bg-orange-50/60 shadow-sm'
                        : 'border-gray-100 bg-gray-50/40 hover:bg-gray-50 hover:border-gray-200'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'w-9 h-9 rounded-lg flex items-center justify-center',
                          active
                            ? 'bg-orange-500 text-white'
                            : 'bg-gray-200 text-gray-500'
                        )}
                      >
                        {active ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <ArrowLeft className="h-5 w-5" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p
                          className={cn(
                            'font-medium',
                            active ? 'text-orange-700' : 'text-gray-800'
                          )}
                        >
                          {t.label}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">{t.desc}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              补正原因说明 <span className="text-red-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              placeholder="请详细说明补正内容和原因，方便相关处理人了解..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-white transition-colors"
          >
            取消
          </button>
          <button
            disabled={loading}
            onClick={handleSubmit}
            className="px-5 py-2 bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-lg text-sm font-medium hover:shadow-lg transition-all disabled:opacity-50"
          >
            {loading ? '提交中...' : '确认补正'}
          </button>
        </div>
      </div>
    </div>
  );
}

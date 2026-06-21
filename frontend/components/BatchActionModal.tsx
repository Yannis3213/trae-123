'use client';

import { useState } from 'react';
import { X, Layers, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { BatchProcessRequest, BatchFailedItem, RoleEnum } from '@/lib/types';
import { cn, roleToText } from '@/lib/utils';

export type BatchAction = 'adjust' | 'dept_confirm' | 'register' | 'approve';

interface BatchActionModalProps {
  open: boolean;
  onClose: () => void;
  selectedIds: string[];
  currentRole: RoleEnum;
  onConfirm: (req: BatchProcessRequest) => Promise<{
    success_count: number;
    failed_count: number;
    failed_items: BatchFailedItem[];
  } | void>;
}

const actionMeta: Record<
  BatchAction,
  { label: string; allowedRoles: RoleEnum[]; color: string }
> = {
  adjust: {
    label: '批量预算调整',
    allowedRoles: ['budget_adjuster', 'admin'],
    color: 'blue',
  },
  dept_confirm: {
    label: '批量部门确认',
    allowedRoles: ['dept_confirmer', 'admin'],
    color: 'indigo',
  },
  register: {
    label: '批量登记',
    allowedRoles: ['registrar', 'admin'],
    color: 'purple',
  },
  approve: {
    label: '批量审批生效',
    allowedRoles: ['admin'],
    color: 'green',
  },
};

export default function BatchActionModal({
  open,
  onClose,
  selectedIds,
  currentRole,
  onConfirm,
}: BatchActionModalProps) {
  const [action, setAction] = useState<BatchAction>('adjust');
  const [opinion, setOpinion] = useState('');
  const [evidence, setEvidence] = useState('');
  const [pass, setPass] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: number;
    failed: number;
    items: BatchFailedItem[];
  } | null>(null);

  if (!open) return null;

  const availableActions = (Object.keys(actionMeta) as BatchAction[]).filter((a) =>
    actionMeta[a].allowedRoles.includes(currentRole)
  );

  const reset = () => {
    setOpinion('');
    setEvidence('');
    setPass(true);
    setResult(null);
    setLoading(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (selectedIds.length === 0) return;
    if (action !== 'approve' && !opinion.trim()) {
      alert('请输入处理意见');
      return;
    }
    setLoading(true);
    try {
      const res = await onConfirm({
        action,
        ids: selectedIds,
        opinion: opinion.trim() || undefined,
        evidence: evidence.trim() || undefined,
        pass,
      });
      if (res) {
        setResult({
          success: res.success_count,
          failed: res.failed_count,
          items: res.failed_items,
        });
      } else {
        setResult({ success: selectedIds.length, failed: 0, items: [] });
      }
    } catch (err: any) {
      alert(err.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  const colorClass =
    actionMeta[action].color === 'green'
      ? 'from-green-500 to-emerald-600'
      : actionMeta[action].color === 'purple'
      ? 'from-purple-500 to-violet-600'
      : actionMeta[action].color === 'indigo'
      ? 'from-indigo-500 to-blue-600'
      : 'from-blue-500 to-primary-600';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm"
        onClick={handleClose}
      />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden animate-in">
        <div className={`bg-gradient-to-r ${colorClass} px-6 py-4 flex items-center justify-between`}>
          <div className="flex items-center gap-3 text-white">
            <Layers className="h-6 w-6" />
            <h2 className="text-lg font-bold">
              {result ? '批量处理结果' : actionMeta[action].label}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-white/20 transition-colors text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 max-h-[70vh] overflow-auto">
          {!result ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between p-3 bg-blue-50/60 rounded-lg border border-blue-100">
                <span className="text-sm text-gray-600">已选单据数</span>
                <span className="text-lg font-bold text-primary-600">
                  {selectedIds.length} 份
                </span>
              </div>

              {availableActions.length > 1 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    操作类型
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {availableActions.map((a) => (
                      <button
                        key={a}
                        onClick={() => setAction(a)}
                        className={cn(
                          'px-3 py-2 rounded-lg text-sm font-medium border transition-all',
                          action === a
                            ? 'bg-primary-600 text-white border-primary-600'
                            : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                        )}
                      >
                        {actionMeta[a].label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5">
                    当前角色：{roleToText(currentRole)}
                  </p>
                </div>
              )}

              {action !== 'approve' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    处理意见 <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={opinion}
                    onChange={(e) => setOpinion(e.target.value)}
                    rows={3}
                    placeholder="请输入批量处理意见，将应用于所有选中单据..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                  />
                </div>
              )}

              {action !== 'approve' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    证据链接（可选）
                  </label>
                  <input
                    value={evidence}
                    onChange={(e) => setEvidence(e.target.value)}
                    placeholder="统一证据URL"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  处理结果
                </label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPass(true)}
                    className={cn(
                      'flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium border transition-colors',
                      pass
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    )}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    批量通过
                  </button>
                  <button
                    onClick={() => setPass(false)}
                    className={cn(
                      'flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium border transition-colors',
                      !pass
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    )}
                  >
                    <AlertCircle className="h-4 w-4" />
                    批量退回
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-green-50 rounded-xl p-4 border border-green-100 text-center">
                  <CheckCircle2 className="h-8 w-8 mx-auto text-green-600 mb-2" />
                  <p className="text-2xl font-bold text-green-700">{result.success}</p>
                  <p className="text-xs text-green-600 mt-0.5">处理成功</p>
                </div>
                <div className="bg-red-50 rounded-xl p-4 border border-red-100 text-center">
                  <AlertCircle className="h-8 w-8 mx-auto text-red-600 mb-2" />
                  <p className="text-2xl font-bold text-red-700">{result.failed}</p>
                  <p className="text-xs text-red-600 mt-0.5">处理失败</p>
                </div>
              </div>

              {result.items.length > 0 && (
                <div className="bg-gray-50 rounded-xl border border-gray-100 overflow-hidden">
                  <div className="px-4 py-2 border-b border-gray-100 text-xs font-medium text-gray-600">
                    失败详情
                  </div>
                  <ul className="divide-y divide-gray-100 max-h-48 overflow-auto">
                    {result.items.map((item, idx) => (
                      <li key={idx} className="px-4 py-2 text-xs">
                        <div className="flex items-start gap-2">
                          <span className="font-mono text-primary-600 flex-shrink-0">
                            {item.id}
                          </span>
                          <span className="text-red-600">{item.reason}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
          {!result ? (
            <>
              <button
                onClick={handleClose}
                className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-white transition-colors"
              >
                取消
              </button>
              <button
                disabled={loading || selectedIds.length === 0}
                onClick={handleSubmit}
                className={`px-5 py-2 bg-gradient-to-r ${colorClass} text-white rounded-lg text-sm font-medium hover:shadow-lg transition-all disabled:opacity-50`}
              >
                {loading ? '处理中...' : `确认${actionMeta[action].label.replace('批量', '')}`}
              </button>
            </>
          ) : (
            <button
              onClick={handleClose}
              className="px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors"
            >
              完成
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

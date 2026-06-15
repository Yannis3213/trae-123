'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import type { Section } from '../lib/types';
import { SECTION_LABELS } from '../lib/types';

interface Props {
  formId: string;
  currentSection: Section;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AdvanceFormDialog({ formId, currentSection, onClose, onSuccess }: Props) {
  const [action, setAction] = useState<'approve' | 'reject' | 'return'>('approve');
  const [comment, setComment] = useState('');
  const [advisorName, setAdvisorName] = useState('农技员李老师');
  const [treatmentAdvice, setTreatmentAdvice] = useState('');
  const [recheckerName, setRecheckerName] = useState('田间管理员小王');
  const [recheckResult, setRecheckResult] = useState('');
  const [isPassed, setIsPassed] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const nextSection =
    currentSection === 'report'
      ? 'treatment'
      : currentSection === 'treatment'
      ? 'recheck'
      : 'recheck';

  const showTreatmentFields = currentSection === 'report' && action === 'approve';
  const showRecheckFields = (currentSection === 'treatment' || currentSection === 'recheck') && action === 'approve';

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      const data: any = { action, comment };
      if (showTreatmentFields) {
        data.advisor_name = advisorName;
        data.treatment_advice = treatmentAdvice;
      }
      if (showRecheckFields) {
        data.rechecker_name = recheckerName;
        data.recheck_result = recheckResult;
        data.is_passed = isPassed;
      }
      await api.advanceForm(formId, data);
      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  const ACTION_LABELS = { approve: '通过', reject: '驳回', return: '退回补正' };
  const ACTION_COLORS = {
    approve: 'bg-status-complete hover:bg-green-700',
    reject: 'bg-status-failed hover:bg-red-700',
    return: 'bg-accent hover:bg-amber-700',
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-md mx-4 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-text-primary">
            办理审核 - {SECTION_LABELS[currentSection]}段
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4 max-h-[60vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>
          )}

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-2">操作类型</label>
            <div className="flex gap-2">
              {(Object.entries(ACTION_LABELS) as [string, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setAction(key as any)}
                  className={`px-4 py-2 rounded-lg text-white text-sm font-medium transition-colors ${
                    action === key ? ACTION_COLORS[key as keyof typeof ACTION_COLORS] : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {showTreatmentFields && (
            <>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1">农技员姓名</label>
                <input value={advisorName} onChange={e => setAdvisorName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="农技员姓名" />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1">处置建议 *</label>
                <textarea value={treatmentAdvice} onChange={e => setTreatmentAdvice(e.target.value)} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none" placeholder="请输入详细的处置建议" />
              </div>
            </>
          )}

          {showRecheckFields && (
            <>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1">复查人姓名</label>
                <input value={recheckerName} onChange={e => setRecheckerName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="复查人姓名" />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1">复查结果 *</label>
                <textarea value={recheckResult} onChange={e => setRecheckResult(e.target.value)} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none" placeholder="请输入复查结果" />
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="isPassed" checked={isPassed} onChange={e => setIsPassed(e.target.checked)} className="rounded border-gray-300" />
                <label htmlFor="isPassed" className="text-sm text-text-secondary">复查通过（不通过则核验失败）</label>
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">备注</label>
            <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none" placeholder="可选备注" />
          </div>
        </div>

        <div className="px-6 py-4 border-t flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors">取消</button>
          <button onClick={handleSubmit} disabled={loading} className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors disabled:opacity-50">
            {loading ? '提交中...' : '确认'}
          </button>
        </div>
      </div>
    </div>
  );
}

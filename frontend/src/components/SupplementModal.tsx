'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import type { Section } from '../lib/types';
import { SECTION_LABELS } from '../lib/types';

interface Props {
  open: boolean;
  formId: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function SupplementModal({ open, formId, onClose, onSuccess }: Props) {
  const [section, setSection] = useState<Section>('report');
  const [content, setContent] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async () => {
    if (!content || !reason) {
      setError('请填写补充内容和原因');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.supplementForm(formId, { section, content, reason });
      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e.message || '补充失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-md mx-4 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-text-primary">补充/更正材料</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>
          )}

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">补充部分 *</label>
            <select value={section} onChange={e => setSection(e.target.value as Section)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none">
              {(Object.entries(SECTION_LABELS) as [Section, string][]).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">补充内容 *</label>
            <textarea value={content} onChange={e => setContent(e.target.value)} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none" placeholder="请输入补充内容" />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">补充原因 *</label>
            <input value={reason} onChange={e => setReason(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="请输入补充原因" />
          </div>
        </div>

        <div className="px-6 py-4 border-t flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors">取消</button>
          <button onClick={handleSubmit} disabled={loading} className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors disabled:opacity-50">
            {loading ? '提交中...' : '提交'}
          </button>
        </div>
      </div>
    </div>
  );
}

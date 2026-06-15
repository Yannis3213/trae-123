'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import type { Severity } from '../lib/types';
import { SEVERITY_LABELS } from '../lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CreateFormModal({ open, onClose, onSuccess }: Props) {
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [pestType, setPestType] = useState('');
  const [severity, setSeverity] = useState<Severity>('medium');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [fieldNotes, setFieldNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async () => {
    if (!title || !location || !pestType || !deadline) {
      setError('请填写所有必填字段');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.createForm({
        title,
        location,
        pest_type: pestType,
        severity,
        description,
        deadline,
        reporter_name: reporterName,
        field_notes: fieldNotes,
      });
      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e.message || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-lg mx-4 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-text-primary">新建处理单</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4 max-h-[60vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>
          )}

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">标题 *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="请输入处理单标题" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">地点 *</label>
              <input value={location} onChange={e => setLocation(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="发生地点" />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">虫害类型 *</label>
              <input value={pestType} onChange={e => setPestType(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="如：蚜虫、稻瘟病" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">严重程度</label>
              <select value={severity} onChange={e => setSeverity(e.target.value as Severity)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none">
                {(Object.entries(SEVERITY_LABELS) as [Severity, string][]).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">截止日期 *</label>
              <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">上报人</label>
            <input value={reporterName} onChange={e => setReporterName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" placeholder="上报人姓名" />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">描述</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none" placeholder="病虫害情况描述" />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">田间记录</label>
            <textarea value={fieldNotes} onChange={e => setFieldNotes(e.target.value)} rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none" placeholder="田间观察记录" />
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

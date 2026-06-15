'use client';

import { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import type { PestForm, BatchResult } from '../lib/types';
import { STATUS_LABELS } from '../lib/types';

export default function BatchProcess() {
  const [forms, setForms] = useState<PestForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<BatchResult[] | null>(null);
  const [overdueReasons, setOverdueReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const fetchForms = async () => {
    setLoading(true);
    try {
      const data = await api.listForms({ status: 'pending_verify' });
      const items = Array.isArray(data) ? data : [];
      setForms(items);
      const autoSelected = new Set<string>();
      items.forEach((f: PestForm) => {
        if (f.is_overdue) autoSelected.add(f.id);
      });
      setSelected(autoSelected);
    } catch {
      setForms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchForms(); }, []);

  const overdueForms = forms.filter(f => f.is_overdue);
  const normalForms = forms.filter(f => !f.is_overdue);

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleBatchAdvance = async () => {
    if (selected.size === 0) return;

    const overdueSelected = overdueForms.filter(f => selected.has(f.id));
    const missingReasons = overdueSelected.filter(f => !overdueReasons[f.id]?.trim());
    if (missingReasons.length > 0) {
      setError('逾期单据必须填写异常原因才能推进');
      return;
    }

    setSubmitting(true);
    setError('');
    setResults(null);

    try {
      const normalIds = normalForms.filter(f => selected.has(f.id)).map(f => f.id);
      const overdueItems = overdueSelected.map(f => ({
        action: 'approve',
        comment: overdueReasons[f.id] || '',
      }));

      const allIds = [...normalIds, ...overdueSelected.map(f => f.id)];
      const batchData: any = {
        form_ids: allIds,
        action: 'approve',
      };

      if (overdueItems.length > 0) {
        batchData.items = overdueSelected.map(f => ({
          action: 'approve',
          comment: overdueReasons[f.id] || '',
        }));
      }

      const res = await api.batchAdvance(batchData);
      setResults(Array.isArray(res) ? res : []);
    } catch (e: any) {
      setError(e.message || '批量操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const successCount = results ? results.filter(r => r.success).length : 0;
  const failCount = results ? results.filter(r => !r.success).length : 0;

  return (
    <div>
      <h2 className="text-2xl font-bold text-text-primary mb-6">批量处理</h2>

      {loading ? (
        <div className="text-center py-20 text-text-secondary">加载中...</div>
      ) : forms.length === 0 ? (
        <div className="text-center py-20 text-text-secondary">暂无待核验的处理单</div>
      ) : (
        <>
          {normalForms.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-text-primary mb-3">待核验单据</h3>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 text-text-secondary text-sm">
                      <th className="py-3 px-4 text-left w-10">
                        <input type="checkbox" checked={normalForms.every(f => selected.has(f.id))} onChange={() => {
                          const allSelected = normalForms.every(f => selected.has(f.id));
                          setSelected(prev => {
                            const next = new Set(prev);
                            normalForms.forEach(f => { if (allSelected) next.delete(f.id); else next.add(f.id); });
                            return next;
                          });
                        }} className="rounded border-gray-300" />
                      </th>
                      <th className="py-3 px-4 text-left">单号</th>
                      <th className="py-3 px-4 text-left">标题</th>
                      <th className="py-3 px-4 text-left">上报人</th>
                      <th className="py-3 px-4 text-left">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normalForms.map(form => (
                      <tr key={form.id} className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer" onClick={() => toggleSelect(form.id)}>
                        <td className="py-3 px-4">
                          <input type="checkbox" checked={selected.has(form.id)} onChange={() => toggleSelect(form.id)} className="rounded border-gray-300" />
                        </td>
                        <td className="py-3 px-4 text-sm font-mono text-text-secondary">{form.id.slice(0, 8)}</td>
                        <td className="py-3 px-4 font-medium">{form.title}</td>
                        <td className="py-3 px-4 text-sm text-text-secondary">{form.report?.reporter_name || '-'}</td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-status-pending/20 text-yellow-800">{STATUS_LABELS[form.status]}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {overdueForms.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-red-700 mb-3 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                逾期单据
              </h3>
              <div className="bg-white rounded-xl border border-red-200 overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-red-50 text-red-800 text-sm">
                      <th className="py-3 px-4 text-left w-10">
                        <input type="checkbox" checked={overdueForms.every(f => selected.has(f.id))} onChange={() => {
                          const allSelected = overdueForms.every(f => selected.has(f.id));
                          setSelected(prev => {
                            const next = new Set(prev);
                            overdueForms.forEach(f => { if (allSelected) next.delete(f.id); else next.add(f.id); });
                            return next;
                          });
                        }} className="rounded border-gray-300" />
                      </th>
                      <th className="py-3 px-4 text-left">单号</th>
                      <th className="py-3 px-4 text-left">标题</th>
                      <th className="py-3 px-4 text-left">逾期天数</th>
                      <th className="py-3 px-4 text-left">异常原因（必填）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overdueForms.map(form => (
                      <tr key={form.id} className="border-t border-red-100 bg-red-50/30 animate-pulse-overdue">
                        <td className="py-3 px-4">
                          <input type="checkbox" checked={selected.has(form.id)} onChange={() => toggleSelect(form.id)} className="rounded border-gray-300" />
                        </td>
                        <td className="py-3 px-4 text-sm font-mono text-text-secondary">{form.id.slice(0, 8)}</td>
                        <td className="py-3 px-4 font-medium">{form.title}</td>
                        <td className="py-3 px-4 text-red-600 font-semibold text-sm">{form.overdue_days}天</td>
                        <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                          <input
                            value={overdueReasons[form.id] || ''}
                            onChange={e => setOverdueReasons(prev => ({ ...prev, [form.id]: e.target.value }))}
                            placeholder="请填写逾期原因"
                            className="w-full px-3 py-1.5 border border-red-300 rounded-lg text-sm focus:ring-2 focus:ring-red-300 focus:border-red-500 outline-none"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>
          )}

          {results && (
            <div className="mb-6 bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-text-primary mb-3">处理结果</h3>
              <div className="flex gap-6 mb-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                  <span className="text-sm">成功：{successCount} 项</span>
                </div>
                <div className="flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-600" />
                  <span className="text-sm">失败：{failCount} 项</span>
                </div>
              </div>
              {results.filter(r => !r.success).length > 0 && (
                <div className="space-y-2">
                  {results.filter(r => !r.success).map(r => (
                    <div key={r.form_id} className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
                      单号 {r.form_id.slice(0, 8)}：{r.reason || '操作失败'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between bg-white rounded-xl border border-gray-200 p-4">
            <span className="text-sm text-text-secondary">已选择 <strong className="text-text-primary">{selected.size}</strong> 项</span>
            <button
              onClick={handleBatchAdvance}
              disabled={submitting || selected.size === 0}
              className="px-8 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {submitting ? '处理中...' : '批量推进'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

'use client';

import { useState, useEffect } from 'react';
import { Plus, AlertTriangle, Clock, FileX, Search, ChevronRight, FileText, Stethoscope, ClipboardCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { PestForm, FormStatus, Section } from '../lib/types';
import { STATUS_LABELS, EXCEPTION_LABELS, SECTION_LABELS } from '../lib/types';
import CreateFormModal from './CreateFormModal';

const STATUS_TABS: { key: FormStatus | 'all'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'pending_verify', label: '待核验' },
  { key: 'verify_failed', label: '核验失败' },
  { key: 'verify_complete', label: '核验完成' },
];

const STATUS_COLORS: Record<string, string> = {
  pending_verify: 'bg-status-pending/20 text-yellow-800',
  verify_failed: 'bg-status-failed/20 text-red-800',
  verify_complete: 'bg-status-complete/20 text-green-800',
  archived: 'bg-status-archived/20 text-gray-700',
};

const SECTION_ICONS: Record<Section, typeof FileText> = {
  report: FileText,
  treatment: Stethoscope,
  recheck: ClipboardCheck,
};

const EXCEPTION_ICONS: Record<string, typeof AlertTriangle> = {
  missing_material: FileX,
  conflict: AlertTriangle,
  overdue: Clock,
  returned: FileX,
  recheck_failed: AlertTriangle,
};

export default function FormList() {
  const [forms, setForms] = useState<PestForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FormStatus | 'all'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showCreate, setShowCreate] = useState(false);
  const [searchText, setSearchText] = useState('');

  const getRole = (): string => {
    if (typeof window === 'undefined') return '';
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try { return JSON.parse(userStr).role || ''; } catch {}
    }
    return localStorage.getItem('userRole') || '';
  };
  const role = getRole();

  const fetchForms = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (activeTab !== 'all') params.status = activeTab;
      const data = await api.listForms(params);
      setForms(Array.isArray(data) ? data : []);
    } catch {
      setForms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchForms(); }, [activeTab]);

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === filteredForms.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredForms.map(f => f.id)));
    }
  };

  const filteredForms = forms.filter(f => {
    if (!searchText) return true;
    const s = searchText.toLowerCase();
    return f.title.toLowerCase().includes(s) || f.id.toLowerCase().includes(s) || f.location.toLowerCase().includes(s);
  });

  const handleBatchAdvance = async () => {
    if (selected.size === 0) return;
    try {
      await api.batchAdvance({
        form_ids: Array.from(selected),
        action: 'approve',
      });
      setSelected(new Set());
      fetchForms();
    } catch (e: any) {
      alert(e.message || '批量操作失败');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-text-primary">处理单列表</h2>
        {role === 'registrar' && (
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors">
            <Plus className="w-4 h-4" />
            新建处理单
          </button>
        )}
      </div>

      <div className="flex items-center gap-4 mb-4">
        <div className="flex bg-white rounded-lg border border-gray-200 overflow-hidden">
          {STATUS_TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.key ? 'bg-primary text-white' : 'text-text-secondary hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            placeholder="搜索标题、单号、地点"
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 text-text-secondary">加载中...</div>
      ) : filteredForms.length === 0 ? (
        <div className="text-center py-20 text-text-secondary">暂无处理单</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 text-text-secondary text-sm">
                <th className="py-3 px-4 text-left w-10">
                  <input type="checkbox" checked={selected.size === filteredForms.length && filteredForms.length > 0} onChange={toggleAll} className="rounded border-gray-300" />
                </th>
                <th className="py-3 px-4 text-left">单号</th>
                <th className="py-3 px-4 text-left">标题</th>
                <th className="py-3 px-4 text-left">上报人</th>
                <th className="py-3 px-4 text-left">阶段</th>
                <th className="py-3 px-4 text-left">状态</th>
                <th className="py-3 px-4 text-left">逾期天数</th>
                <th className="py-3 px-4 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredForms.map(form => {
                const isOverdue = form.is_overdue;
                const hasException = form.has_exception;
                return (
                  <tr
                    key={form.id}
                    className={`border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors ${
                      isOverdue ? 'border-l-4 border-l-red-500 bg-red-50/30 animate-pulse-overdue' : ''
                    }`}
                    onClick={() => window.location.href = `/detail/${form.id}`}
                  >
                    <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.has(form.id)} onChange={() => toggleSelect(form.id)} className="rounded border-gray-300" />
                    </td>
                    <td className="py-3 px-4 text-sm font-mono text-text-secondary">{form.id.slice(0, 8)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{form.title}</span>
                        {hasException && form.exception_type && (() => {
                          const ExIcon = EXCEPTION_ICONS[form.exception_type] || AlertTriangle;
                          return (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-red-100 text-red-700" title={EXCEPTION_LABELS[form.exception_type as keyof typeof EXCEPTION_LABELS] || form.exception_type}>
                              <ExIcon className="w-3 h-3" />
                              {EXCEPTION_LABELS[form.exception_type as keyof typeof EXCEPTION_LABELS] || form.exception_type}
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm text-text-secondary">{form.report?.reporter_name || '-'}</td>
                    <td className="py-3 px-4">
                      {form.status === 'archived' ? (
                        <span className="text-sm text-gray-400">已归档</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-sm text-text-secondary">
                          {(() => {
                            const SectionIcon = SECTION_ICONS[form.current_section as Section] || FileText;
                            return <SectionIcon className="w-4 h-4 text-primary" />;
                          })()}
                          {SECTION_LABELS[form.current_section as Section] || form.current_section}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[form.status]}`}>
                        {STATUS_LABELS[form.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {isOverdue ? (
                        <span className="text-red-600 font-semibold text-sm">{form.overdue_days}天</span>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                      <button onClick={() => window.location.href = `/detail/${form.id}`} className="flex items-center gap-1 text-primary hover:text-primary-dark text-sm font-medium transition-colors">
                        查看 <ChevronRight className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected.size > 0 && (
        <div className="fixed bottom-0 left-64 right-0 bg-white border-t border-gray-200 px-8 py-4 flex items-center justify-between shadow-lg z-20">
          <span className="text-sm text-text-secondary">已选择 <strong className="text-text-primary">{selected.size}</strong> 项</span>
          <div className="flex gap-3">
            <button onClick={() => setSelected(new Set())} className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors">取消选择</button>
            <button onClick={handleBatchAdvance} className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors">批量推进</button>
          </div>
        </div>
      )}

      <CreateFormModal open={showCreate} onClose={() => setShowCreate(false)} onSuccess={fetchForms} />
    </div>
  );
}

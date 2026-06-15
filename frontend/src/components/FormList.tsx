'use client';

import { useState, useEffect, useMemo } from 'react';
import { Plus, AlertTriangle, Clock, FileX, Search, ChevronRight, FileText, Stethoscope, ClipboardCheck, Edit3, CheckCircle2, XCircle, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { PestForm, FormStatus, Section, BatchResult, BatchItem } from '../lib/types';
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

interface SectionFieldValues {
  advisor_name?: string;
  treatment_advice?: string;
  rechecker_name?: string;
  recheck_result?: string;
  is_passed?: boolean;
}

export default function FormList() {
  const [forms, setForms] = useState<PestForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FormStatus | 'all'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showCreate, setShowCreate] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [showBatchPanel, setShowBatchPanel] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sectionFields, setSectionFields] = useState<Record<Section, SectionFieldValues>>({
    report: { advisor_name: '农技员李老师', treatment_advice: '' },
    treatment: { rechecker_name: '田间管理员小王', recheck_result: '', is_passed: true },
    recheck: { rechecker_name: '田间管理员小王', recheck_result: '', is_passed: true },
  });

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

  const filteredForms = forms.filter(f => {
    if (!searchText) return true;
    const s = searchText.toLowerCase();
    return f.title.toLowerCase().includes(s) || f.id.toLowerCase().includes(s) || f.location.toLowerCase().includes(s);
  });

  const pendingForms = filteredForms.filter(f => f.status === 'pending_verify');
  const normalPending = pendingForms.filter(f => !f.is_overdue);
  const overduePending = pendingForms.filter(f => f.is_overdue);

  const selectedPending = normalPending.filter(f => selected.has(f.id));
  const bySection: Record<Section, PestForm[]> = {
    report: selectedPending.filter(f => f.current_section === 'report'),
    treatment: selectedPending.filter(f => f.current_section === 'treatment'),
    recheck: selectedPending.filter(f => f.current_section === 'recheck'),
  };

  const missingBySection = useMemo(() => {
    const m: Record<Section, boolean> = { report: false, treatment: false, recheck: false };
    if (bySection.report.length > 0) {
      const f = sectionFields.report;
      m.report = !f.advisor_name?.trim() || !f.treatment_advice?.trim();
    }
    if (bySection.treatment.length > 0) {
      const f = sectionFields.treatment;
      m.treatment = !f.rechecker_name?.trim() || !f.recheck_result?.trim();
    }
    if (bySection.recheck.length > 0) {
      const f = sectionFields.recheck;
      m.recheck = !f.rechecker_name?.trim() || !f.recheck_result?.trim();
    }
    return m;
  }, [bySection, sectionFields]);

  const handleBatchAdvance = async () => {
    if (selectedPending.length === 0) return;
    setSubmitting(true);
    setBatchResults(null);

    try {
      const items: BatchItem[] = [];
      if (bySection.report.length > 0) {
        items.push({
          section: 'report',
          advisor_name: sectionFields.report.advisor_name,
          treatment_advice: sectionFields.report.treatment_advice,
        });
      }
      if (bySection.treatment.length > 0) {
        items.push({
          section: 'treatment',
          rechecker_name: sectionFields.treatment.rechecker_name,
          recheck_result: sectionFields.treatment.recheck_result,
          is_passed: sectionFields.treatment.is_passed !== false,
        });
      }
      if (bySection.recheck.length > 0) {
        items.push({
          section: 'recheck',
          rechecker_name: sectionFields.recheck.rechecker_name,
          recheck_result: sectionFields.recheck.recheck_result,
          is_passed: sectionFields.recheck.is_passed !== false,
        });
      }

      const batchData = {
        form_ids: selectedPending.map(f => f.id),
        action: 'approve',
        items: items,
      };

      const res = await api.batchAdvance(batchData);
      setBatchResults(Array.isArray(res) ? res : []);
      await fetchForms();
      setSelected(new Set());
    } catch (e: any) {
      alert(e.message || '批量操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const successCount = batchResults ? batchResults.filter(r => r.success).length : 0;
  const failCount = batchResults ? batchResults.filter(r => !r.success).length : 0;
  const hasMissing = missingBySection.report || missingBySection.treatment || missingBySection.recheck;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-text-primary">处理单列表</h2>
        <div className="flex items-center gap-3">
          {role === 'reviewer' && activeTab === 'pending_verify' && (
            <button
              onClick={() => setShowBatchPanel(!showBatchPanel)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                showBatchPanel ? 'bg-primary-dark text-white' : 'bg-primary hover:bg-primary-dark text-white'
              }`}
            >
              {showBatchPanel ? <X className="w-4 h-4" /> : null}
              {showBatchPanel ? '关闭批量' : '批量办理'}
            </button>
          )}
          {role === 'registrar' && (
            <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors">
              <Plus className="w-4 h-4" />
              新建处理单
            </button>
          )}
        </div>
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

      {/* 批量处理面板 */}
      {showBatchPanel && role === 'reviewer' && activeTab === 'pending_verify' && (
        <div className="mb-6 bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-text-primary text-lg">按段批量办理</h3>
            {hasMissing && (
              <div className="flex items-center gap-1.5 text-sm text-amber-700 font-medium">
                <AlertTriangle className="w-4 h-4" />
                缺内容的单据将被拦截，请补填或逐单退回补正
              </div>
            )}
          </div>

          {(['report', 'treatment', 'recheck'] as Section[]).map(section => {
            const count = bySection[section].length;
            const missing = missingBySection[section];
            const Icon = SECTION_ICONS[section];

            return (
              <div key={section} className={`mb-4 p-4 rounded-xl border ${missing ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-200'}`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-text-primary text-sm">{SECTION_LABELS[section]}段</h4>
                      <p className="text-xs text-text-secondary">已选 {count} 项</p>
                    </div>
                  </div>
                  {missing && (
                    <div className="text-xs text-amber-700 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> 缺必填内容
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {section === 'report' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-text-secondary mb-1">农技员姓名 *</label>
                        <input
                          value={sectionFields.report.advisor_name}
                          onChange={e => setSectionFields(prev => ({ ...prev, report: { ...prev.report, advisor_name: e.target.value } }))}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-text-secondary mb-1">处置建议 *</label>
                        <textarea
                          value={sectionFields.report.treatment_advice}
                          onChange={e => setSectionFields(prev => ({ ...prev, report: { ...prev.report, treatment_advice: e.target.value } }))}
                          rows={2}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none"
                          placeholder="请填写该段所有单据共用的处置建议"
                        />
                      </div>
                    </>
                  )}
                  {(section === 'treatment' || section === 'recheck') && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-text-secondary mb-1">复查人姓名 *</label>
                        <input
                          value={(sectionFields[section] as SectionFieldValues).rechecker_name}
                          onChange={e => setSectionFields(prev => ({ ...prev, [section]: { ...prev[section], rechecker_name: e.target.value } }))}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-text-secondary mb-1">复查结果 *</label>
                        <textarea
                          value={(sectionFields[section] as SectionFieldValues).recheck_result}
                          onChange={e => setSectionFields(prev => ({ ...prev, [section]: { ...prev[section], recheck_result: e.target.value } }))}
                          rows={2}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none"
                          placeholder="请填写该段所有单据共用的复查结果"
                        />
                      </div>
                      <div className="md:col-span-2 flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`list_passed_${section}`}
                          checked={(sectionFields[section] as SectionFieldValues).is_passed !== false}
                          onChange={e => setSectionFields(prev => ({ ...prev, [section]: { ...prev[section], is_passed: e.target.checked } }))}
                          className="rounded border-gray-300"
                        />
                        <label htmlFor={`list_passed_${section}`} className="text-xs text-text-secondary">
                          复查通过（未勾选则核验失败，需登记员补正）
                        </label>
                      </div>
                      {(sectionFields[section] as SectionFieldValues).is_passed === false && (
                        <div className="md:col-span-2 p-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
                          <AlertTriangle className="w-3 h-3 flex-shrink-0 mt-0.5" />
                          <span>该段表单将全部标记复查未通过，进入核验失败状态</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {/* 批量结果展示 */}
          {batchResults && (
            <div className="mb-4 bg-gray-50 rounded-xl p-4 border border-gray-200">
              <div className="flex gap-6 mb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                  <span className="text-sm">成功：{successCount} 项</span>
                </div>
                <div className="flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-600" />
                  <span className="text-sm">失败/拦截：{failCount} 项</span>
                </div>
              </div>
              {batchResults.filter(r => !r.success).length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {batchResults.filter(r => !r.success).map(r => (
                    <div key={r.form_id} className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2 flex items-start gap-2">
                      <Edit3 className="w-3 h-3 mt-0.5 flex-shrink-0" />
                      <div>
                        <strong>单号 {r.form_id.slice(0, 8)}</strong>：{r.reason || '操作失败'}
                        <a
                          href={`/detail/${r.form_id}`}
                          onClick={e => { e.preventDefault(); window.location.href = `/detail/${r.form_id}`; }}
                          className="ml-2 text-primary hover:underline font-medium"
                        >
                          前往补正
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-gray-100">
            <span className="text-sm text-text-secondary">
              已选 <strong className="text-text-primary">{selectedPending.length}</strong> 项待核验单据
            </span>
            <div className="flex gap-3">
              <button onClick={() => { setSelected(new Set()); setBatchResults(null); }} className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors text-sm">清空</button>
              <button
                onClick={handleBatchAdvance}
                disabled={submitting || selectedPending.length === 0}
                className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {submitting ? '处理中...' : '批量推进'}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-20 text-text-secondary">加载中...</div>
      ) : filteredForms.length === 0 ? (
        <div className="text-center py-20 text-text-secondary">暂无处理单</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 text-text-secondary text-sm">
                {showBatchPanel && role === 'reviewer' && activeTab === 'pending_verify' && (
                  <th className="py-3 px-4 text-left w-10" />
                )}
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
                const isPending = form.status === 'pending_verify';
                const canBatchSelect = showBatchPanel && role === 'reviewer' && isPending && !isOverdue;

                return (
                  <tr
                    key={form.id}
                    className={`border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors ${
                      isOverdue ? 'border-l-4 border-l-red-500 bg-red-50/30 animate-pulse-overdue' : ''
                    }`}
                    onClick={() => window.location.href = `/detail/${form.id}`}
                  >
                    {showBatchPanel && role === 'reviewer' && activeTab === 'pending_verify' && (
                      <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                        {isOverdue ? (
                          <a
                            href={`/detail/${form.id}`}
                            onClick={e => { e.preventDefault(); window.location.href = `/detail/${form.id}`; }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-primary text-white rounded hover:bg-primary-dark transition-colors"
                          >
                            <Edit3 className="w-3 h-3" /> 逐单补正
                          </a>
                        ) : isPending ? (
                          <input type="checkbox" checked={selected.has(form.id)} onChange={() => toggleSelect(form.id)} className="rounded border-gray-300" />
                        ) : null}
                      </td>
                    )}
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

      {/* 底部悬浮批量条（仅当非批量面板下有选中项时） */}
      {selected.size > 0 && !showBatchPanel && (
        <div className="fixed bottom-0 left-64 right-0 bg-white border-t border-gray-200 px-8 py-4 flex items-center justify-between shadow-lg z-20">
          <span className="text-sm text-text-secondary">已选择 <strong className="text-text-primary">{selected.size}</strong> 项</span>
          <div className="flex gap-3">
            <button onClick={() => setSelected(new Set())} className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors">取消选择</button>
            <button onClick={() => setShowBatchPanel(true)} className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors">打开批量办理</button>
          </div>
        </div>
      )}

      <CreateFormModal open={showCreate} onClose={() => setShowCreate(false)} onSuccess={fetchForms} />
    </div>
  );
}

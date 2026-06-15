'use client';

import { useState, useEffect, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, XCircle, Loader2, FileText, Stethoscope, ClipboardCheck, Edit3 } from 'lucide-react';
import { api } from '../lib/api';
import type { PestForm, BatchResult, Section, BatchItem } from '../lib/types';
import { STATUS_LABELS, SECTION_LABELS } from '../lib/types';

interface SectionFieldValues {
  advisor_name?: string;
  treatment_advice?: string;
  rechecker_name?: string;
  recheck_result?: string;
  is_passed?: boolean;
}

export default function BatchProcess() {
  const [forms, setForms] = useState<PestForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<BatchResult[] | null>(null);
  const [overdueReasons, setOverdueReasons] = useState<Record<string, string>>({});
  const [sectionFields, setSectionFields] = useState<Record<Section, SectionFieldValues>>({
    report: { advisor_name: '农技员李老师', treatment_advice: '' },
    treatment: { rechecker_name: '田间管理员小王', recheck_result: '', is_passed: true },
    recheck: { rechecker_name: '田间管理员小王', recheck_result: '', is_passed: true },
  });
  const [error, setError] = useState('');

  const fetchForms = async () => {
    setLoading(true);
    try {
      const data = await api.listForms({ status: 'pending_verify' });
      const items = Array.isArray(data) ? data : [];
      setForms(items);
    } catch {
      setForms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchForms(); }, []);

  const overdueForms = forms.filter(f => f.is_overdue);
  const normalForms = forms.filter(f => !f.is_overdue);

  const selectedNormal = normalForms.filter(f => selected.has(f.id));
  const bySection: Record<Section, PestForm[]> = {
    report: selectedNormal.filter(f => f.current_section === 'report'),
    treatment: selectedNormal.filter(f => f.current_section === 'treatment'),
    recheck: selectedNormal.filter(f => f.current_section === 'recheck'),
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

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const SectionIcon = { report: FileText, treatment: Stethoscope, recheck: ClipboardCheck };

  const handleBatchAdvance = async () => {
    if (selected.size === 0) return;

    const overdueSelected = overdueForms.filter(f => selected.has(f.id));
    const missingReasons = overdueSelected.filter(f => !overdueReasons[f.id]?.trim());
    if (missingReasons.length > 0) {
      setError('逾期单据必须填写异常原因');
      return;
    }

    setSubmitting(true);
    setError('');
    setResults(null);

    try {
      const allIds = [...normalForms.filter(f => selected.has(f.id)).map(f => f.id), ...overdueSelected.map(f => f.id)];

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

      const batchData: any = {
        form_ids: allIds,
        action: 'approve',
        items: items,
      };

      const res = await api.batchAdvance(batchData);
      setResults(Array.isArray(res) ? res : []);
      await fetchForms();
      setSelected(new Set());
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
      <h2 className="text-2xl font-bold text-text-primary mb-6">批量处理 - 月底集中办理</h2>

      {loading ? (
        <div className="text-center py-20 text-text-secondary">加载中...</div>
      ) : forms.length === 0 ? (
        <div className="text-center py-20 text-text-secondary">暂无待核验的处理单</div>
      ) : (
        <>
          {/* 待核验单据列表 */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-text-primary mb-3">待核验单据（按段分组收集内容）</h3>
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 text-text-secondary text-sm">
                    <th className="py-3 px-4 text-left w-10">
                      <input type="checkbox" checked={normalForms.length > 0 && normalForms.every(f => selected.has(f.id))} onChange={() => {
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
                    <th className="py-3 px-4 text-left">阶段</th>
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
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-sm text-text-secondary">
                          {(() => {
                            const Icon = SectionIcon[form.current_section as Section] || FileText;
                            return <Icon className="w-4 h-4 text-primary" />;
                          })()}
                          {SECTION_LABELS[form.current_section as Section]}
                        </span>
                      </td>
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

          {/* 按段收集内容 */}
          {(['report', 'treatment', 'recheck'] as Section[]).map(section => {
            const count = bySection[section].length;
            const missing = missingBySection[section];
            if (count === 0) return null;
            const Icon = SectionIcon[section];

            return (
              <div key={section} className={`mb-6 p-5 rounded-xl border ${missing ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-200'}`}>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-text-primary">{SECTION_LABELS[section]}段</h4>
                      <p className="text-xs text-text-secondary">已选 {count} 项</p>
                    </div>
                  </div>
                  {missing && (
                    <div className="flex items-center gap-1.5 text-sm text-amber-700 font-medium">
                      <AlertTriangle className="w-4 h-4" />
                      缺内容请填写或退回补正入口
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {section === 'report' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">农技员姓名 *</label>
                        <input
                          value={sectionFields.report.advisor_name}
                          onChange={e => setSectionFields(prev => ({ ...prev, report: { ...prev.report, advisor_name: e.target.value } }))}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                          placeholder="农技员姓名"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-text-secondary mb-1">处置建议 *</label>
                        <textarea
                          value={sectionFields.report.treatment_advice}
                          onChange={e => setSectionFields(prev => ({ ...prev, report: { ...prev.report, treatment_advice: e.target.value } }))}
                          rows={3}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none"
                          placeholder="请填写处置建议，将用于所选的病虫害上报段单据"
                        />
                      </div>
                    </>
                  )}
                  {(section === 'treatment' || section === 'recheck') && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">复查人姓名 *</label>
                        <input
                          value={(sectionFields[section] as SectionFieldValues).rechecker_name}
                          onChange={e => setSectionFields(prev => ({ ...prev, [section]: { ...prev[section], rechecker_name: e.target.value } }))}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                          placeholder="复查人姓名"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-text-secondary mb-1">复查结果 *</label>
                        <textarea
                          value={(sectionFields[section] as SectionFieldValues).recheck_result}
                          onChange={e => setSectionFields(prev => ({ ...prev, [section]: { ...prev[section], recheck_result: e.target.value } }))}
                          rows={3}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none resize-none"
                          placeholder="请填写复查结果"
                        />
                      </div>
                      <div className="md:col-span-2 flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`isPassed_${section}`}
                          checked={(sectionFields[section] as SectionFieldValues).is_passed !== false}
                          onChange={e => setSectionFields(prev => ({ ...prev, [section]: { ...prev[section], is_passed: e.target.checked } }))}
                          className="rounded border-gray-300"
                        />
                        <label htmlFor={`isPassed_${section}`} className="text-sm text-text-secondary">
                          复查通过（未勾选则核验失败，需要登记员补正）
                        </label>
                      </div>
                      {(sectionFields[section] as SectionFieldValues).is_passed === false && (
                        <div className="md:col-span-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                          <div>
                            <strong>该段表单将全部标记复查未通过（核验失败）</strong>
                            <p className="text-xs mt-1">登记员需要在详情页补正后重新进入待核验</p>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {/* 逾期单据：不可批量推进，必须逐单 */}
          {overdueForms.length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-red-700 mb-3 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                逾期单据（不可批量推进，请逐单处理）
              </h3>
              <div className="bg-white rounded-xl border border-red-200 overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-red-50 text-red-800 text-sm">
                      <th className="py-3 px-4 text-left w-10" />
                      <th className="py-3 px-4 text-left">单号</th>
                      <th className="py-3 px-4 text-left">标题</th>
                      <th className="py-3 px-4 text-left">逾期天数</th>
                      <th className="py-3 px-4 text-left">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overdueForms.map(form => (
                      <tr key={form.id} className="border-t border-red-100 bg-red-50/30">
                        <td className="py-3 px-4">
                          <input type="checkbox" disabled checked={false} className="rounded border-gray-300 opacity-50" />
                        </td>
                        <td className="py-3 px-4 text-sm font-mono text-text-secondary">{form.id.slice(0, 8)}</td>
                        <td className="py-3 px-4 font-medium">{form.title}</td>
                        <td className="py-3 px-4 text-red-600 font-semibold text-sm">{form.overdue_days}天</td>
                        <td className="py-3 px-4">
                          <a
                            href={`/detail/${form.id}`}
                            onClick={e => { e.preventDefault(); window.location.href = `/detail/${form.id}`; }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
                          >
                            <Edit3 className="w-3 h-3" /> 逐单补正
                          </a>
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
                  <span className="text-sm">失败/拦截：{failCount} 项</span>
                </div>
              </div>
              {results.filter(r => !r.success).length > 0 && (
                <div className="space-y-2">
                  {results.filter(r => !r.success).map(r => (
                    <div key={r.form_id} className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2 flex items-start gap-2">
                      <Edit3 className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <div>
                        <strong>单号 {r.form_id.slice(0, 8)}</strong>：{r.reason || '操作失败'}
                        <span className="ml-2 text-xs text-red-500">（请到详情页补正）</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between bg-white rounded-xl border border-gray-200 p-4">
            <div>
              <span className="text-sm text-text-secondary">
                已选择 <strong className="text-text-primary">{selectedNormal.length}</strong> 项正常单据
              </span>
              {(missingBySection.report || missingBySection.treatment || missingBySection.recheck) && (
                <div className="text-xs text-amber-700 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  缺内容的单据将被拦截，请补填内容或前往详情页逐单退回补正
                </div>
              )}
            </div>
            <button
              onClick={handleBatchAdvance}
              disabled={submitting || selectedNormal.length === 0}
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

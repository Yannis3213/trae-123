'use client';

import { useState, useEffect } from 'react';
import { ArrowLeft, Clock, User, FileText, AlertTriangle, MessageSquare, Paperclip, CheckCircle2, XCircle, Archive, PlusCircle, Edit3 } from 'lucide-react';
import { api } from '../lib/api';
import type { PestForm, TimelineEvent, AuditNote, Section } from '../lib/types';
import { STATUS_LABELS, SECTION_LABELS, EXCEPTION_LABELS, SEVERITY_LABELS } from '../lib/types';
import SupplementModal from './SupplementModal';
import AdvanceFormDialog from './AdvanceFormDialog';

interface Props {
  formId: string;
}

const SECTION_HEADER_COLORS: Record<Section, string> = {
  report: 'bg-green-600',
  treatment: 'bg-blue-600',
  recheck: 'bg-purple-600',
};

export default function FormDetail({ formId }: Props) {
  const [form, setForm] = useState<PestForm | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSupplement, setShowSupplement] = useState(false);
  const [showAdvance, setShowAdvance] = useState(false);
  const [noteContent, setNoteContent] = useState('');
  const [noteLoading, setNoteLoading] = useState(false);
  const role = typeof window !== 'undefined' ? localStorage.getItem('userRole') : '';

  const fetchData = async () => {
    setLoading(true);
    try {
      const [formData, timelineData, notesData] = await Promise.all([
        api.getForm(formId),
        api.getTimeline(formId),
        api.getAuditNotes(formId),
      ]);
      setForm(formData);
      setTimeline(Array.isArray(timelineData) ? timelineData : []);
      setAuditNotes(Array.isArray(notesData) ? notesData : []);
    } catch {
      setForm(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [formId]);

  const handleAddNote = async () => {
    if (!noteContent.trim()) return;
    setNoteLoading(true);
    try {
      await api.addAuditNote(formId, noteContent);
      setNoteContent('');
      const notesData = await api.getAuditNotes(formId);
      setAuditNotes(Array.isArray(notesData) ? notesData : []);
    } catch {}
    setNoteLoading(false);
  };

  const handleArchive = async () => {
    try {
      await api.advanceForm(formId, { action: 'archive' });
      fetchData();
    } catch (e: any) {
      alert(e.message || '归档失败');
    }
  };

  if (loading) return <div className="text-center py-20 text-text-secondary">加载中...</div>;
  if (!form) return <div className="text-center py-20 text-red-600">处理单不存在或加载失败</div>;

  const STATUS_COLORS: Record<string, string> = {
    pending_verify: 'bg-status-pending/20 text-yellow-800',
    verify_failed: 'bg-status-failed/20 text-red-800',
    verify_complete: 'bg-status-complete/20 text-green-800',
    recheck_complete: 'bg-blue-100 text-blue-800',
    archived: 'bg-status-archived/20 text-gray-700',
  };

  const renderSection = (sectionKey: Section, data: any | null) => {
    const isReport = sectionKey === 'report';
    const isTreatment = sectionKey === 'treatment';
    const isRecheck = sectionKey === 'recheck';

    return (
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className={`${SECTION_HEADER_COLORS[sectionKey]} text-white px-5 py-3 flex items-center gap-2`}>
          {isReport && <FileText className="w-5 h-5" />}
          {isTreatment && <Edit3 className="w-5 h-5" />}
          {isRecheck && <CheckCircle2 className="w-5 h-5" />}
          <h3 className="font-semibold">{SECTION_LABELS[sectionKey]}</h3>
        </div>
        {data ? (
          <div className="p-5 space-y-3">
            {isReport && (
              <>
                <div className="flex items-center gap-2 text-sm"><User className="w-4 h-4 text-text-secondary" /><span className="text-text-secondary">上报人：</span><span className="font-medium">{data.reporter_name}</span></div>
                <div className="flex items-center gap-2 text-sm"><Clock className="w-4 h-4 text-text-secondary" /><span className="text-text-secondary">上报时间：</span><span>{data.report_time}</span></div>
                {data.field_notes && <div><p className="text-sm text-text-secondary mb-1">田间记录：</p><p className="text-sm bg-gray-50 rounded-lg p-3">{data.field_notes}</p></div>}
              </>
            )}
            {isTreatment && (
              <>
                <div className="flex items-center gap-2 text-sm"><User className="w-4 h-4 text-text-secondary" /><span className="text-text-secondary">审核人：</span><span className="font-medium">{data.advisor_name}</span></div>
                <div className="flex items-center gap-2 text-sm"><Clock className="w-4 h-4 text-text-secondary" /><span className="text-text-secondary">建议时间：</span><span>{data.advice_time}</span></div>
                {data.treatment_advice && <div><p className="text-sm text-text-secondary mb-1">处置建议：</p><p className="text-sm bg-gray-50 rounded-lg p-3">{data.treatment_advice}</p></div>}
              </>
            )}
            {isRecheck && (
              <>
                <div className="flex items-center gap-2 text-sm"><User className="w-4 h-4 text-text-secondary" /><span className="text-text-secondary">复核人：</span><span className="font-medium">{data.rechecker_name}</span></div>
                <div className="flex items-center gap-2 text-sm"><Clock className="w-4 h-4 text-text-secondary" /><span className="text-text-secondary">复核时间：</span><span>{data.recheck_time}</span></div>
                {data.recheck_result && <div><p className="text-sm text-text-secondary mb-1">复查结果：</p><p className="text-sm bg-gray-50 rounded-lg p-3">{data.recheck_result}</p></div>}
                <div className="flex items-center gap-2">
                  {data.is_passed ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-status-complete/20 text-green-800"><CheckCircle2 className="w-3.5 h-3.5" />复查通过</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-status-failed/20 text-red-800"><XCircle className="w-3.5 h-3.5" />复查未通过</span>
                  )}
                </div>
              </>
            )}
            {data.attachments && data.attachments.length > 0 && (
              <div>
                <p className="text-sm text-text-secondary mb-2">附件：</p>
                <div className="space-y-1">
                  {data.attachments.map((att: any) => (
                    <div key={att.id} className="flex items-center gap-2 text-sm text-primary hover:underline cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5" />
                      {att.filename}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-10 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-gray-100 flex items-center justify-center">
              <Clock className="w-6 h-6 text-gray-400" />
            </div>
            <p className="text-text-secondary">等待处理</p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => window.location.href = '/list'} className="p-2 hover:bg-white rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5 text-text-secondary" />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-text-primary">{form.title}</h2>
            <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[form.status]}`}>
              {STATUS_LABELS[form.status]}
            </span>
            {form.is_overdue && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700 animate-pulse-overdue">
                <AlertTriangle className="w-3.5 h-3.5" />逾期 {form.overdue_days} 天
              </span>
            )}
          </div>
          <p className="text-sm text-text-secondary mt-1">
            单号：{form.id} · 地点：{form.location} · 虫害类型：{form.pest_type} · 严重程度：{SEVERITY_LABELS[form.severity]}
          </p>
        </div>
      </div>

      {form.has_exception && form.exception_type && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <div>
            <p className="font-medium text-red-800">异常标记：{EXCEPTION_LABELS[form.exception_type as keyof typeof EXCEPTION_LABELS] || form.exception_type}</p>
          </div>
        </div>
      )}

      {form.description && (
        <div className="mb-6 bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-text-secondary mb-1">描述</p>
          <p className="text-sm">{form.description}</p>
          <div className="mt-2 flex gap-4 text-xs text-text-secondary">
            <span>创建时间：{form.created_at}</span>
            <span>截止日期：{form.deadline}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-4">
          {renderSection('report', form.report)}
          {renderSection('treatment', form.treatment)}
          {renderSection('recheck', form.recheck)}
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="bg-primary text-white px-5 py-3 flex items-center gap-2">
              <Clock className="w-5 h-5" />
              <h3 className="font-semibold">处理时间线</h3>
            </div>
            <div className="p-4">
              {timeline.length === 0 ? (
                <p className="text-sm text-text-secondary text-center py-4">暂无记录</p>
              ) : (
                <div className="relative">
                  <div className="absolute left-3 top-0 bottom-0 w-0.5 bg-gray-200" />
                  <div className="space-y-4">
                    {timeline.map((event, idx) => (
                      <div key={event.id} className="relative pl-8">
                        <div className={`absolute left-1.5 top-1.5 w-3 h-3 rounded-full border-2 ${
                          idx === 0 ? 'bg-primary border-primary' : 'bg-white border-gray-300'
                        }`} />
                        <div>
                          <p className="text-sm font-medium">{event.action}</p>
                          <p className="text-xs text-text-secondary">{event.operator} · {event.created_at}</p>
                          {event.comment && <p className="text-xs text-text-secondary mt-0.5">{event.comment}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="bg-gray-700 text-white px-5 py-3 flex items-center gap-2">
              <MessageSquare className="w-5 h-5" />
              <h3 className="font-semibold">审核备注</h3>
            </div>
            <div className="p-4 space-y-3">
              {auditNotes.map(note => (
                <div key={note.id} className="border-b border-gray-100 pb-2 last:border-0">
                  <p className="text-sm">{note.content}</p>
                  <p className="text-xs text-text-secondary mt-1">{note.author} · {note.created_at}</p>
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <input
                  value={noteContent}
                  onChange={e => setNoteContent(e.target.value)}
                  placeholder="添加备注..."
                  className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                  onKeyDown={e => e.key === 'Enter' && handleAddNote()}
                />
                <button onClick={handleAddNote} disabled={noteLoading} className="px-3 py-1.5 bg-primary hover:bg-primary-dark text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50">
                  添加
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {role === 'reviewer' && form.status !== 'archived' && (
              <button onClick={() => setShowAdvance(true)} className="w-full py-2.5 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium transition-colors">
                审核操作
              </button>
            )}
            {role === 'approver' && (form.status === 'verify_complete' || form.status === 'recheck_complete') && (
              <button onClick={handleArchive} className="w-full py-2.5 bg-status-complete hover:bg-green-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-colors">
                <Archive className="w-4 h-4" />归档
              </button>
            )}
            {role === 'registrar' && form.status === 'verify_failed' && (
              <button onClick={() => setShowSupplement(true)} className="w-full py-2.5 bg-accent hover:bg-accent-dark text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-colors">
                <PlusCircle className="w-4 h-4" />补充材料
              </button>
            )}
          </div>
        </div>
      </div>

      <SupplementModal open={showSupplement} formId={formId} onClose={() => setShowSupplement(false)} onSuccess={fetchData} />
      <AdvanceFormDialog open={showAdvance} formId={formId} currentSection={form.current_section} onClose={() => setShowAdvance(false)} onSuccess={fetchData} />
    </div>
  );
}

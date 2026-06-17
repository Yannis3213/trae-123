import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Clock, User, AlertTriangle, Paperclip, MessageSquare,
  Upload, Download, FileText, ClipboardCheck, CheckCircle, Phone,
  CornerDownLeft, Plus,
} from 'lucide-react';
import { api } from '@/utils/api';
import { useAuthStore } from '@/store/auth';
import {
  STATUS_MAP,
  STATUS_CLASS_MAP,
  COMPLAINT_TYPE_MAP,
  PRIORITY_MAP,
  PRIORITY_CLASS_MAP,
  EXCEPTION_TYPE_MAP,
  ACTION_TYPE_MAP,
} from '@/utils/constants';

interface ProcessingRecord {
  id: number;
  action_type: string;
  operator_name: string;
  remark: string;
  created_at: string;
}

interface Attachment {
  id: number;
  filename: string;
  size: number;
  uploader_name: string;
  url: string;
}

interface AuditNote {
  id: number;
  author_name: string;
  content: string;
  created_at: string;
}

interface ComplaintDetail {
  id: number;
  complaint_no: string;
  tourist_name: string;
  tourist_phone: string | null;
  scenic_spot: string;
  complaint_type: string;
  complaint_content: string;
  status: string;
  priority: string;
  assigned_to: number | null;
  assigned_name: string | null;
  created_by: number;
  creator_name: string;
  version: number;
  created_at: string;
  updated_at: string;
  processing_records: ProcessingRecord[];
  attachments: Attachment[];
  audit_notes: AuditNote[];
  exception_reasons: string[];
}

const ACTION_COLOR_MAP: Record<string, string> = {
  create: 'bg-blue-500',
  correct: 'bg-amber-500',
  process: 'bg-teal-500',
  review_pass: 'bg-green-500',
  review_fail: 'bg-red-500',
  return: 'bg-orange-500',
  visit: 'bg-purple-500',
};

const ACTION_RING_MAP: Record<string, string> = {
  create: 'ring-blue-100',
  correct: 'ring-amber-100',
  process: 'ring-teal-100',
  review_pass: 'ring-green-100',
  review_fail: 'ring-red-100',
  return: 'ring-orange-100',
  visit: 'ring-purple-100',
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadAttachment(id: number, filename: string) {
  const token = localStorage.getItem('token');
  fetch(`/api/attachments/${id}/download`, {
    headers: {
      Authorization: `Bearer ${token || ''}`,
    },
  })
    .then((res) => {
      if (!res.ok) throw new Error('下载失败');
      return res.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    })
    .catch((e) => {
      alert(e instanceof Error ? e.message : '下载失败');
    });
}

export default function ComplaintDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [detail, setDetail] = useState<ComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [correctOpen, setCorrectOpen] = useState(false);
  const [processOpen, setProcessOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [correctForm, setCorrectForm] = useState({ complaint_content: '', tourist_phone: '' });
  const [processForm, setProcessForm] = useState({ remark: '', evidence_complete: true });
  const [reviewForm, setReviewForm] = useState({ remark: '' });
  const [returnForm, setReturnForm] = useState({ remark: '' });
  const [visitForm, setVisitForm] = useState({ remark: '', visit_result: 'success' as 'success' | 'failed' });

  const [noteContent, setNoteContent] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get<ComplaintDetail>(`/complaints/${id}`);
      setDetail(res);
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleCorrect = async () => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${detail.id}/correct`, { ...correctForm, version: detail.version });
      setCorrectOpen(false);
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '补正失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcess = async () => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${detail.id}/process`, { ...processForm, version: detail.version });
      setProcessOpen(false);
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '处理失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (approved: boolean) => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${detail.id}/review`, { approved, remark: reviewForm.remark, version: detail.version });
      setReviewOpen(false);
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '复核失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${detail.id}/return`, { remark: returnForm.remark, version: detail.version });
      setReturnOpen(false);
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '退回失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVisit = async () => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${detail.id}/visit`, { visit_result: visitForm.visit_result, remark: visitForm.remark, version: detail.version });
      setVisitOpen(false);
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '回访失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddNote = async () => {
    if (!detail || !noteContent.trim()) return;
    setNoteSubmitting(true);
    try {
      await api.post(`/complaints/${detail.id}/notes`, { content: noteContent });
      setNoteContent('');
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '添加备注失败');
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!detail || !e.target.files?.length) return;
    setUploading(true);
    const fd = new FormData();
    Array.from(e.target.files).forEach((f) => fd.append('files', f));
    try {
      await api.upload(`/complaints/${detail.id}/attachments`, fd);
      fetchDetail();
    } catch (e) {
      alert(e instanceof Error ? e.message : '上传失败');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const getActionButtons = () => {
    if (!detail || !user) return [];
    const buttons: { label: string; color: string; onClick: () => void }[] = [];
    if (user.role === 'ticket_staff' && detail.status === 'verify_failed') {
      buttons.push({
        label: '补正',
        color: 'bg-amber-600 hover:bg-amber-700 text-white',
        onClick: () => {
          setCorrectForm({ complaint_content: detail.complaint_content, tourist_phone: detail.tourist_phone || '' });
          setCorrectOpen(true);
        },
      });
    }
    if (user.role === 'dispatcher' && detail.status === 'pending_verify') {
      buttons.push({
        label: '处理',
        color: 'bg-scenic-700 hover:bg-scenic-800 text-white',
        onClick: () => {
          setProcessForm({ remark: '', evidence_complete: true });
          setProcessOpen(true);
        },
      });
    }
    if (user.role === 'manager' && detail.status === 'pending_verify' && detail.assigned_to) {
      buttons.push({
        label: '复核',
        color: 'bg-scenic-700 hover:bg-scenic-800 text-white',
        onClick: () => {
          setReviewForm({ remark: '' });
          setReviewOpen(true);
        },
      });
    }
    if (user.role === 'manager' && detail.status === 'verify_passed') {
      buttons.push({
        label: '回访',
        color: 'bg-scenic-700 hover:bg-scenic-800 text-white',
        onClick: () => {
          setVisitForm({ remark: '', visit_result: 'success' });
          setVisitOpen(true);
        },
      });
    }
    if (user.role === 'manager' && detail.status !== 'verify_passed') {
      buttons.push({
        label: '退回',
        color: 'bg-orange-600 hover:bg-orange-700 text-white',
        onClick: () => {
          setReturnForm({ remark: '' });
          setReturnOpen(true);
        },
      });
    }
    return buttons;
  };

  const DialogOverlay = ({ children, onClose }: { children: React.ReactNode; onClose: () => void }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="card w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <p className="text-zinc-400">加载中...</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <p className="text-zinc-400">工单不存在或已删除</p>
      </div>
    );
  }

  const actionButtons = getActionButtons();

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <button
              className="btn-secondary p-2 rounded-lg"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-zinc-900">{detail.complaint_no}</h1>
                <span className={STATUS_CLASS_MAP[detail.status] || ''}>
                  {STATUS_MAP[detail.status] || detail.status}
                </span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PRIORITY_CLASS_MAP[detail.priority] || ''}`}>
                  {PRIORITY_MAP[detail.priority] || detail.priority}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-zinc-500">
                {COMPLAINT_TYPE_MAP[detail.complaint_type] || detail.complaint_type} · {detail.scenic_spot}
              </p>
            </div>
          </div>
          {actionButtons.length > 0 && (
            <div className="flex items-center gap-2">
              {actionButtons.map((btn, i) => (
                <button
                  key={i}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${btn.color}`}
                  onClick={btn.onClick}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Basic Info Card */}
        <div className="card p-5">
          <h2 className="text-base font-semibold text-zinc-800 mb-4 flex items-center gap-2">
            <FileText className="h-4 w-4 text-scenic-700" />
            基本信息
          </h2>
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">工单号</span><span className="text-zinc-900 font-medium">{detail.complaint_no}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">状态</span><span className={STATUS_CLASS_MAP[detail.status] || ''}>{STATUS_MAP[detail.status] || detail.status}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">游客姓名</span><span className="text-zinc-900">{detail.tourist_name}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">优先级</span><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PRIORITY_CLASS_MAP[detail.priority] || ''}`}>{PRIORITY_MAP[detail.priority] || detail.priority}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">游客电话</span><span className="text-zinc-900">{detail.tourist_phone || '-'}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">创建人</span><span className="text-zinc-900">{detail.creator_name}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">景区</span><span className="text-zinc-900">{detail.scenic_spot}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">处理人</span><span className="text-zinc-900">{detail.assigned_name || '-'}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">投诉类型</span><span className="text-zinc-900">{COMPLAINT_TYPE_MAP[detail.complaint_type] || detail.complaint_type}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">创建时间</span><span className="text-zinc-900">{detail.created_at}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">版本</span><span className="text-zinc-900">v{detail.version}</span></div>
            <div className="flex"><span className="text-zinc-500 w-20 shrink-0">更新时间</span><span className="text-zinc-900">{detail.updated_at}</span></div>
          </div>
        </div>

        {/* Complaint Content Card */}
        <div className="card p-5">
          <h2 className="text-base font-semibold text-zinc-800 mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            投诉内容
          </h2>
          <p className="text-sm text-zinc-800 leading-relaxed whitespace-pre-wrap">{detail.complaint_content}</p>
          {detail.exception_reasons?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {detail.exception_reasons.map((reason, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-red-700 border border-red-200"
                >
                  <AlertTriangle className="h-3 w-3" />
                  {EXCEPTION_TYPE_MAP[reason] || reason}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Processing Records Timeline Card */}
        <div className="card p-5">
          <h2 className="text-base font-semibold text-zinc-800 mb-4 flex items-center gap-2">
            <Clock className="h-4 w-4 text-scenic-700" />
            处理记录
          </h2>
          {!detail.processing_records?.length ? (
            <p className="text-sm text-zinc-400">暂无处理记录</p>
          ) : (
            <div className="relative pl-6">
              <div className="absolute left-[7px] top-2 bottom-2 w-px bg-zinc-200" />
              {detail.processing_records.map((record, i) => {
                const dotColor = ACTION_COLOR_MAP[record.action_type] || 'bg-zinc-400';
                const ringColor = ACTION_RING_MAP[record.action_type] || 'ring-zinc-100';
                return (
                  <div key={record.id} className={`relative pb-5 ${i === detail.processing_records.length - 1 ? 'pb-0' : ''}`}>
                    <div className={`absolute -left-6 top-1 h-3.5 w-3.5 rounded-full ${dotColor} ring-4 ${ringColor}`} />
                    <div className="ml-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-zinc-900">
                          {ACTION_TYPE_MAP[record.action_type] || record.action_type}
                        </span>
                        <span className="text-xs text-zinc-400">{record.created_at}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-zinc-600">
                        <User className="h-3.5 w-3.5" />
                        <span>{record.operator_name}</span>
                      </div>
                      {record.remark && (
                        <p className="mt-1 text-sm text-zinc-600 bg-zinc-50 rounded-md px-3 py-2">{record.remark}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Attachments Card */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-zinc-800 flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-scenic-700" />
              附件
              {detail.attachments?.length ? <span className="text-zinc-400 font-normal text-sm">({detail.attachments.length})</span> : null}
            </h2>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleUpload}
              />
              <button
                className="btn-secondary flex items-center gap-1.5 text-sm py-1.5 px-3"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? '上传中...' : '上传'}
              </button>
            </div>
          </div>
          {!detail.attachments?.length ? (
            <p className="text-sm text-zinc-400">暂无附件</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {detail.attachments.map((att) => (
                <div key={att.id} className="flex items-start gap-3 p-3 rounded-lg border border-zinc-150 bg-zinc-50/60">
                  <FileText className="h-8 w-8 text-zinc-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <button
                      onClick={() => downloadAttachment(att.id, att.filename)}
                      className="text-sm font-medium text-zinc-800 truncate hover:text-scenic-700 transition-colors text-left w-full"
                    >
                      <div className="flex items-center gap-1">
                        <Download className="h-3 w-3 text-scenic-600 shrink-0" />
                        <span className="truncate">{att.filename}</span>
                      </div>
                    </button>
                    <p className="text-xs text-zinc-400 mt-0.5">{formatSize(att.size)} · {att.uploader_name}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audit Notes Card */}
        <div className="card p-5">
          <h2 className="text-base font-semibold text-zinc-800 mb-4 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-scenic-700" />
            审核备注
          </h2>
          {detail.audit_notes?.length > 0 && (
            <div className="space-y-3 mb-4">
              {detail.audit_notes.map((note) => (
                <div key={note.id} className="flex gap-3 p-3 rounded-lg bg-zinc-50">
                  <div className="h-8 w-8 rounded-full bg-scenic-100 flex items-center justify-center shrink-0">
                    <User className="h-4 w-4 text-scenic-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-800">{note.author_name}</span>
                      <span className="text-xs text-zinc-400">{note.created_at}</span>
                    </div>
                    <p className="text-sm text-zinc-600 mt-1 whitespace-pre-wrap">{note.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <textarea
              className="input-field min-h-[60px] flex-1"
              placeholder="添加审核备注..."
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
            />
            <button
              className="btn-primary flex items-center gap-1.5 self-end"
              disabled={noteSubmitting || !noteContent.trim()}
              onClick={handleAddNote}
            >
              <Plus className="h-4 w-4" />
              {noteSubmitting ? '提交中...' : '添加'}
            </button>
          </div>
        </div>

        {/* Correct Dialog */}
        {correctOpen && (
          <DialogOverlay onClose={() => setCorrectOpen(false)}>
            <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
              <FileText className="h-5 w-5 text-amber-600" />
              补正工单 - {detail.complaint_no}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">投诉内容</label>
                <textarea className="input-field min-h-[80px]" value={correctForm.complaint_content} onChange={(e) => setCorrectForm({ ...correctForm, complaint_content: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">游客电话</label>
                <input className="input-field" value={correctForm.tourist_phone} onChange={(e) => setCorrectForm({ ...correctForm, tourist_phone: e.target.value })} />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setCorrectOpen(false)}>取消</button>
              <button className="btn-amber" disabled={submitting} onClick={handleCorrect}>{submitting ? '提交中...' : '补正'}</button>
            </div>
          </DialogOverlay>
        )}

        {/* Process Dialog */}
        {processOpen && (
          <DialogOverlay onClose={() => setProcessOpen(false)}>
            <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-scenic-700" />
              处理工单 - {detail.complaint_no}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">处理备注</label>
                <textarea className="input-field min-h-[80px]" value={processForm.remark} onChange={(e) => setProcessForm({ ...processForm, remark: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">证据是否完整</label>
                <div className="flex items-center gap-4 mt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="evidence_complete" checked={processForm.evidence_complete === true} onChange={() => setProcessForm({ ...processForm, evidence_complete: true })} className="accent-scenic-700" />
                    <span className="text-sm text-zinc-700">是</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="evidence_complete" checked={processForm.evidence_complete === false} onChange={() => setProcessForm({ ...processForm, evidence_complete: false })} className="accent-scenic-700" />
                    <span className="text-sm text-zinc-700">否</span>
                  </label>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setProcessOpen(false)}>取消</button>
              <button className="btn-primary" disabled={submitting} onClick={handleProcess}>{submitting ? '提交中...' : '处理'}</button>
            </div>
          </DialogOverlay>
        )}

        {/* Review Dialog */}
        {reviewOpen && (
          <DialogOverlay onClose={() => setReviewOpen(false)}>
            <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-scenic-700" />
              复核工单 - {detail.complaint_no}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">复核备注</label>
                <textarea className="input-field min-h-[80px]" value={reviewForm.remark} onChange={(e) => setReviewForm({ ...reviewForm, remark: e.target.value })} />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setReviewOpen(false)}>取消</button>
              <button
                className="px-4 py-2 rounded-lg text-sm font-medium border border-red-300 text-red-700 hover:bg-red-50 transition-colors"
                disabled={submitting}
                onClick={() => handleReview(false)}
              >
                不通过
              </button>
              <button className="btn-primary" disabled={submitting} onClick={() => handleReview(true)}>
                {submitting ? '提交中...' : '通过'}
              </button>
            </div>
          </DialogOverlay>
        )}

        {/* Return Dialog */}
        {returnOpen && (
          <DialogOverlay onClose={() => setReturnOpen(false)}>
            <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
              <CornerDownLeft className="h-5 w-5 text-orange-600" />
              退回工单 - {detail.complaint_no}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">退回原因</label>
                <textarea className="input-field min-h-[80px]" value={returnForm.remark} onChange={(e) => setReturnForm({ ...returnForm, remark: e.target.value })} />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setReturnOpen(false)}>取消</button>
              <button className="px-4 py-2 rounded-lg text-sm font-medium bg-orange-600 hover:bg-orange-700 text-white transition-colors disabled:opacity-50" disabled={submitting} onClick={handleReturn}>
                {submitting ? '提交中...' : '退回'}
              </button>
            </div>
          </DialogOverlay>
        )}

        {/* Visit Dialog */}
        {visitOpen && (
          <DialogOverlay onClose={() => setVisitOpen(false)}>
            <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
              <Phone className="h-5 w-5 text-scenic-700" />
              回访工单 - {detail.complaint_no}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">回访备注</label>
                <textarea className="input-field min-h-[80px]" value={visitForm.remark} onChange={(e) => setVisitForm({ ...visitForm, remark: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">回访结果</label>
                <div className="flex items-center gap-4 mt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="visit_result" checked={visitForm.visit_result === 'success'} onChange={() => setVisitForm({ ...visitForm, visit_result: 'success' })} className="accent-scenic-700" />
                    <span className="text-sm text-zinc-700">成功</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="visit_result" checked={visitForm.visit_result === 'failed'} onChange={() => setVisitForm({ ...visitForm, visit_result: 'failed' })} className="accent-scenic-700" />
                    <span className="text-sm text-zinc-700">失败</span>
                  </label>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setVisitOpen(false)}>取消</button>
              <button className="btn-primary" disabled={submitting} onClick={handleVisit}>{submitting ? '提交中...' : '提交'}</button>
            </div>
          </DialogOverlay>
        )}
      </div>
    </div>
  );
}

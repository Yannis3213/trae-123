import { useState, useEffect, useCallback } from 'react';
import { api } from '@/utils/api';
import { useAuthStore } from '@/store/auth';
import {
  STATUS_MAP,
  STATUS_CLASS_MAP,
  COMPLAINT_TYPE_MAP,
  PRIORITY_MAP,
  PRIORITY_CLASS_MAP,
  EXCEPTION_TYPE_MAP,
} from '@/utils/constants';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  Loader2,
  Phone,
  RotateCcw,
  Send,
  User,
  MapPin,
  X,
} from 'lucide-react';

interface ExceptionReason {
  type: string;
  reason: string;
}

interface Complaint {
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
  exceptionReasons?: ExceptionReason[];
}

type TabKey = 'review' | 'visit';

interface DialogState {
  type: 'review' | 'visit' | 'return' | null;
  complaint: Complaint | null;
  remark: string;
  approved: boolean;
  visit_result: 'success' | 'failed';
  submitting: boolean;
}

export default function Review() {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<TabKey>('review');
  const [reviewList, setReviewList] = useState<Complaint[]>([]);
  const [visitList, setVisitList] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<DialogState>({
    type: null,
    complaint: null,
    remark: '',
    approved: true,
    visit_result: 'success',
    submitting: false,
  });

  const isManager = user?.role === 'manager';

  const fetchReviewList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<{ data: Complaint[] }>(
        '/complaints?status=pending_verify'
      );
      const items = (data.data || []).filter((c) => c.assigned_to !== null);
      setReviewList(items);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || '获取待复核列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchVisitList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<{ data: Complaint[] }>(
        '/complaints?status=verify_passed'
      );
      setVisitList(data.data || []);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || '获取待回访列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'review') {
      fetchReviewList();
    } else {
      fetchVisitList();
    }
  }, [activeTab, fetchReviewList, fetchVisitList]);

  const openDialog = (
    type: 'review' | 'visit' | 'return',
    complaint: Complaint
  ) => {
    setDialog({
      type,
      complaint,
      remark: '',
      approved: true,
      visit_result: 'success',
      submitting: false,
    });
  };

  const closeDialog = () => {
    setDialog((prev) => ({ ...prev, type: null }));
  };

  const handleSubmit = async () => {
    if (!dialog.complaint || !dialog.type) return;
    setDialog((prev) => ({ ...prev, submitting: true }));
    try {
      if (dialog.type === 'review') {
        await api.post(`/complaints/${dialog.complaint.id}/review`, {
          approved: dialog.approved,
          remark: dialog.remark,
          version: dialog.complaint.version,
        });
      } else if (dialog.type === 'visit') {
        await api.post(`/complaints/${dialog.complaint.id}/visit`, {
          visit_result: dialog.visit_result,
          remark: dialog.remark,
          version: dialog.complaint.version,
        });
      } else if (dialog.type === 'return') {
        await api.post(`/complaints/${dialog.complaint.id}/return`, {
          remark: dialog.remark,
          version: dialog.complaint.version,
        });
      }
      closeDialog();
      fetchReviewList();
      fetchVisitList();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || '操作失败');
      setDialog((prev) => ({ ...prev, submitting: false }));
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderComplaintCard = (c: Complaint, actions: React.ReactNode) => (
    <div
      key={c.id}
      className="rounded-xl bg-white p-5 shadow-sm border border-slate-100 transition-shadow hover:shadow-md"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="font-mono text-sm font-semibold text-teal-700">
          {c.complaint_no}
        </span>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            PRIORITY_CLASS_MAP[c.priority] || 'bg-zinc-100 text-zinc-600'
          )}
        >
          {PRIORITY_MAP[c.priority] || c.priority}
        </span>
      </div>

      <div className="mb-2 flex items-center gap-1.5 text-sm text-slate-600">
        <User className="h-3.5 w-3.5 text-slate-400" />
        <span>{c.tourist_name}</span>
        <span className="text-slate-300">·</span>
        <MapPin className="h-3.5 w-3.5 text-slate-400" />
        <span>{c.scenic_spot}</span>
      </div>

      <p className="mb-3 line-clamp-2 text-sm leading-relaxed text-slate-700">
        {c.complaint_content}
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-medium',
            STATUS_CLASS_MAP[c.status] === 'status-pending'
              ? 'bg-amber-50 text-amber-700'
              : STATUS_CLASS_MAP[c.status] === 'status-failed'
                ? 'bg-red-50 text-red-700'
                : 'bg-green-50 text-green-700'
          )}
        >
          {STATUS_MAP[c.status] || c.status}
        </span>
        {c.exceptionReasons?.map((ex, i) => (
          <span
            key={i}
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              ex.type === 'overdue' || ex.type === 'missing_evidence'
                ? 'bg-red-50 text-red-600'
                : 'bg-amber-50 text-amber-600'
            )}
          >
            {EXCEPTION_TYPE_MAP[ex.type] || ex.type}
          </span>
        ))}
      </div>

      <div className="mb-4 flex items-center gap-1 text-xs text-slate-400">
        <Clock className="h-3 w-3" />
        {formatTime(c.created_at)}
      </div>

      <div className="flex items-center gap-3 border-t border-slate-50 pt-3">
        {actions}
      </div>
    </div>
  );

  const dialogTitle = () => {
    switch (dialog.type) {
      case 'review':
        return `复核 - ${dialog.complaint?.complaint_no}`;
      case 'visit':
        return `回访 - ${dialog.complaint?.complaint_no}`;
      case 'return':
        return `退回 - ${dialog.complaint?.complaint_no}`;
      default:
        return '';
    }
  };

  const currentList = activeTab === 'review' ? reviewList : visitList;

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50/40 to-slate-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-600 text-white">
            <Phone className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">闭环回访</h1>
            <p className="text-sm text-slate-500">复核与回访管理</p>
          </div>
        </div>

        <div className="mb-5 flex gap-1 rounded-xl bg-white p-1.5 shadow-sm border border-slate-100">
          <button
            onClick={() => setActiveTab('review')}
            className={cn(
              'flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors',
              activeTab === 'review'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            待复核
            {reviewList.length > 0 && (
              <span
                className={cn(
                  'ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs',
                  activeTab === 'review'
                    ? 'bg-white/20 text-white'
                    : 'bg-teal-50 text-teal-700'
                )}
              >
                {reviewList.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('visit')}
            className={cn(
              'flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors',
              activeTab === 'visit'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            待回访
            {visitList.length > 0 && (
              <span
                className={cn(
                  'ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs',
                  activeTab === 'visit'
                    ? 'bg-white/20 text-white'
                    : 'bg-teal-50 text-teal-700'
                )}
              >
                {visitList.length}
              </span>
            )}
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600 border border-red-100">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-teal-500" />
          </div>
        ) : currentList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <FileText className="mb-3 h-12 w-12" />
            <p>{activeTab === 'review' ? '暂无待复核投诉' : '暂无待回访投诉'}</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {currentList.map((c) =>
              renderComplaintCard(
                c,
                <>
                  {activeTab === 'review' && (
                    <button
                      onClick={() => openDialog('review', c)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      复核
                    </button>
                  )}
                  {activeTab === 'visit' && (
                    <button
                      onClick={() => openDialog('visit', c)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      回访
                    </button>
                  )}
                  {isManager && (
                    <button
                      onClick={() => openDialog('return', c)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700 transition-colors hover:bg-amber-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      退回
                    </button>
                  )}
                </>
              )
            )}
          </div>
        )}
      </div>

      {dialog.type && dialog.complaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-800">
                {dialogTitle()}
              </h2>
              <button
                onClick={closeDialog}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              <div className="rounded-lg bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">投诉人</span>
                  <span className="font-medium text-slate-700">
                    {dialog.complaint.tourist_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">景区</span>
                  <span className="font-medium text-slate-700">
                    {dialog.complaint.scenic_spot}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">类型</span>
                  <span className="font-medium text-slate-700">
                    {COMPLAINT_TYPE_MAP[dialog.complaint.complaint_type] ||
                      dialog.complaint.complaint_type}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">优先级</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      PRIORITY_CLASS_MAP[dialog.complaint.priority]
                    )}
                  >
                    {PRIORITY_MAP[dialog.complaint.priority]}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">投诉内容</span>
                  <p className="mt-1 text-slate-700">
                    {dialog.complaint.complaint_content}
                  </p>
                </div>
              </div>

              {dialog.type === 'review' && (
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    复核结果
                  </label>
                  <div className="flex gap-3">
                    <button
                      onClick={() =>
                        setDialog((prev) => ({ ...prev, approved: true }))
                      }
                      className={cn(
                        'flex-1 rounded-lg border-2 px-4 py-3 text-sm font-medium transition-colors',
                        dialog.approved
                          ? 'border-green-500 bg-green-50 text-green-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      )}
                    >
                      <CheckCircle className="mx-auto mb-1 h-5 w-5" />
                      通过
                    </button>
                    <button
                      onClick={() =>
                        setDialog((prev) => ({ ...prev, approved: false }))
                      }
                      className={cn(
                        'flex-1 rounded-lg border-2 px-4 py-3 text-sm font-medium transition-colors',
                        !dialog.approved
                          ? 'border-red-500 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      )}
                    >
                      <XCircle className="mx-auto mb-1 h-5 w-5" />
                      不通过
                    </button>
                  </div>
                </div>
              )}

              {dialog.type === 'visit' && (
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    回访结果
                  </label>
                  <div className="flex gap-3">
                    <label
                      className={cn(
                        'flex-1 cursor-pointer rounded-lg border-2 px-4 py-3 text-center text-sm font-medium transition-colors',
                        dialog.visit_result === 'success'
                          ? 'border-green-500 bg-green-50 text-green-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      )}
                    >
                      <input
                        type="radio"
                        name="visit_result"
                        checked={dialog.visit_result === 'success'}
                        onChange={() =>
                          setDialog((prev) => ({
                            ...prev,
                            visit_result: 'success',
                          }))
                        }
                        className="sr-only"
                      />
                      <CheckCircle className="mx-auto mb-1 h-5 w-5" />
                      回访成功
                    </label>
                    <label
                      className={cn(
                        'flex-1 cursor-pointer rounded-lg border-2 px-4 py-3 text-center text-sm font-medium transition-colors',
                        dialog.visit_result === 'failed'
                          ? 'border-red-500 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      )}
                    >
                      <input
                        type="radio"
                        name="visit_result"
                        checked={dialog.visit_result === 'failed'}
                        onChange={() =>
                          setDialog((prev) => ({
                            ...prev,
                            visit_result: 'failed',
                          }))
                        }
                        className="sr-only"
                      />
                      <XCircle className="mx-auto mb-1 h-5 w-5" />
                      回访失败
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  备注
                </label>
                <textarea
                  value={dialog.remark}
                  onChange={(e) =>
                    setDialog((prev) => ({ ...prev, remark: e.target.value }))
                  }
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400 resize-none"
                  placeholder="请输入备注..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
              <button
                onClick={closeDialog}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                onClick={handleSubmit}
                disabled={dialog.submitting}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-medium text-white transition-colors disabled:opacity-50',
                  dialog.type === 'return'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-teal-600 hover:bg-teal-700'
                )}
              >
                {dialog.submitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <Send className="h-3.5 w-3.5" />
                确认提交
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

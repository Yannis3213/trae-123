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
  Filter,
  Loader2,
  X,
  FileText,
  User,
  MapPin,
  Clock,
  Send,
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

interface ProcessDialogState {
  open: boolean;
  complaint: Complaint | null;
  remark: string;
  evidence_complete: boolean;
  submitting: boolean;
}

export default function Assignment() {
  const { user } = useAuthStore();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterSpot, setFilterSpot] = useState('');
  const [filterType, setFilterType] = useState('');
  const [dialog, setDialog] = useState<ProcessDialogState>({
    open: false,
    complaint: null,
    remark: '',
    evidence_complete: true,
    submitting: false,
  });

  const fetchComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ status: 'pending_verify' });
      if (filterSpot) params.set('scenic_spot', filterSpot);
      if (filterType) params.set('complaint_type', filterType);
      const data = await api.get<{ data: Complaint[] }>(
        `/complaints?${params.toString()}`
      );
      setComplaints(data.data || []);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || '获取投诉列表失败');
    } finally {
      setLoading(false);
    }
  }, [filterSpot, filterType]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  const scenicSpots = Array.from(
    new Set(complaints.map((c) => c.scenic_spot))
  );

  const filtered = complaints.filter((c) => {
    if (filterSpot && c.scenic_spot !== filterSpot) return false;
    if (filterType && c.complaint_type !== filterType) return false;
    return true;
  });

  const openProcessDialog = (complaint: Complaint) => {
    setDialog({
      open: true,
      complaint,
      remark: '',
      evidence_complete: true,
      submitting: false,
    });
  };

  const closeDialog = () => {
    setDialog((prev) => ({ ...prev, open: false }));
  };

  const handleSubmit = async () => {
    if (!dialog.complaint) return;
    setDialog((prev) => ({ ...prev, submitting: true }));
    try {
      await api.post(`/complaints/${dialog.complaint.id}/process`, {
        remark: dialog.remark,
        evidence_complete: dialog.evidence_complete,
        version: dialog.complaint.version,
      });
      closeDialog();
      fetchComplaints();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || '处理失败');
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

  const isDispatcher = user?.role === 'dispatcher';

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50/40 to-slate-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-600 text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">责任分派</h1>
            <p className="text-sm text-slate-500">待处理的投诉工单</p>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 shadow-sm border border-slate-100">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={filterSpot}
            onChange={(e) => setFilterSpot(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400"
          >
            <option value="">全部景区</option>
            {scenicSpots.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400"
          >
            <option value="">全部类型</option>
            {Object.entries(COMPLAINT_TYPE_MAP).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <span className="ml-auto text-sm text-slate-400">
            共 {filtered.length} 条
          </span>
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
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <FileText className="mb-3 h-12 w-12" />
            <p>暂无待处理的投诉</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="group rounded-xl bg-white p-5 shadow-sm border border-slate-100 transition-shadow hover:shadow-md"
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
                  {isDispatcher && (
                    <button
                      onClick={() => openProcessDialog(c)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      处理
                    </button>
                  )}
                  <button
                    onClick={() => openProcessDialog(c)}
                    className="text-sm font-medium text-teal-600 hover:text-teal-800 hover:underline"
                  >
                    查看详情
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {dialog.open && dialog.complaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-800">
                处理投诉 - {dialog.complaint.complaint_no}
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
                  placeholder="请输入处理备注..."
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  证据情况
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="evidence_complete"
                      checked={dialog.evidence_complete === true}
                      onChange={() =>
                        setDialog((prev) => ({
                          ...prev,
                          evidence_complete: true,
                        }))
                      }
                      className="h-4 w-4 accent-teal-600"
                    />
                    <span className="text-sm text-slate-700">证据完整</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="evidence_complete"
                      checked={dialog.evidence_complete === false}
                      onChange={() =>
                        setDialog((prev) => ({
                          ...prev,
                          evidence_complete: false,
                        }))
                      }
                      className="h-4 w-4 accent-teal-600"
                    />
                    <span className="text-sm text-slate-700">证据不足</span>
                  </label>
                </div>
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700 disabled:opacity-50"
              >
                {dialog.submitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                提交处理
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, FileText, ClipboardCheck, CheckCircle, Phone, AlertTriangle } from 'lucide-react';
import { api } from '@/utils/api';
import { useAuthStore } from '@/store/auth';
import { useComplaintStore } from '@/store/complaint';
import {
  STATUS_MAP,
  STATUS_CLASS_MAP,
  COMPLAINT_TYPE_MAP,
  PRIORITY_MAP,
  PRIORITY_CLASS_MAP,
  EXCEPTION_TYPE_MAP,
} from '@/utils/constants';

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
  exception_reasons: string[];
}

interface ListResponse {
  data: Complaint[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'pending_verify', label: '待核验' },
  { value: 'verify_failed', label: '核验失败' },
  { value: 'verify_passed', label: '核验完成' },
];

export default function ComplaintList() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { complaints, total, page, pageSize, loading, setComplaints, setLoading } = useComplaintStore();

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [processOpen, setProcessOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [createForm, setCreateForm] = useState({
    tourist_name: '',
    tourist_phone: '',
    scenic_spot: '',
    complaint_type: '',
    complaint_content: '',
    priority: 'normal',
  });
  const [correctForm, setCorrectForm] = useState({ complaint_content: '', tourist_phone: '' });
  const [processForm, setProcessForm] = useState({ remark: '', evidence_complete: true });
  const [reviewForm, setReviewForm] = useState({ remark: '' });
  const [visitForm, setVisitForm] = useState({ remark: '', visit_result: 'success' as 'success' | 'failed' });

  const fetchComplaints = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search) params.set('search', search);
      params.set('page', String(p));
      params.set('pageSize', String(pageSize));
      const res = await api.get<ListResponse>(`/complaints?${params.toString()}`);
      setComplaints(res.data, res.total, res.page, res.pageSize);
    } catch {
      setComplaints([], 0, 1, pageSize);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, page, pageSize, setComplaints, setLoading]);

  useEffect(() => {
    fetchComplaints(1);
  }, [statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => fetchComplaints(1), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const handlePageChange = (newPage: number) => {
    fetchComplaints(newPage);
  };

  const openDialog = (type: 'correct' | 'process' | 'review' | 'visit', complaint: Complaint) => {
    setActiveComplaint(complaint);
    if (type === 'correct') {
      setCorrectForm({ complaint_content: complaint.complaint_content, tourist_phone: complaint.tourist_phone || '' });
      setCorrectOpen(true);
    } else if (type === 'process') {
      setProcessForm({ remark: '', evidence_complete: true });
      setProcessOpen(true);
    } else if (type === 'review') {
      setReviewForm({ remark: '' });
      setReviewOpen(true);
    } else if (type === 'visit') {
      setVisitForm({ remark: '', visit_result: 'success' });
      setVisitOpen(true);
    }
  };

  const handleCreate = async () => {
    const { tourist_name, scenic_spot, complaint_type, complaint_content } = createForm;
    if (!tourist_name || !scenic_spot || !complaint_type || !complaint_content) return;
    setSubmitting(true);
    try {
      await api.post('/complaints', createForm);
      setCreateOpen(false);
      setCreateForm({ tourist_name: '', tourist_phone: '', scenic_spot: '', complaint_type: '', complaint_content: '', priority: 'normal' });
      fetchComplaints(1);
    } catch (e) {
      alert(e instanceof Error ? e.message : '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCorrect = async () => {
    if (!activeComplaint) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${activeComplaint.id}/correct`, { ...correctForm, version: activeComplaint.version });
      setCorrectOpen(false);
      fetchComplaints(page);
    } catch (e) {
      alert(e instanceof Error ? e.message : '补正失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcess = async () => {
    if (!activeComplaint) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${activeComplaint.id}/process`, { ...processForm, version: activeComplaint.version });
      setProcessOpen(false);
      fetchComplaints(page);
    } catch (e) {
      alert(e instanceof Error ? e.message : '处理失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (approved: boolean) => {
    if (!activeComplaint) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${activeComplaint.id}/review`, { approved, remark: reviewForm.remark, version: activeComplaint.version });
      setReviewOpen(false);
      fetchComplaints(page);
    } catch (e) {
      alert(e instanceof Error ? e.message : '复核失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVisit = async () => {
    if (!activeComplaint) return;
    setSubmitting(true);
    try {
      await api.post(`/complaints/${activeComplaint.id}/visit`, { visit_result: visitForm.visit_result, remark: visitForm.remark, version: activeComplaint.version });
      setVisitOpen(false);
      fetchComplaints(page);
    } catch (e) {
      alert(e instanceof Error ? e.message : '回访失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getActionButtons = (c: Complaint) => {
    const buttons: { label: string; color: string; onClick: () => void }[] = [];
    if (user?.role === 'ticket_staff' && c.status === 'verify_failed') {
      buttons.push({ label: '补正', color: 'bg-amber-600 hover:bg-amber-700 text-white', onClick: () => openDialog('correct', c) });
    }
    if (user?.role === 'dispatcher' && c.status === 'pending_verify') {
      buttons.push({ label: '处理', color: 'bg-scenic-700 hover:bg-scenic-800 text-white', onClick: () => openDialog('process', c) });
    }
    if (user?.role === 'manager' && c.status === 'pending_verify' && c.assigned_to) {
      buttons.push({ label: '复核', color: 'bg-scenic-700 hover:bg-scenic-800 text-white', onClick: () => openDialog('review', c) });
    }
    if (user?.role === 'manager' && c.status === 'verify_passed') {
      buttons.push({ label: '回访', color: 'bg-scenic-700 hover:bg-scenic-800 text-white', onClick: () => openDialog('visit', c) });
    }
    return buttons;
  };

  const totalPages = Math.ceil(total / pageSize);

  const DialogOverlay = ({ children, onClose }: { children: React.ReactNode; onClose: () => void }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="card w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-zinc-900">游客投诉</h1>
          <p className="mt-1 text-sm text-zinc-500">共 {total} 条投诉工单</p>
        </div>

        <div className="card mb-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              className="input-field w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                className="input-field pl-9"
                placeholder="搜索工单号、游客姓名、景区"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {user?.role === 'ticket_staff' && (
              <button className="btn-primary flex items-center gap-1.5" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                创建投诉单
              </button>
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/80">
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">工单号</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">游客姓名</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">景区</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">投诉类型</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">优先级</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">状态</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">异常</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">处理人</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">创建人</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">创建时间</th>
                  <th className="px-4 py-3 text-left font-medium text-zinc-600">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? (
                  <tr><td colSpan={11} className="px-4 py-12 text-center text-zinc-400">加载中...</td></tr>
                ) : complaints.length === 0 ? (
                  <tr><td colSpan={11} className="px-4 py-12 text-center text-zinc-400">暂无数据</td></tr>
                ) : (
                  complaints.map((c) => {
                    const actions = getActionButtons(c);
                    return (
                      <tr key={c.id} className="hover:bg-zinc-50/60 transition-colors">
                        <td className="px-4 py-3">
                          <button
                            className="text-scenic-700 hover:text-scenic-900 hover:underline font-medium"
                            onClick={() => navigate(`/complaints/${c.id}`)}
                          >
                            {c.complaint_no}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-zinc-800">{c.tourist_name}</td>
                        <td className="px-4 py-3 text-zinc-800">{c.scenic_spot}</td>
                        <td className="px-4 py-3 text-zinc-800">{COMPLAINT_TYPE_MAP[c.complaint_type] || c.complaint_type}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PRIORITY_CLASS_MAP[c.priority] || ''}`}>
                            {PRIORITY_MAP[c.priority] || c.priority}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={STATUS_CLASS_MAP[c.status] || ''}>{STATUS_MAP[c.status] || c.status}</span>
                        </td>
                        <td className="px-4 py-3">
                          {!c.exception_reasons || c.exception_reasons.length === 0 ? (
                            <span className="text-zinc-300 text-xs">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {c.exception_reasons.map((reason, i) => {
                                const isOverdue = reason === 'overdue';
                                const isMissing = reason === 'missing_evidence';
                                const cls = isOverdue
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : isMissing
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-orange-50 text-orange-700 border-orange-200';
                                return (
                                  <span
                                    key={i}
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium border ${cls}`}
                                    title={EXCEPTION_TYPE_MAP[reason] || reason}
                                  >
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    {EXCEPTION_TYPE_MAP[reason] || reason}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-800">{c.assigned_name || '-'}</td>
                        <td className="px-4 py-3 text-zinc-800">{c.creator_name}</td>
                        <td className="px-4 py-3 text-zinc-500 whitespace-nowrap">{c.created_at}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {actions.map((a, i) => (
                              <button
                                key={i}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${a.color}`}
                                onClick={a.onClick}
                              >
                                {a.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3">
              <p className="text-sm text-zinc-500">
                第 {page} / {totalPages} 页，共 {total} 条
              </p>
              <div className="flex items-center gap-1">
                <button
                  className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-40"
                  disabled={page <= 1}
                  onClick={() => handlePageChange(page - 1)}
                >
                  上一页
                </button>
                <button
                  className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-40"
                  disabled={page >= totalPages}
                  onClick={() => handlePageChange(page + 1)}
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <DialogOverlay onClose={() => setCreateOpen(false)}>
          <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
            <FileText className="h-5 w-5 text-scenic-700" />
            创建投诉单
          </h3>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">游客姓名 <span className="text-red-500">*</span></label>
              <input className="input-field" value={createForm.tourist_name} onChange={(e) => setCreateForm({ ...createForm, tourist_name: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">游客电话</label>
              <input className="input-field" value={createForm.tourist_phone} onChange={(e) => setCreateForm({ ...createForm, tourist_phone: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">景区 <span className="text-red-500">*</span></label>
              <input className="input-field" value={createForm.scenic_spot} onChange={(e) => setCreateForm({ ...createForm, scenic_spot: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">投诉类型 <span className="text-red-500">*</span></label>
              <select className="input-field" value={createForm.complaint_type} onChange={(e) => setCreateForm({ ...createForm, complaint_type: e.target.value })}>
                <option value="">请选择</option>
                {Object.entries(COMPLAINT_TYPE_MAP).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">投诉内容 <span className="text-red-500">*</span></label>
              <textarea className="input-field min-h-[80px]" value={createForm.complaint_content} onChange={(e) => setCreateForm({ ...createForm, complaint_content: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">优先级</label>
              <select className="input-field" value={createForm.priority} onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}>
                {Object.entries(PRIORITY_MAP).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setCreateOpen(false)}>取消</button>
            <button className="btn-primary" disabled={submitting} onClick={handleCreate}>{submitting ? '提交中...' : '提交'}</button>
          </div>
        </DialogOverlay>
      )}

      {correctOpen && activeComplaint && (
        <DialogOverlay onClose={() => setCorrectOpen(false)}>
          <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
            <FileText className="h-5 w-5 text-amber-600" />
            补正工单 - {activeComplaint.complaint_no}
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

      {processOpen && activeComplaint && (
        <DialogOverlay onClose={() => setProcessOpen(false)}>
          <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-scenic-700" />
            处理工单 - {activeComplaint.complaint_no}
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

      {reviewOpen && activeComplaint && (
        <DialogOverlay onClose={() => setReviewOpen(false)}>
          <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-scenic-700" />
            复核工单 - {activeComplaint.complaint_no}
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

      {visitOpen && activeComplaint && (
        <DialogOverlay onClose={() => setVisitOpen(false)}>
          <h3 className="text-lg font-semibold text-zinc-900 mb-4 flex items-center gap-2">
            <Phone className="h-5 w-5 text-scenic-700" />
            回访工单 - {activeComplaint.complaint_no}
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
  );
}

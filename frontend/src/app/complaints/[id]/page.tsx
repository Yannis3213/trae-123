'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Upload, FileText, X, Save, AlertTriangle } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import StatusBadge from '@/components/StatusBadge';
import StepBar from '@/components/StepBar';
import TriCheckCard from '@/components/TriCheckCard';
import AuditTimeline from '@/components/AuditTimeline';
import ProtectedRoute from '@/components/ProtectedRoute';
import { authStore } from '@/store/authStore';
import { api } from '@/lib/api';
import { useFetch } from '@/lib/useFetch';
import type {
  ComplaintDetail,
  TriCheckResult,
  AuditTrailEntry,
  CompensationRegistration,
  ReturnVisitClosure,
} from '@/lib/types';

interface DetailData {
  complaint: ComplaintDetail['complaint'];
  handling: ComplaintDetail['handling'];
  compensation: ComplaintDetail['compensation'];
  visit: ComplaintDetail['return_visit'];
  triCheck: TriCheckResult | null;
  auditTrail: AuditTrailEntry[];
  attachments: ComplaintDetail['attachments'];
}

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#1652f0] focus:border-transparent';

export default function ComplaintDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { role } = authStore();
  const id = Number(params.id);

  const [actionLoading, setActionLoading] = useState(false);
  const [opinion, setOpinion] = useState('');
  const [showOpinion, setShowOpinion] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [uploadCategory, setUploadCategory] = useState('evidence');

  const [compForm, setCompForm] = useState<Partial<CompensationRegistration>>({});
  const [compSaving, setCompSaving] = useState(false);

  const [visitForm, setVisitForm] = useState<Partial<ReturnVisitClosure>>({});
  const [visitSaving, setVisitSaving] = useState(false);

  const { data, loading, refresh } = useFetch<DetailData>(async () => {
    const [detail, tc, at] = await Promise.all([
      api.get<ComplaintDetail>(`/api/complaints/${id}`),
      api.get<TriCheckResult>(`/api/complaints/${id}/tri-check`).catch(() => null),
      api.get<AuditTrailEntry[]>(`/api/complaints/${id}/audit-trail`).catch(() => []),
    ]);
    return {
      complaint: detail.complaint,
      handling: detail.handling,
      compensation: detail.compensation,
      visit: detail.return_visit,
      triCheck: tc,
      auditTrail: at,
      attachments: detail.attachments,
    };
  }, [id]);

  const complaint = data?.complaint ?? null;
  const handling = data?.handling ?? null;
  const compensation = data?.compensation ?? null;
  const visit = data?.visit ?? null;
  const triCheck = data?.triCheck ?? null;
  const auditTrail = data?.auditTrail ?? [];
  const attachments = data?.attachments ?? [];

  const canEditCompensation = role === 'reviewer' && complaint?.status === 'under_review';
  const canEditVisit = role === 'archiver' && complaint?.status === 'under_archive';

  const handleAction = async (action: string) => {
    if (!complaint) return;
    if (complaint.is_overdue && action !== 'correct' && action !== 'submit') {
      alert('客诉已超期，无法进行此操作');
      return;
    }
    setActionLoading(true);
    try {
      await api.post(`/api/complaints/${id}/${action}`, { opinion: opinion || undefined });
      setShowOpinion(false);
      setOpinion('');
      setPendingAction(null);
      refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append('file', f));
    formData.append('category', uploadCategory);
    try {
      await api.upload(`/api/complaints/${id}/attachments`, formData);
      refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : '上传失败');
    }
    e.target.value = '';
  };

  const handleDeleteAttachment = async (attachmentId: number) => {
    try {
      await api.delete(`/api/complaints/${id}/attachments/${attachmentId}`);
      refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败');
    }
  };

  const handleSaveCompensation = async () => {
    setCompSaving(true);
    try {
      await api.put(`/api/complaints/${id}/compensation`, compForm);
      setCompForm({});
      refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : '保存失败');
    } finally {
      setCompSaving(false);
    }
  };

  const handleSaveVisit = async () => {
    setVisitSaving(true);
    try {
      await api.put(`/api/complaints/${id}/return_visit`, visitForm);
      setVisitForm({});
      refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : '保存失败');
    } finally {
      setVisitSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 ml-60 p-6 flex items-center justify-center">
            <div className="text-gray-500">加载中...</div>
          </main>
        </div>
      </ProtectedRoute>
    );
  }

  if (!complaint) {
    return (
      <ProtectedRoute>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 ml-60 p-6">
            <div className="text-gray-500">客诉单不存在</div>
          </main>
        </div>
      </ProtectedRoute>
    );
  }

  const getStatusActions = () => {
    if (!role || !complaint) return [];
    const actions: { label: string; action: string; color: string; needOpinion?: boolean; disabled?: boolean; disabledReason?: string }[] = [];

    const isOverdue = complaint.is_overdue;

    if (role === 'registrar' && complaint.status === 'draft') {
      actions.push({ label: '提交', action: 'submit', color: 'bg-[#1652f0] text-white' });
    }
    if (role === 'reviewer' && complaint.status === 'submitted') {
      actions.push({ label: '处理', action: 'process', color: isOverdue ? 'bg-gray-300 text-gray-500' : 'bg-[#1652f0] text-white', disabled: isOverdue, disabledReason: isOverdue ? '客诉已超期，无法处理' : undefined });
    }
    if (role === 'reviewer' && complaint.status === 'under_review') {
      actions.push({ label: '通过', action: 'approve', color: isOverdue ? 'bg-gray-300 text-gray-500' : 'bg-green-500 text-white', needOpinion: true, disabled: isOverdue, disabledReason: isOverdue ? '客诉已超期，无法审核' : undefined });
      actions.push({ label: '退回', action: 'reject', color: isOverdue ? 'bg-gray-300 text-gray-500' : 'bg-red-500 text-white', needOpinion: true, disabled: isOverdue, disabledReason: isOverdue ? '客诉已超期，无法退回' : undefined });
    }
    if (role === 'archiver' && complaint.status === 'reviewed') {
      actions.push({ label: '审核', action: 'review', color: isOverdue ? 'bg-gray-300 text-gray-500' : 'bg-[#1652f0] text-white', disabled: isOverdue, disabledReason: isOverdue ? '客诉已超期，无法审核' : undefined });
    }
    if (role === 'archiver' && complaint.status === 'under_archive') {
      actions.push({ label: '归档', action: 'archive', color: isOverdue ? 'bg-gray-300 text-gray-500' : 'bg-green-500 text-white', needOpinion: true, disabled: isOverdue, disabledReason: isOverdue ? '客诉已超期，无法归档' : undefined });
      actions.push({ label: '退回', action: 'reject', color: isOverdue ? 'bg-gray-300 text-gray-500' : 'bg-red-500 text-white', needOpinion: true, disabled: isOverdue, disabledReason: isOverdue ? '客诉已超期，无法退回' : undefined });
    }
    if (role === 'registrar' && complaint.status === 'returned') {
      actions.push({ label: '纠正并重新提交', action: 'correct', color: 'bg-orange-500 text-white' });
    }

    return actions;
  };

  const statusActions = getStatusActions();

  const compData = { ...compensation, ...compForm };
  const visitData = { ...visit, ...visitForm };

  const failureReasons = auditTrail
    .filter((t) => t.action === 'reject' && t.opinion && t.opinion.trim() !== '')
    .map((t) => ({ reason: t.opinion!, date: t.created_at }));

  const blockedRecords = auditTrail
    .filter((t) => t.action.endsWith('_blocked') || t.action === 'overdue_blocked')
    .map((t) => ({
      action: t.action,
      reason: t.opinion || t.audit_note || '',
      date: t.created_at,
      fromStatus: t.from_status,
    }));

  const getBlockedCorrection = (action: string) => {
    if (action === 'submit_blocked') return { label: '补正客诉处理', target: 'handling' };
    if (action === 'approve_blocked') return { label: '补填补偿登记', target: 'compensation' };
    if (action === 'archive_blocked') return { label: '补填回访关闭', target: 'visit' };
    return null;
  };

  const scrollToSection = (target: string) => {
    if (target === 'handling') {
      if (complaint?.status === 'returned') router.push(`/complaints/${id}/correct`);
    } else {
      const el = document.getElementById(`${target}-section`);
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 ml-60 p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-bold text-gray-800">客诉单详情</h1>
              <p className="text-sm text-gray-500 mt-0.5">编号: {complaint.complaint_no}</p>
            </div>
            <div className="flex items-center gap-3">
              {complaint.is_overdue && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 border border-red-200 text-red-600 rounded-md text-sm font-medium">
                  <AlertTriangle size={14} />
                  已超期
                </span>
              )}
              <StatusBadge status={complaint.status} />
            </div>
          </div>

          {complaint.is_overdue && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
              <div className="flex items-start gap-3">
                <AlertTriangle size={20} className="text-red-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-red-800">客诉已超期</p>
                  <p className="text-xs text-red-600 mt-1">
                    截止日期: {complaint.deadline ? new Date(complaint.deadline).toLocaleDateString('zh-CN') : '-'}。
                    超期客诉无法进行推进操作，请联系管理员处理。
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-6">
            <StepBar status={complaint.status} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <TriCheckCard
              title="客诉处理"
              complete={triCheck?.complaint_handling?.complete ?? false}
              fields={triCheck?.complaint_handling?.fields ?? []}
              editable={role === 'registrar' && ['draft', 'returned'].includes(complaint.status)}
              onEdit={() => {
                if (complaint.status === 'returned') {
                  router.push(`/complaints/${id}/correct`);
                }
              }}
            />
            <TriCheckCard
              title="补偿登记"
              complete={triCheck?.compensation_registration?.complete ?? false}
              fields={triCheck?.compensation_registration?.fields ?? []}
              editable={canEditCompensation}
              onEdit={() => {
                const el = document.getElementById('compensation-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
            <TriCheckCard
              title="回访关闭"
              complete={triCheck?.return_visit_closure?.complete ?? false}
              fields={triCheck?.return_visit_closure?.fields ?? []}
              editable={canEditVisit}
              onEdit={() => {
                const el = document.getElementById('visit-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </div>

          {(failureReasons.length > 0 || blockedRecords.length > 0) && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg shadow-sm p-5 mb-6">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle size={18} className="text-orange-500" />
                <h3 className="font-semibold text-gray-800">拦截与退回记录（与统计同源）</h3>
              </div>
              <div className="space-y-2">
                {failureReasons.map((item, i) => (
                  <div key={`r-${i}`} className="flex items-start gap-2 text-sm">
                    <span className="text-red-500 mt-0.5">✕</span>
                    <span className="text-gray-700 flex-1">退回: {item.reason}</span>
                    <span className="text-gray-400 text-xs whitespace-nowrap">
                      {new Date(item.date).toLocaleDateString('zh-CN')}
                    </span>
                  </div>
                ))}
                {blockedRecords.map((item, i) => {
                  const correction = getBlockedCorrection(item.action);
                  const actionLabel: Record<string, string> = {
                    submit_blocked: '提交拦截',
                    approve_blocked: '审批拦截',
                    archive_blocked: '归档拦截',
                    process_blocked: '处理拦截',
                    review_blocked: '复核拦截',
                    reject_blocked: '退回拦截',
                    overdue_blocked: '超时拦截',
                  };
                  return (
                    <div key={`b-${i}`} className="flex items-start gap-2 text-sm">
                      <span className="text-orange-500 mt-0.5">⚠</span>
                      <span className="text-gray-700 flex-1">
                        {actionLabel[item.action] || item.action}: {item.reason}
                      </span>
                      {correction && (
                        <button
                          onClick={() => scrollToSection(correction.target)}
                          className="text-xs px-2 py-0.5 bg-[#1652f0] text-white rounded hover:bg-[#1244cc] whitespace-nowrap"
                        >
                          {correction.label}
                        </button>
                      )}
                      <span className="text-gray-400 text-xs whitespace-nowrap">
                        {new Date(item.date).toLocaleDateString('zh-CN')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {handling && (
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-4">
              <h3 className="font-semibold text-gray-800 mb-3">客诉处理信息</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span className="text-gray-500">客诉类型:</span> {handling.complaint_type}</div>
                <div><span className="text-gray-500">门店:</span> {handling.store_name}</div>
                <div><span className="text-gray-500">发生日期:</span> {handling.occurrence_date?.split('T')[0]}</div>
                <div><span className="text-gray-500">顾客:</span> {handling.customer_name}</div>
                <div><span className="text-gray-500">联系方式:</span> {handling.customer_contact}</div>
                <div><span className="text-gray-500">产品:</span> {handling.product_name || '-'}</div>
                <div className="col-span-full"><span className="text-gray-500">客诉内容:</span> {handling.complaint_content}</div>
                <div className="col-span-full"><span className="text-gray-500">处理意见:</span> {handling.handling_opinion}</div>
              </div>
            </div>
          )}

          <div id="compensation-section" className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-800">补偿登记信息</h3>
              {canEditCompensation && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">可编辑</span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  补偿类型{canEditCompensation && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditCompensation ? (
                  <select
                    value={compData.compensation_type || ''}
                    onChange={(e) => setCompForm((p) => ({ ...p, compensation_type: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="">请选择</option>
                    <option value="退款">退款</option>
                    <option value="换货">换货</option>
                    <option value="赔偿">赔偿</option>
                    <option value="优惠券">优惠券</option>
                    <option value="现金赔偿">现金赔偿</option>
                    <option value="整改通知">整改通知</option>
                    <option value="其他">其他</option>
                  </select>
                ) : (
                  <p className="text-sm text-gray-800">{compensation?.compensation_type || '-'}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  补偿金额{canEditCompensation && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditCompensation ? (
                  <input
                    type="number"
                    value={compData.compensation_amount ?? ''}
                    onChange={(e) => setCompForm((p) => ({ ...p, compensation_amount: e.target.value ? Number(e.target.value) : null }))}
                    className={inputClass}
                    min="0"
                    step="0.01"
                    placeholder="请输入金额"
                  />
                ) : (
                  <p className="text-sm text-gray-800">{compensation?.compensation_amount != null ? `¥${compensation.compensation_amount}` : '-'}</p>
                )}
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  补偿原因{canEditCompensation && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditCompensation ? (
                  <textarea
                    value={compData.compensation_reason || ''}
                    onChange={(e) => setCompForm((p) => ({ ...p, compensation_reason: e.target.value }))}
                    className={`${inputClass} min-h-[60px]`}
                    placeholder="请输入补偿原因"
                  />
                ) : (
                  <p className="text-sm text-gray-800">{compensation?.compensation_reason || '-'}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">审批状态</label>
                {canEditCompensation ? (
                  <select
                    value={compData.approval_status || ''}
                    onChange={(e) => setCompForm((p) => ({ ...p, approval_status: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="">请选择</option>
                    <option value="pending">待审批</option>
                    <option value="approved">已审批</option>
                    <option value="rejected">已拒绝</option>
                  </select>
                ) : (
                  <p className="text-sm text-gray-800">{compensation?.approval_status || '-'}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">核验人</label>
                {canEditCompensation ? (
                  <input
                    type="text"
                    value={compData.verifier || ''}
                    onChange={(e) => setCompForm((p) => ({ ...p, verifier: e.target.value }))}
                    className={inputClass}
                    placeholder="核验人姓名"
                  />
                ) : (
                  <p className="text-sm text-gray-800">{compensation?.verifier || '-'}</p>
                )}
              </div>
            </div>
            {canEditCompensation && (
              <div className="flex justify-end mt-4">
                <button
                  onClick={handleSaveCompensation}
                  disabled={compSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc] disabled:opacity-50"
                >
                  <Save size={14} />
                  {compSaving ? '保存中...' : '保存补偿登记'}
                </button>
              </div>
            )}
          </div>

          <div id="visit-section" className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-800">回访关闭信息</h3>
              {canEditVisit && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">可编辑</span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  回访方式{canEditVisit && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditVisit ? (
                  <select
                    value={visitData.visit_method || ''}
                    onChange={(e) => setVisitForm((p) => ({ ...p, visit_method: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="">请选择</option>
                    <option value="电话">电话</option>
                    <option value="电话回访">电话回访</option>
                    <option value="短信">短信</option>
                    <option value="邮件">邮件</option>
                    <option value="上门">上门</option>
                  </select>
                ) : (
                  <p className="text-sm text-gray-800">{visit?.visit_method || '-'}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  回访结果{canEditVisit && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditVisit ? (
                  <select
                    value={visitData.visit_result || ''}
                    onChange={(e) => setVisitForm((p) => ({ ...p, visit_result: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="">请选择</option>
                    <option value="满意">满意</option>
                    <option value="顾客表示满意">顾客表示满意</option>
                    <option value="一般">一般</option>
                    <option value="不满意">不满意</option>
                    <option value="顾客要求进一步赔偿">顾客要求进一步赔偿</option>
                  </select>
                ) : (
                  <p className="text-sm text-gray-800">{visit?.visit_result || '-'}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  顾客满意度{canEditVisit && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditVisit ? (
                  <select
                    value={visitData.customer_satisfaction || ''}
                    onChange={(e) => setVisitForm((p) => ({ ...p, customer_satisfaction: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="">请选择</option>
                    <option value="非常满意">非常满意</option>
                    <option value="满意">满意</option>
                    <option value="一般">一般</option>
                    <option value="不满意">不满意</option>
                    <option value="非常不满意">非常不满意</option>
                  </select>
                ) : (
                  <p className="text-sm text-gray-800">{visit?.customer_satisfaction || '-'}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">回访人</label>
                {canEditVisit ? (
                  <input
                    type="text"
                    value={visitData.visited_by || ''}
                    onChange={(e) => setVisitForm((p) => ({ ...p, visited_by: e.target.value }))}
                    className={inputClass}
                    placeholder="回访人姓名"
                  />
                ) : (
                  <p className="text-sm text-gray-800">{visit?.visited_by || '-'}</p>
                )}
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  关闭证据{canEditVisit && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {canEditVisit ? (
                  <textarea
                    value={visitData.closure_evidence || ''}
                    onChange={(e) => setVisitForm((p) => ({ ...p, closure_evidence: e.target.value }))}
                    className={`${inputClass} min-h-[60px]`}
                    placeholder="请输入关闭证据"
                  />
                ) : (
                  <p className="text-sm text-gray-800">{visit?.closure_evidence || '-'}</p>
                )}
              </div>
            </div>
            {canEditVisit && (
              <div className="flex justify-end mt-4">
                <button
                  onClick={handleSaveVisit}
                  disabled={visitSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc] disabled:opacity-50"
                >
                  <Save size={14} />
                  {visitSaving ? '保存中...' : '保存回访关闭'}
                </button>
              </div>
            )}
          </div>

          {statusActions.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-4">
              <h3 className="font-semibold text-gray-800 mb-3">操作</h3>
              {showOpinion && (
                <div className="mb-3">
                  <label className="block text-sm text-gray-600 mb-1">审核意见</label>
                  <textarea
                    value={opinion}
                    onChange={(e) => setOpinion(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-[#1652f0]"
                    placeholder="请输入审核意见..."
                  />
                </div>
              )}
              <div className="flex gap-3">
                {statusActions.map((action) => (
                  <button
                    key={action.action}
                    onClick={() => {
                      if (action.disabled) return;
                      if (action.needOpinion && !showOpinion) {
                        setShowOpinion(true);
                        setPendingAction(action.action);
                      } else if (action.action === 'correct') {
                        router.push(`/complaints/${id}/correct`);
                      } else {
                        handleAction(pendingAction || action.action);
                      }
                    }}
                    disabled={actionLoading || action.disabled}
                    title={action.disabledReason}
                    className={`px-4 py-2 rounded-md text-sm ${action.color} disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {actionLoading ? '处理中...' : action.label}
                  </button>
                ))}
                {showOpinion && (
                  <button
                    onClick={() => { setShowOpinion(false); setOpinion(''); setPendingAction(null); }}
                    className="px-4 py-2 border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-gray-50"
                  >
                    取消
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-3">附件</h3>
              <div className="mb-3 flex gap-2 items-end">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">分类</label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                    className="px-2 py-1 border border-gray-300 rounded text-sm"
                  >
                    <option value="handling">处理记录</option>
                    <option value="compensation">补偿材料</option>
                    <option value="visit">回访记录</option>
                  </select>
                </div>
                {complaint.status !== 'archived' && (
                  <label className="flex items-center gap-1.5 px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 hover:bg-gray-50 cursor-pointer">
                    <Upload size={14} />
                    上传文件
                    <input type="file" multiple className="hidden" onChange={handleFileUpload} />
                  </label>
                )}
              </div>
              {attachments.length === 0 ? (
                <p className="text-sm text-gray-400">暂无附件</p>
              ) : (
                <div className="space-y-2">
                  {attachments.map((att) => (
                    <div key={att.id} className="flex items-center gap-2 text-sm p-2 bg-gray-50 rounded">
                      <FileText size={14} className="text-gray-400" />
                      <span className="flex-1 text-gray-700 truncate">{att.file_name}</span>
                      <span className="text-xs text-gray-400">{att.file_size ? (att.file_size / 1024).toFixed(1) : '?'}KB</span>
                      <span className="text-xs text-gray-400">{att.category}</span>
                      {complaint.status !== 'archived' && (
                        <button
                          onClick={() => handleDeleteAttachment(att.id)}
                          className="text-red-400 hover:text-red-600"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-3">操作记录</h3>
              <AuditTimeline entries={auditTrail} />
            </div>
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}

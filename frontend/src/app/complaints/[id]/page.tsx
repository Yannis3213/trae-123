'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Upload, FileText, X } from 'lucide-react';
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

  const handleAction = async (action: string) => {
    if (!complaint) return;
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
    const actions: { label: string; action: string; color: string; needOpinion?: boolean }[] = [];

    if (role === 'registrar' && complaint.status === 'draft') {
      actions.push({ label: '提交', action: 'submit', color: 'bg-[#1652f0] text-white' });
    }
    if (role === 'reviewer' && complaint.status === 'submitted') {
      actions.push({ label: '处理', action: 'process', color: 'bg-[#1652f0] text-white' });
    }
    if (role === 'reviewer' && complaint.status === 'under_review') {
      actions.push({ label: '通过', action: 'approve', color: 'bg-green-500 text-white', needOpinion: true });
      actions.push({ label: '退回', action: 'reject', color: 'bg-red-500 text-white', needOpinion: true });
    }
    if (role === 'archiver' && complaint.status === 'reviewed') {
      actions.push({ label: '审核', action: 'review', color: 'bg-[#1652f0] text-white' });
    }
    if (role === 'archiver' && complaint.status === 'under_archive') {
      actions.push({ label: '归档', action: 'archive', color: 'bg-green-500 text-white', needOpinion: true });
      actions.push({ label: '退回', action: 'reject', color: 'bg-red-500 text-white', needOpinion: true });
    }
    if (role === 'registrar' && complaint.status === 'returned') {
      actions.push({ label: '纠正并重新提交', action: 'correct', color: 'bg-orange-500 text-white' });
    }

    return actions;
  };

  const statusActions = getStatusActions();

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
            <StatusBadge status={complaint.status} />
          </div>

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
              editable={role === 'reviewer' && complaint.status === 'under_review'}
            />
            <TriCheckCard
              title="回访关闭"
              complete={triCheck?.return_visit_closure?.complete ?? false}
              fields={triCheck?.return_visit_closure?.fields ?? []}
              editable={role === 'archiver' && complaint.status === 'under_archive'}
            />
          </div>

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

          {compensation && (
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-4">
              <h3 className="font-semibold text-gray-800 mb-3">补偿登记信息</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span className="text-gray-500">补偿类型:</span> {compensation.compensation_type}</div>
                <div><span className="text-gray-500">补偿金额:</span> {compensation.compensation_amount ?? '-'}</div>
                <div><span className="text-gray-500">审批状态:</span> {compensation.approval_status}</div>
                <div className="col-span-full"><span className="text-gray-500">补偿原因:</span> {compensation.compensation_reason}</div>
              </div>
            </div>
          )}

          {visit && (
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5 mb-4">
              <h3 className="font-semibold text-gray-800 mb-3">回访关闭信息</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span className="text-gray-500">回访方式:</span> {visit.visit_method}</div>
                <div><span className="text-gray-500">回访结果:</span> {visit.visit_result}</div>
                <div><span className="text-gray-500">顾客满意度:</span> {visit.customer_satisfaction}</div>
                <div><span className="text-gray-500">回访人:</span> {visit.visited_by || '-'}</div>
                <div className="col-span-full"><span className="text-gray-500">关闭证据:</span> {visit.closure_evidence}</div>
              </div>
            </div>
          )}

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
                      if (action.needOpinion && !showOpinion) {
                        setShowOpinion(true);
                        setPendingAction(action.action);
                      } else if (action.action === 'correct') {
                        router.push(`/complaints/${id}/correct`);
                      } else {
                        handleAction(pendingAction || action.action);
                      }
                    }}
                    disabled={actionLoading}
                    className={`px-4 py-2 rounded-md text-sm ${action.color} disabled:opacity-50`}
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
                    <option value="evidence">证据</option>
                    <option value="handling">处理记录</option>
                    <option value="compensation">补偿材料</option>
                    <option value="visit">回访记录</option>
                    <option value="other">其他</option>
                  </select>
                </div>
                <label className="flex items-center gap-1.5 px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 hover:bg-gray-50 cursor-pointer">
                  <Upload size={14} />
                  上传文件
                  <input type="file" multiple className="hidden" onChange={handleFileUpload} />
                </label>
              </div>
              {attachments.length === 0 ? (
                <p className="text-sm text-gray-400">暂无附件</p>
              ) : (
                <div className="space-y-2">
                  {attachments.map((att) => (
                    <div key={att.id} className="flex items-center gap-2 text-sm p-2 bg-gray-50 rounded">
                      <FileText size={14} className="text-gray-400" />
                      <span className="flex-1 text-gray-700 truncate">{att.file_name}</span>
                      <span className="text-xs text-gray-400">{(att.file_size / 1024).toFixed(1)}KB</span>
                      <span className="text-xs text-gray-400">{att.category}</span>
                      <button
                        onClick={() => handleDeleteAttachment(att.id)}
                        className="text-red-400 hover:text-red-600"
                      >
                        <X size={14} />
                      </button>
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

'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, Edit3, PlayCircle, CheckCircle, PlusCircle, AlertTriangle } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import StatusBadge from '@/components/StatusBadge';
import ProtectedRoute from '@/components/ProtectedRoute';
import { authStore } from '@/store/authStore';
import { complaintStore } from '@/store/complaintStore';
import { api } from '@/lib/api';
import { useFetch } from '@/lib/useFetch';
import type { PaginatedResponse, Complaint, ComplaintStatus } from '@/lib/types';

const statusOptions: { value: ComplaintStatus | ''; label: string }[] = [
  { value: '', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'submitted', label: '已提交' },
  { value: 'under_review', label: '审核中' },
  { value: 'reviewed', label: '已审核' },
  { value: 'under_archive', label: '归档中' },
  { value: 'archived', label: '已归档' },
  { value: 'returned', label: '已退回' },
];

export default function ComplaintsPage() {
  const router = useRouter();
  const { role } = authStore();
  const {
    complaints, total, page, pageSize, filters,
    setComplaints, setPage, setFilters, resetFilters,
  } = complaintStore();

  const { refresh } = useFetch(async () => {
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('page_size', String(pageSize));
      if (filters.status) params.set('status', filters.status);
      if (filters.date_from) params.set('date_from', filters.date_from);
      if (filters.date_to) params.set('date_to', filters.date_to);
      if (filters.batch_no) params.set('batch_no', filters.batch_no);

      const res = await api.get<PaginatedResponse<Complaint>>(`/api/complaints?${params}`);
      setComplaints(res.items, res.total);
      return res;
    } catch {
      setComplaints([], 0);
      return null;
    }
  }, [page, pageSize, filters, setComplaints]);

  useEffect(() => {
    refresh();
  }, [page, pageSize, filters, refresh]);

  const totalPages = Math.ceil(total / pageSize);

  const getActions = (complaint: Complaint) => {
    const actions: { label: string; icon: React.ReactNode; onClick: () => void; variant: string; disabled?: boolean; title?: string }[] = [];

    actions.push({
      label: '查看',
      icon: <Eye size={14} />,
      onClick: () => router.push(`/complaints/${complaint.id}`),
      variant: 'text',
    });

    if (role === 'registrar' && complaint.status === 'returned') {
      actions.push({
        label: '纠正',
        icon: <Edit3 size={14} />,
        onClick: () => router.push(`/complaints/${complaint.id}/correct`),
        variant: 'text-orange',
      });
    }

    if (role === 'reviewer' && complaint.status === 'submitted') {
      actions.push({
        label: '处理',
        icon: <PlayCircle size={14} />,
        onClick: () => !complaint.is_overdue && router.push(`/complaints/${complaint.id}`),
        variant: complaint.is_overdue ? 'text-gray-400' : 'text-blue',
        disabled: complaint.is_overdue,
        title: complaint.is_overdue ? '客诉已超时，无法处理' : undefined,
      });
    }

    if (role === 'reviewer' && complaint.status === 'under_review') {
      actions.push({
        label: '审核',
        icon: <CheckCircle size={14} />,
        onClick: () => !complaint.is_overdue && router.push(`/complaints/${complaint.id}`),
        variant: complaint.is_overdue ? 'text-gray-400' : 'text-green',
        disabled: complaint.is_overdue,
        title: complaint.is_overdue ? '客诉已超时，无法审核' : undefined,
      });
    }

    if (role === 'archiver' && complaint.status === 'reviewed') {
      actions.push({
        label: '审核',
        icon: <CheckCircle size={14} />,
        onClick: () => !complaint.is_overdue && router.push(`/complaints/${complaint.id}`),
        variant: complaint.is_overdue ? 'text-gray-400' : 'text-green',
        disabled: complaint.is_overdue,
        title: complaint.is_overdue ? '客诉已超时，无法审核' : undefined,
      });
    }

    return actions;
  };

  const actionVariantClass: Record<string, string> = {
    text: 'text-gray-600 hover:text-gray-800',
    'text-orange': 'text-orange-500 hover:text-orange-700',
    'text-blue': 'text-blue-500 hover:text-blue-700',
    'text-green': 'text-green-500 hover:text-green-700',
    'text-gray-400': 'text-gray-400 cursor-not-allowed',
  };

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 ml-60 p-6">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-xl font-bold text-gray-800">客诉单列表</h1>
            {role === 'registrar' && (
              <button
                onClick={() => router.push('/complaints/new')}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc]"
              >
                <PlusCircle size={16} />
                发起客诉
              </button>
            )}
          </div>

          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4 mb-4">
            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs text-gray-500 mb-1">状态</label>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters({ status: e.target.value as ComplaintStatus | '' })}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                >
                  {statusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">开始日期</label>
                <input
                  type="date"
                  value={filters.date_from}
                  onChange={(e) => setFilters({ date_from: e.target.value })}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">结束日期</label>
                <input
                  type="date"
                  value={filters.date_to}
                  onChange={(e) => setFilters({ date_to: e.target.value })}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">批次号</label>
                <input
                  type="text"
                  value={filters.batch_no}
                  onChange={(e) => setFilters({ batch_no: e.target.value })}
                  placeholder="批次号"
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm w-32"
                />
              </div>
              <button
                onClick={refresh}
                className="px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc]"
              >
                搜索
              </button>
              <button
                onClick={resetFilters}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md text-sm hover:bg-gray-50"
              >
                重置
              </button>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-4 py-3 font-medium text-gray-600">客诉编号</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">标题</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">状态</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">负责人</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">截止日期</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">创建时间</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">操作</th>
                </tr>
              </thead>
              <tbody>
                {complaints.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-gray-400">暂无数据</td>
                  </tr>
                ) : (
                  complaints.map((complaint, index) => (
                    <tr
                      key={complaint.id}
                      className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'} ${complaint.is_overdue ? 'bg-red-50/80' : ''}`}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">{complaint.complaint_no}</td>
                      <td className="px-4 py-3 text-gray-800">
                        <div className="flex items-center gap-2">
                          {complaint.title}
                          {complaint.is_overdue && (
                            <span className="inline-flex items-center gap-1 text-xs text-red-600 font-medium">
                              <AlertTriangle size={12} />
                              已超时
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={complaint.status} /></td>
                      <td className="px-4 py-3 text-gray-500">{complaint.assignee_id || '-'}</td>
                      <td className={`px-4 py-3 ${complaint.is_overdue ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                        {complaint.deadline ? new Date(complaint.deadline).toLocaleDateString('zh-CN') : '-'}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {new Date(complaint.created_at).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {getActions(complaint).map((action, i) => (
                            <button
                              key={i}
                              onClick={action.onClick}
                              disabled={action.disabled}
                              title={action.title}
                              className={`flex items-center gap-1 text-xs ${actionVariantClass[action.variant]} ${action.disabled ? 'pointer-events-none' : ''}`}
                            >
                              {action.icon}
                              {action.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <span className="text-sm text-gray-500">共 {total} 条</span>
              <div className="flex gap-1">
                <button
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1}
                  className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                >
                  上一页
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => Math.abs(p - page) <= 2 || p === 1 || p === totalPages)
                  .map((p, i, arr) => (
                    <span key={p}>
                      {i > 0 && arr[i - 1] !== p - 1 && <span className="px-1 text-gray-400">...</span>}
                      <button
                        onClick={() => setPage(p)}
                        className={`px-3 py-1 border rounded text-sm ${
                          p === page
                            ? 'bg-[#1652f0] text-white border-[#1652f0]'
                            : 'border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {p}
                      </button>
                    </span>
                  ))}
                <button
                  onClick={() => setPage(page + 1)}
                  disabled={page >= totalPages}
                  className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}

import { useEffect, useState, useCallback } from 'react';
import { useComplaintStore, type ComplaintStatus, type ComplaintStage } from '@/stores/complaint';
import { useAuthStore } from '@/stores/auth';
import {
  Search, RotateCcw, Eye, ChevronLeft, ChevronRight,
  ArrowLeftCircle, Edit3, AlertTriangle, CheckSquare, Square
} from 'lucide-react';

const statusMap: Record<ComplaintStatus, { label: string; badgeClass: string }> = {
  pending_submit: { label: '待提交', badgeClass: 'badge-draft' },
  submitted: { label: '已提交', badgeClass: 'badge-submitted' },
  returned: { label: '已退回', badgeClass: 'badge-returned' },
  resubmitted: { label: '重新提交', badgeClass: 'badge-resubmitted' },
  completed: { label: '已完成', badgeClass: 'badge-completed' },
};

const stageMap: Record<ComplaintStage, string> = {
  complaint_acceptance: '投诉受理',
  liability_determination: '责任认定',
  return_visit_closure: '回访销项',
};

export default function ComplaintList() {
  const {
    complaints, total, filters, loading,
    setFilters, resetFilters, fetchComplaints, batchOperation,
  } = useComplaintStore();

  const { isAuthenticated, restoreSession } = useAuthStore();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchAction, setBatchAction] = useState('');

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    if (!isAuthenticated && !localStorage.getItem('token')) {
      window.location.href = '/login';
      return;
    }
    fetchComplaints(filters);
  }, [filters, fetchComplaints, isAuthenticated]);

  const totalPages = Math.ceil(total / (filters.page_size || 10));
  const currentPage = filters.page || 1;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === complaints.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(complaints.map((c) => c.id)));
    }
  };

  const handleBatchAction = async () => {
    if (!batchAction || selectedIds.size === 0) return;
    try {
      await batchOperation(Array.from(selectedIds), batchAction);
      setSelectedIds(new Set());
      setBatchAction('');
    } catch (e: any) {
      alert(e.message || '批量操作失败');
    }
  };

  const handleReset = () => {
    resetFilters();
  };

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">状态</label>
            <select
              value={filters.status || ''}
              onChange={(e) => setFilters({ status: e.target.value, page: 1 })}
              className="select-field w-36"
            >
              <option value="">全部状态</option>
              {Object.entries(statusMap).map(([key, val]) => (
                <option key={key} value={key}>{val.label}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">阶段</label>
            <select
              value={filters.stage || ''}
              onChange={(e) => setFilters({ stage: e.target.value, page: 1 })}
              className="select-field w-36"
            >
              <option value="">全部阶段</option>
              {Object.entries(stageMap).map(([key, val]) => (
                <option key={key} value={key}>{val}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">搜索</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={filters.keyword || ''}
                onChange={(e) => setFilters({ keyword: e.target.value, page: 1 })}
                placeholder="投诉单号/客户姓名"
                className="input-field pl-10 w-56"
              />
            </div>
          </div>

          <button onClick={handleReset} className="btn-outline flex items-center gap-1.5 h-9">
            <RotateCcw className="w-3.5 h-3.5" />
            重置
          </button>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="card p-3 flex items-center gap-4 bg-accent-50 border-accent-200">
          <span className="text-sm text-accent-700 font-medium">
            已选择 {selectedIds.size} 项
          </span>
          <select
            value={batchAction}
            onChange={(e) => setBatchAction(e.target.value)}
            className="select-field w-32"
          >
            <option value="">批量操作</option>
            <option value="return">退回</option>
            <option value="mark_correct">补正标记</option>
          </select>
          <button
            onClick={handleBatchAction}
            disabled={!batchAction}
            className="btn-accent disabled:opacity-50 disabled:cursor-not-allowed"
          >
            执行
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left w-10">
                  <button onClick={toggleSelectAll} className="text-gray-400 hover:text-primary-600">
                    {selectedIds.size === complaints.length && complaints.length > 0 ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">投诉单号</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">客户姓名</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">阶段</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">状态</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">当前处理人</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">逾期</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <span className="inline-block w-4 h-4 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin" />
                      加载中...
                    </div>
                  </td>
                </tr>
              ) : complaints.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-gray-400">
                    暂无数据
                  </td>
                </tr>
              ) : (
                complaints.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <button onClick={() => toggleSelect(c.id)} className="text-gray-400 hover:text-primary-600">
                        {selectedIds.has(c.id) ? (
                          <CheckSquare className="w-4 h-4 text-primary-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono text-primary-700">{c.complaintNo}</td>
                    <td className="px-4 py-3">{c.customerName}</td>
                    <td className="px-4 py-3">{stageMap[c.stage]}</td>
                    <td className="px-4 py-3">
                      <span className={statusMap[c.status].badgeClass}>
                        {statusMap[c.status].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{c.currentHandlerName || '-'}</td>
                    <td className="px-4 py-3">
                      {c.overdue ? (
                        <span className="inline-flex items-center gap-1 text-red-500 text-xs font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          逾期
                        </span>
                      ) : (
                        <span className="text-gray-300">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={`/complaint/${c.id}`}
                        className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-800 text-sm"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        查看
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
            <span className="text-xs text-gray-500">
              共 {total} 条记录，第 {currentPage}/{totalPages} 页
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setFilters({ page: currentPage - 1 })}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-[6px] hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                const p = i + 1;
                return (
                  <button
                    key={p}
                    onClick={() => setFilters({ page: p })}
                    className={`w-8 h-8 rounded-[6px] text-sm ${
                      currentPage === p
                        ? 'bg-primary-800 text-white'
                        : 'hover:bg-gray-100 text-gray-600'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
              <button
                onClick={() => setFilters({ page: currentPage + 1 })}
                disabled={currentPage >= totalPages}
                className="p-1.5 rounded-[6px] hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

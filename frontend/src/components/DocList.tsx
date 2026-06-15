import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../lib/api';
import StatusBadge from './StatusBadge';
import StatsCards from './StatsCards';
import type { OfficialDocument, DocStats, DocStatus, UserRole, DocStateChangedDetail } from '../lib/types';
import { ROLE_MAP } from '../lib/types';

interface DocListProps {
  userRole: UserRole;
  onSelectDoc: (docId: number) => void;
  selectedDocId?: number;
}

export default function DocList({ userRole, onSelectDoc, selectedDocId }: DocListProps) {
  const [docs, setDocs] = useState<OfficialDocument[]>([]);
  const [stats, setStats] = useState<DocStats | null>(null);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getDocs({
        status: statusFilter === 'all' ? '' : statusFilter,
        keyword,
        page,
        page_size: 10,
      });
      setDocs(result.list);
      setStats(result.stats);
      setTotal(result.total);
    } catch (err) {
      console.error('Failed to load docs:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, keyword, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const statusTabs = [
    { key: 'all', label: '全部' },
    { key: 'pending', label: '待接单' },
    { key: 'accepted', label: '已接单' },
    { key: 'verified', label: '验收通过' },
  ];

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
  };

  const priorityLabel: Record<string, { text: string; class: string }> = {
    urgent: { text: '紧急', class: 'bg-red-100 text-red-700' },
    high: { text: '高', class: 'bg-orange-100 text-orange-700' },
    normal: { text: '普通', class: 'bg-gray-100 text-gray-700' },
    low: { text: '低', class: 'bg-gray-50 text-gray-500' },
  };

  const refresh = () => {
    loadData();
  };

  const statusFilterRef = useRef(statusFilter);
  const keywordRef = useRef(keyword);
  const pageRef = useRef(page);
  const selectedDocIdRef = useRef(selectedDocId);
  const docsRef = useRef(docs);

  useEffect(() => { statusFilterRef.current = statusFilter; }, [statusFilter]);
  useEffect(() => { keywordRef.current = keyword; }, [keyword]);
  useEffect(() => { pageRef.current = page; }, [page]);
  useEffect(() => { selectedDocIdRef.current = selectedDocId; }, [selectedDocId]);
  useEffect(() => { docsRef.current = docs; }, [docs]);

  const dispatchSelectionChange = (detail: {
    docId: number;
    removed: boolean;
    fallbackDocId?: number | null;
  }) => {
    window.dispatchEvent(new CustomEvent('doc-selection-changed', { detail }));
  };

  const statusMatchesFilter = (status: DocStatus, filter: string): boolean => {
    if (!filter || filter === 'all') return true;
    return status === filter;
  };

  const loadDataWithCurrentState = async () => {
    setLoading(true);
    try {
      const result = await api.getDocs({
        status: statusFilterRef.current === 'all' ? '' : statusFilterRef.current,
        keyword: keywordRef.current,
        page: pageRef.current,
        page_size: 10,
      });
      setDocs(result.list);
      setStats(result.stats);
      setTotal(result.total);
    } catch (err) {
      console.error('Failed to load docs:', err);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    const handleStateChanged = async (e: any) => {
      const detail = e.detail as DocStateChangedDetail;
      if (!detail?.document) return;

      const { document: updatedDoc, stats: newStats, new_status, old_status, action } = detail;
      const currentFilter = statusFilterRef.current;
      const currentPage = pageRef.current;
      const isSelected = selectedDocIdRef.current === updatedDoc.id;

      if (newStats) {
        setStats(newStats);
      }

      const oldMatches = statusMatchesFilter(old_status, currentFilter);
      const newMatches = statusMatchesFilter(new_status as DocStatus, currentFilter);
      const statusChanged = old_status !== new_status;

      if (!statusChanged && newMatches) {
        setDocs((prevDocs) => {
          const exists = prevDocs.some((d) => d.id === updatedDoc.id);
          if (exists) {
            return prevDocs.map((d) => (d.id === updatedDoc.id ? { ...d, ...updatedDoc } : d));
          }
          return prevDocs;
        });
        return;
      }

      if (statusChanged && oldMatches && !newMatches) {
        const prevDocs = docsRef.current;
        const remainingDocs = prevDocs.filter((d) => d.id !== updatedDoc.id);
        setDocs(remainingDocs);

        if (remainingDocs.length === 0 && currentPage > 1) {
          setPage(Math.max(1, currentPage - 1));
        } else {
          await loadDataWithCurrentState();
        }

        if (isSelected) {
          dispatchSelectionChange({
            docId: updatedDoc.id,
            removed: true,
            fallbackDocId: null,
          });
        }
        return;
      }

      if (statusChanged && !oldMatches && newMatches) {
        await loadDataWithCurrentState();
        return;
      }

      if (statusChanged && oldMatches && newMatches) {
        setDocs((prevDocs) => {
          const exists = prevDocs.some((d) => d.id === updatedDoc.id);
          if (exists) {
            return prevDocs.map((d) => (d.id === updatedDoc.id ? { ...d, ...updatedDoc } : d));
          }
          return prevDocs;
        });
        return;
      }
    };

    const handleRefresh = () => {
      loadData();
    };

    window.addEventListener('doc-state-changed', handleStateChanged);
    window.addEventListener('doc-list-needs-refresh', handleRefresh);
    return () => {
      window.removeEventListener('doc-state-changed', handleStateChanged);
      window.removeEventListener('doc-list-needs-refresh', handleRefresh);
    };
  }, [loadData]);

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-gray-800 mb-2">官文处理单</h2>
        <p className="text-sm text-gray-500">当前身份：{ROLE_MAP[userRole]}</p>
      </div>

      {stats && <StatsCards stats={stats} />}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-4 border-b border-gray-100">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-lg">
              {statusTabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => { setStatusFilter(tab.key); setPage(1); }}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${
                    statusFilter === tab.key
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-gray-600 hover:text-gray-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={keyword}
                onChange={(e) => { setKeyword(e.target.value); setPage(1); }}
                placeholder="搜索官文号、标题、申请人..."
                className="flex-1 sm:w-64 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <button
                onClick={refresh}
                className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                title="刷新"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-gray-400">加载中...</div>
          ) : docs.length === 0 ? (
            <div className="p-12 text-center text-gray-400">暂无数据</div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">官文号</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标题</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">申请人</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">优先级</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">截止日期</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">补正次数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {docs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => onSelectDoc(doc.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedDocId === doc.id
                        ? 'bg-blue-50'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm font-medium text-blue-600">{doc.doc_no}</span>
                      {doc.is_overdue && (
                        <span className="ml-2 text-xs text-red-600 font-medium">⚠️ 逾期</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-gray-900">{doc.title}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-gray-600">{doc.applicant}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.status as DocStatus} size="sm" />
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${priorityLabel[doc.priority]?.class || priorityLabel.normal.class}`}>
                        {priorityLabel[doc.priority]?.text || '普通'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-sm ${doc.is_overdue ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                        {formatDate(doc.due_date)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {doc.correction_count > 0 ? (
                        <span className="text-sm text-orange-600 font-medium">{doc.correction_count} 次</span>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
          <span className="text-sm text-gray-500">共 {total} 条</span>
          <div className="flex gap-1">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-3 py-1 text-sm border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              上一页
            </button>
            <span className="px-3 py-1 text-sm text-gray-600">第 {page} 页</span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={docs.length < 10}
              className="px-3 py-1 text-sm border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              下一页
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

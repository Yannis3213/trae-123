import { useEffect, useState, useMemo } from 'react';
import {
  BookOpen, ChevronDown, ChevronUp, CheckCircle,
  XCircle, AlertTriangle, Copy, ArrowLeftRight, Loader2, Ban, CheckCheck, Database
} from 'lucide-react';

interface ImportRow {
  id: string;
  batchId: string;
  complaintNo: string;
  complaintId: string | null;
  customerName: string | null;
  rawBatch: string | null;
  rawData: string;
  status: 'success' | 'failed' | 'duplicate' | 'diff' | 'imported';
  errorMessage: string | null;
  reason: string | null;
  interceptTime: string | null;
  diffDetail: string | null;
  isDuplicate: boolean;
}

interface Batch {
  id: string;
  batchNo: string;
  source: string;
  totalRows: number;
  successCount: number;
  failCount: number;
  diffCount: number;
  duplicateCount: number;
  importedAt: string;
  details?: ImportRow[];
}

interface DuplicateEntry extends ImportRow {
  originalBatchNo?: string;
  interceptedAt?: string;
}

export default function LedgerManager() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedDiffId, setExpandedDiffId] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateEntry[]>([]);
  const [duplicatesLoading, setDuplicatesLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'batches' | 'duplicates'>('batches');

  useEffect(() => {
    fetchBatches();
    fetchDuplicates();
  }, []);

  const getAuthHeaders = (): Record<string, string> => {
    const token = localStorage.getItem('token');
    if (token) return { 'Authorization': `Bearer ${token}` };
    return {};
  };

  const fetchBatches = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/ledger/batches', {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('获取批次列表失败');
      const data = await res.json();
      setBatches(data.items || data);
    } catch {
      setBatches([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchDuplicates = async () => {
    setDuplicatesLoading(true);
    try {
      const res = await fetch('/api/ledger/duplicates', {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('获取重复拦截列表失败');
      const data = await res.json();
      setDuplicates(data.items || data);
    } catch {
      setDuplicates([]);
    } finally {
      setDuplicatesLoading(false);
    }
  };

  const toggleExpand = async (batch: Batch) => {
    if (expandedId === batch.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(batch.id);
    if (!batch.details) {
      try {
        const res = await fetch(`/api/ledger/batches/${batch.id}`, {
          headers: { ...getAuthHeaders() },
        });
        if (!res.ok) throw new Error('获取明细失败');
        const data = await res.json();
        const rows: ImportRow[] = data.rows || [];
        setBatches((prev) =>
          prev.map((b) => (b.id === batch.id ? { ...b, details: rows } : b))
        );
      } catch {}
    }
  };

  const toggleDiffExpand = (rowId: string) => {
    setExpandedDiffId(expandedDiffId === rowId ? null : rowId);
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'imported':
        return <CheckCheck className="w-4 h-4 text-emerald-600" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-500" />;
      case 'diff':
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case 'duplicate':
        return <Copy className="w-4 h-4 text-orange-500" />;
      default:
        return null;
    }
  };

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      success: '待入库',
      imported: '已入库',
      failed: '失败',
      diff: '差异',
      duplicate: '重复',
    };
    return map[status] || status;
  };

  const statusClass = (status: string) => {
    const map: Record<string, string> = {
      success: 'text-green-600',
      imported: 'text-emerald-700',
      failed: 'text-red-600',
      diff: 'text-yellow-600',
      duplicate: 'text-orange-600',
    };
    return map[status] || 'text-gray-600';
  };

  const renderDiffDetail = (row: ImportRow, compact = false) => {
    if (!row.diffDetail) return <span className="text-gray-300">-</span>;
    let parsed: any = null;
    try {
      parsed = JSON.parse(row.diffDetail);
    } catch {}
    if (parsed && typeof parsed === 'object') {
      const keys = Object.keys(parsed);
      if (compact) {
        return (
          <span className="text-xs text-yellow-700 bg-yellow-50 px-2 py-1 rounded">
            {keys.length} 处差异
          </span>
        );
      }
      return (
        <div className="space-y-1 text-xs">
          {keys.map((k) => (
            <div key={k} className="flex gap-2">
              <span className="text-gray-500">{k}:</span>
              <span className="text-red-500">{parsed[k].old}</span>
              <ArrowLeftRight className="w-3 h-3 text-yellow-500 mt-0.5" />
              <span className="text-green-600">{parsed[k].new}</span>
            </div>
          ))}
        </div>
      );
    }
    if (/^[0-9a-f-]{30,}$/.test(row.diffDetail)) {
      return <span className="text-gray-300">-</span>;
    }
    return (
      <span className="text-xs text-yellow-700 bg-yellow-50 px-2 py-1 rounded">
        {row.diffDetail}
      </span>
    );
  };

  const batchStatusCounts = (details: ImportRow[]) => {
    const counts = { pending: 0, imported: 0, failed: 0, diff: 0, duplicate: 0 };
    for (const d of details) {
      switch (d.status) {
        case 'success': counts.pending++; break;
        case 'imported': counts.imported++; break;
        case 'failed': counts.failed++; break;
        case 'diff': counts.diff++; break;
        case 'duplicate': counts.duplicate++; break;
      }
    }
    return counts;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-primary-600" />
          台账管理
        </h2>
      </div>

      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('batches')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === 'batches'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          批次列表
        </button>
        <button
          onClick={() => setActiveTab('duplicates')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === 'duplicates'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          重复拦截
          {duplicates.length > 0 && (
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 text-xs font-medium bg-red-100 text-red-600 rounded-full">
              {duplicates.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'batches' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-left w-8"></th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">批次号</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">来源</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">总行数</th>
                  <th className="px-4 py-3 text-center text-emerald-700 font-medium">已入库</th>
                  <th className="px-4 py-3 text-center text-green-600 font-medium">待入库</th>
                  <th className="px-4 py-3 text-center text-red-600 font-medium">失败</th>
                  <th className="px-4 py-3 text-center text-yellow-600 font-medium">差异</th>
                  <th className="px-4 py-3 text-center text-orange-600 font-medium">重复</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">导入时间</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center text-gray-400">
                      <Loader2 className="inline-block w-4 h-4 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin mr-2" />
                      加载中...
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center text-gray-400">暂无批次数据</td>
                  </tr>
                ) : (
                  batches.map((batch) => {
                    const counts = batch.details ? batchStatusCounts(batch.details) : null;
                    return (
                      <>
                        <tr
                          key={batch.id}
                          className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => toggleExpand(batch)}
                        >
                          <td className="px-4 py-3">
                            {expandedId === batch.id ? (
                              <ChevronUp className="w-4 h-4 text-gray-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-gray-400" />
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-primary-700">{batch.batchNo}</td>
                          <td className="px-4 py-3 text-gray-600">{batch.source}</td>
                          <td className="px-4 py-3 text-gray-900 font-medium">{batch.totalRows}</td>
                          <td className="px-4 py-3 text-center text-emerald-700">{counts ? counts.imported : (batch as any).importedCount ?? '-'}</td>
                          <td className="px-4 py-3 text-center text-green-600">{counts ? counts.pending : (batch as any).pendingCount ?? batch.successCount}</td>
                          <td className="px-4 py-3 text-center text-red-600">{counts ? counts.failed : (batch as any).failedCount ?? batch.failCount}</td>
                          <td className="px-4 py-3 text-center text-yellow-600">{counts ? counts.diff : (batch as any).diffCount ?? batch.diffCount}</td>
                          <td className="px-4 py-3 text-center text-orange-600">{counts ? counts.duplicate : (batch as any).duplicateCount ?? batch.duplicateCount}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{batch.importedAt}</td>
                        </tr>

                      {expandedId === batch.id && (
                        <tr key={`${batch.id}-detail`}>
                          <td colSpan={10} className="px-4 py-3 bg-gray-50/50">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b border-gray-200">
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium w-10"></th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">投诉单号</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">客户姓名</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">原始批次</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">状态</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">拦截/入库时间</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">关联投诉单</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">原因</th>
                                  <th className="px-3 py-2 text-left text-gray-500 font-medium">差异详情</th>
                                </tr>
                              </thead>
                              <tbody>
                                {batch.details ? (
                                  batch.details.map((d) => (
                                    <>
                                      <tr key={d.id} className="border-b border-gray-100">
                                        <td className="px-3 py-2">
                                          {d.status === 'diff' && (
                                            <ChevronDown
                                              className={`w-4 h-4 cursor-pointer text-gray-400 transition-transform ${
                                                expandedDiffId === d.id ? 'rotate-180' : ''
                                              }`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                toggleDiffExpand(d.id);
                                              }}
                                            />
                                          )}
                                        </td>
                                        <td className="px-3 py-2 text-gray-700 font-mono">{d.complaintNo}</td>
                                        <td className="px-3 py-2 text-gray-800">{d.customerName || '-'}</td>
                                        <td className="px-3 py-2 font-mono text-primary-700 text-xs">{d.rawBatch || '-'}</td>
                                        <td className="px-3 py-2">
                                          <span className={`inline-flex items-center gap-1 ${statusClass(d.status)}`}>
                                            {statusIcon(d.status)}
                                            {statusLabel(d.status)}
                                          </span>
                                        </td>
                                        <td className="px-3 py-2 text-gray-500 text-xs">
                                          {d.status === 'imported' || d.status === 'duplicate' || d.status === 'diff'
                                            ? (d.interceptTime || '-')
                                            : '-'}
                                        </td>
                                        <td className="px-3 py-2 text-xs">
                                          {d.status === 'imported' && d.complaintId ? (
                                            <a
                                              href={`/complaint/${d.complaintId}`}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="inline-flex items-center gap-1 text-primary-700 hover:text-primary-900 font-mono"
                                            >
                                              <Database className="w-3.5 h-3.5" />
                                              查看详情
                                            </a>
                                          ) : d.status === 'duplicate' || d.status === 'diff' ? (
                                            <span className="text-gray-400">已存在</span>
                                          ) : (
                                            <span className="text-gray-300">-</span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2 text-xs">
                                          {d.status === 'failed' ? (
                                            <span className="text-red-600">{d.errorMessage || d.reason || '-'}</span>
                                          ) : d.status === 'duplicate' || d.status === 'diff' ? (
                                            <span className="text-orange-600">{d.reason || d.errorMessage || '-'}</span>
                                          ) : d.status === 'imported' ? (
                                            <span className="text-emerald-600">已成功入库</span>
                                          ) : (
                                            <span className="text-gray-400">-</span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2">
                                          {d.status === 'diff' ? (
                                            d.diffDetail ? (
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  toggleDiffExpand(d.id);
                                                }}
                                                className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-800"
                                              >
                                                <ArrowLeftRight className="w-3 h-3" />
                                                查看差异
                                              </button>
                                            ) : (
                                              <span className="text-gray-300">-</span>
                                            )
                                          ) : (
                                            renderDiffDetail(d)
                                          )}
                                        </td>
                                      </tr>
                                      {expandedDiffId === d.id && d.status === 'diff' && (
                                        <tr key={`${d.id}-diff`} className="bg-yellow-50/50">
                                          <td colSpan={9} className="px-6 py-3">
                                            <div className="flex items-start gap-2">
                                              <AlertTriangle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                                              <div>
                                                <p className="text-xs font-medium text-yellow-800 mb-1">差异详情</p>
                                                <p className="text-sm text-yellow-900 whitespace-pre-wrap">
                                                  {renderDiffDetail(d) || '无差异详情'}
                                                </p>
                                              </div>
                                            </div>
                                          </td>
                                        </tr>
                                      )}
                                    </>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={9} className="px-3 py-4 text-center text-gray-400">
                                      <Loader2 className="inline-block w-3 h-3 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin mr-2" />
                                      加载明细...
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'duplicates' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">投诉单号</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">客户姓名</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">原始批次</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">状态</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">拦截时间</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">原因</th>
                </tr>
              </thead>
              <tbody>
                {duplicatesLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-gray-400">
                      <Loader2 className="inline-block w-4 h-4 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin mr-2" />
                      加载中...
                    </td>
                  </tr>
                ) : duplicates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-gray-400">暂无重复拦截记录</td>
                  </tr>
                ) : (
                  duplicates.map((entry) => (
                    <tr key={entry.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-gray-700">{entry.complaintNo}</td>
                      <td className="px-4 py-3 text-gray-800">{entry.customerName || '-'}</td>
                      <td className="px-4 py-3 font-mono text-primary-700 text-xs">
                        {entry.rawBatch || entry.originalBatchNo || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${statusClass(entry.status)}`}>
                          {statusIcon(entry.status)}
                          {statusLabel(entry.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">
                        {entry.interceptTime || entry.interceptedAt || '-'}
                      </td>
                      <td className="px-4 py-3 text-orange-600 text-xs">{entry.reason || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  BookOpen, ChevronDown, ChevronUp, CheckCircle,
  XCircle, AlertTriangle, Copy, ArrowLeftRight
} from 'lucide-react';

interface ImportRow {
  id: string;
  batchId: string;
  complaintNo: string;
  rawData: string;
  status: 'success' | 'failed' | 'duplicate' | 'diff';
  errorMessage: string | null;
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

export default function LedgerManager() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedDiffDetail, setSelectedDiffDetail] = useState<ImportRow | null>(null);

  useEffect(() => {
    fetchBatches();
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

  const statusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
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
      success: '成功',
      failed: '失败',
      diff: '差异',
      duplicate: '重复',
    };
    return map[status] || status;
  };

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
        <BookOpen className="w-5 h-5 text-primary-600" />
        台账管理
      </h2>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left w-8"></th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">批次号</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">来源</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">总行数</th>
                <th className="px-4 py-3 text-center text-green-600 font-medium">成功</th>
                <th className="px-4 py-3 text-center text-red-600 font-medium">失败</th>
                <th className="px-4 py-3 text-center text-yellow-600 font-medium">差异</th>
                <th className="px-4 py-3 text-center text-orange-600 font-medium">重复</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">导入时间</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-400">
                    <span className="inline-block w-4 h-4 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin mr-2" />
                    加载中...
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-400">暂无批次数据</td>
                </tr>
              ) : (
                batches.map((batch) => (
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
                      <td className="px-4 py-3 text-center text-green-600">{batch.successCount}</td>
                      <td className="px-4 py-3 text-center text-red-600">{batch.failCount}</td>
                      <td className="px-4 py-3 text-center text-yellow-600">{batch.diffCount}</td>
                      <td className="px-4 py-3 text-center text-orange-600">{batch.duplicateCount}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{batch.importedAt}</td>
                    </tr>

                    {expandedId === batch.id && (
                      <tr key={`${batch.id}-detail`}>
                        <td colSpan={9} className="px-4 py-3 bg-gray-50/50">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-gray-200">
                                <th className="px-3 py-2 text-left text-gray-500 font-medium">投诉单号</th>
                                <th className="px-3 py-2 text-left text-gray-500 font-medium">状态</th>
                                <th className="px-3 py-2 text-left text-gray-500 font-medium">错误信息</th>
                                <th className="px-3 py-2 text-left text-gray-500 font-medium">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {batch.details ? (
                                batch.details.map((d) => (
                                  <tr key={d.id} className="border-b border-gray-100">
                                    <td className="px-3 py-2 text-gray-700 font-mono">{d.complaintNo}</td>
                                    <td className="px-3 py-2">
                                      <span className="inline-flex items-center gap-1">
                                        {statusIcon(d.status)}
                                        {statusLabel(d.status)}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2 text-red-500 text-xs">{d.errorMessage || '-'}</td>
                                    <td className="px-3 py-2">
                                      {d.status === 'diff' && (
                                        <button
                                          onClick={() => setSelectedDiffDetail(d)}
                                          className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-800 text-xs"
                                        >
                                          <ArrowLeftRight className="w-3 h-3" />
                                          对比
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={4} className="px-3 py-4 text-center text-gray-400">
                                    <span className="inline-block w-3 h-3 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin mr-2" />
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

      {selectedDiffDetail && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
          <div className="bg-white rounded-[6px] p-6 w-full max-w-3xl shadow-xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-primary-600" />
                差异详情
              </h3>
              <button
                onClick={() => setSelectedDiffDetail(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div>
              <p className="text-sm text-gray-700">{selectedDiffDetail.diffDetail || '无差异详情'}</p>
            </div>
            <div className="flex justify-end mt-4">
              <button onClick={() => setSelectedDiffDetail(null)} className="btn-outline">关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

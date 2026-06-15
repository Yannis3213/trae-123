import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, Square, Send, XCircle, CheckCircle, AlertTriangle } from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { STATUS_MAP, OVERDUE_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { Declaration, BatchResult } from '@/lib/api';

const processingActions = [
  { value: 'archived', label: '批量归档', statuses: ['reviewed'], needReason: false, desc: '风控经理批量归档已复核的申报单' },
  { value: 'returned', label: '批量复核退回', statuses: ['reviewed'], needReason: true, desc: '风控经理批量将已复核申报单退回补正（reviewed → returned）' },
  { value: 'pending', label: '批量退回补正', statuses: ['processing'], needReason: true, desc: '客户经理或风控经理批量退回处理中申报单（processing → pending）' },
  { value: 'processing', label: '批量开始处理', statuses: ['transferred', 'returned'], needReason: false, desc: '交易专员批量开始处理已认领/退回申报单' },
  { value: 'reviewed', label: '批量提交复核', statuses: ['processing'], needReason: false, desc: '交易专员批量提交处理完的申报单进入复核' },
  { value: 'transferred', label: '批量认领', statuses: ['pending'], needReason: false, desc: '交易专员批量认领待分派申报单' },
];

export default function BatchProcess() {
  const { list, loading, fetchList, fetchStats, batchProcess, batchOverdue, addToast, setFilters, filters } = useDeclarationStore();
  const [searchParams] = useSearchParams();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [results, setResults] = useState<{ declarationId: number; serial_no: string; success: boolean; reason?: string }[] | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [processing, setProcessing] = useState(false);

  const mode = searchParams.get('mode') || 'processing';

  useEffect(() => {
    if (mode === 'overdue') {
      setFilters({ overdue: 'overdue' });
    } else {
      setFilters({ overdue: '' });
    }
  }, [mode, setFilters]);

  useEffect(() => {
    fetchList();
  }, [filters.overdue]);

  const filteredList = useMemo(() => {
    if (mode === 'overdue') {
      return list.filter((d) => d.overdue_level === 'overdue');
    }
    return list;
  }, [list, mode]);

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === filteredList.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredList.map((d) => d.id)));
    }
  };

  const handleSubmit = async () => {
    if (selected.size === 0) {
      addToast('error', '请选择申报单');
      return;
    }

    if (mode === 'processing' && !action) {
      addToast('error', '请选择操作');
      return;
    }

    const currentAction = processingActions.find((a) => a.value === action);
    if (currentAction?.needReason && !reason.trim()) {
      addToast('error', currentAction.value === 'returned' ? '复核退回需填写原因' : '退回补正需填写原因');
      return;
    }

    setProcessing(true);
    try {
      if (mode === 'overdue') {
        const nextStatusMap: Record<string, string> = {
          pending: 'transferred',
          transferred: 'processing',
          processing: 'reviewed',
          reviewed: 'archived',
          returned: 'processing',
        };
        const items = filteredList
          .filter((d) => selected.has(d.id))
          .map((d) => ({
            declarationId: d.id,
            version: d.version,
            toStatus: nextStatusMap[d.status] || d.status,
          }));
        const res = await batchOverdue(items);
        handleBatchResults(res, filteredList);
      } else {
        const needReason = currentAction?.needReason;
        const items = filteredList
          .filter((d) => selected.has(d.id))
          .map((d) => ({
            declarationId: d.id,
            toStatus: action,
            version: d.version,
            ...(needReason ? { reason } : {}),
          }));
        const res = await batchProcess(items as any);
        handleBatchResults(res, filteredList);
      }
    } catch (e: any) {
      addToast('error', e.message || '批量操作失败');
    } finally {
      setProcessing(false);
    }
  };

  const handleBatchResults = (res: BatchResult[], declList: Declaration[]) => {
    const mapped = res.map((r) => {
      const decl = declList.find((d) => d.id === r.declarationId);
      return {
        declarationId: r.declarationId,
        serial_no: decl?.serial_no || String(r.declarationId),
        success: r.success,
        reason: r.reason,
      };
    });
    setResults(mapped);
    setShowResults(true);
    setSelected(new Set());
    setReason('');
    setAction('');
    // 同步刷新列表 + 统计，驱动列表/详情/Dashboard 联动
    Promise.all([fetchList(), fetchStats()]);
  };

  const successCount = results?.filter((r) => r.success).length || 0;
  const failCount = results?.filter((r) => !r.success).length || 0;

  const pageTitle = mode === 'overdue' ? '逾期批量推进' : '批量处理';
  const pageDesc = mode === 'overdue' ? '批量推进逾期申报单的处理流程' : '对多个申报单进行批量操作';
  const actionLabel = mode === 'overdue' ? '批量推进' : '执行';
  const currentAction = processingActions.find((a) => a.value === action);

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-primary">{pageTitle}</h2>
        <p className="text-sm text-gray-500 mt-1">{pageDesc}</p>
      </div>

      {mode === 'overdue' && (
        <div className="card mb-4 border-l-4 border-l-red-500 bg-red-50">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            <div>
              <p className="font-medium text-red-800">逾期申报单提醒</p>
              <p className="text-sm text-red-600">共 {filteredList.length} 个逾期申报单需要处理</p>
            </div>
          </div>
        </div>
      )}

      <div className="card mb-4">
        <div className="flex items-start gap-4 flex-wrap">
          <button onClick={toggleAll} className="flex items-center gap-2 text-sm text-gray-600 hover:text-primary pt-2">
            {selected.size === filteredList.length ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
            {selected.size === filteredList.length ? '取消全选' : '全选'}
          </button>
          <span className="text-sm text-gray-400 pt-2">已选 {selected.size} 项</span>
          <div className="flex-1" />
          {mode === 'processing' && (
            <div className="flex flex-col gap-2 items-end">
              <div className="flex items-center gap-2 flex-wrap justify-end">
                <select
                  value={action}
                  onChange={(e) => { setAction(e.target.value); setReason(''); }}
                  className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary min-w-[180px]"
                >
                  <option value="">选择操作</option>
                  {processingActions.map((a) => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
                {currentAction?.needReason && (
                  <div className="relative">
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={action === 'returned' ? '复核退回原因（必填）...' : '退回补正原因（必填）...'}
                      rows={1}
                      className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary w-64 resize-y min-h-[40px]"
                    />
                    <span className="absolute -top-1 -right-1 text-xs text-status-returned font-bold">*</span>
                  </div>
                )}
                <button
                  onClick={handleSubmit}
                  disabled={processing}
                  className={cn('btn-primary flex items-center gap-2', processing && 'opacity-50 cursor-not-allowed')}
                >
                  <Send className="w-4 h-4" />
                  {processing ? '处理中...' : actionLabel}
                </button>
              </div>
              {currentAction && (
                <p className="text-xs text-gray-500 bg-gray-50 px-3 py-1.5 rounded-lg">
                  💡 {currentAction.desc}
                </p>
              )}
            </div>
          )}
          {mode === 'overdue' && (
            <button
              onClick={handleSubmit}
              disabled={processing}
              className={cn('btn-primary flex items-center gap-2', processing && 'opacity-50 cursor-not-allowed')}
            >
              <Send className="w-4 h-4" />
              {processing ? '处理中...' : actionLabel}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-12" />)}
        </div>
      ) : filteredList.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p>暂无可处理的申报单</p>
        </div>
      ) : (
        <div className="card overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left w-10"></th>
                <th className="px-4 py-3 text-left">编号</th>
                <th className="px-4 py-3 text-left">标题</th>
                <th className="px-4 py-3 text-left">类型</th>
                <th className="px-4 py-3 text-left">状态</th>
                <th className="px-4 py-3 text-left">逾期等级</th>
                <th className="px-4 py-3 text-left">处理人</th>
                <th className="px-4 py-3 text-left">版本</th>
              </tr>
            </thead>
            <tbody>
              {filteredList.map((d) => (
                <tr key={d.id} className="border-t hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <button onClick={() => toggleSelect(d.id)}>
                      {selected.has(d.id) ? (
                        <CheckSquare className="w-4 h-4 text-primary" />
                      ) : (
                        <Square className="w-4 h-4 text-gray-400" />
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3 font-mono text-gray-600">{d.serial_no}</td>
                  <td className="px-4 py-3">{d.title}</td>
                  <td className="px-4 py-3"><span className="badge bg-blue-50 text-blue-600">{d.type}</span></td>
                  <td className="px-4 py-3"><span className={cn('badge', `bg-status-${d.status}/20 text-status-${d.status}`)}>{STATUS_MAP[d.status]}</span></td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      'badge',
                      d.overdue_level === 'overdue' ? 'bg-overdue-overdue/20 text-overdue-overdue' :
                      d.overdue_level === 'approaching' ? 'bg-overdue-approaching/20 text-overdue-approaching' :
                      'bg-overdue-normal/20 text-overdue-normal'
                    )}>
                      {OVERDUE_MAP[d.overdue_level]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{d.assignee_name || '-'}</td>
                  <td className="px-4 py-3 text-gray-400">v{d.version}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showResults && results && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg max-h-[80vh] overflow-auto">
            <h3 className="text-lg font-bold mb-2">批量处理结果</h3>
            <div className="flex gap-4 mb-4 text-sm">
              <span className="text-green-600 font-medium">成功: {successCount}</span>
              <span className="text-red-600 font-medium">失败: {failCount}</span>
            </div>
            <div className="space-y-2">
              {results.map((r, i) => (
                <div key={i} className={cn('flex items-start gap-3 p-3 rounded-lg text-sm', r.success ? 'bg-green-50' : 'bg-red-50')}>
                  {r.success ? (
                    <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium">{r.serial_no}</span>
                      {r.success ? (
                        <span className="text-green-700">成功</span>
                      ) : (
                        <span className="text-red-700">失败</span>
                      )}
                    </div>
                    {!r.success && r.reason && (
                      <p className="text-red-600 text-xs mt-1">{r.reason}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end mt-4">
              <button onClick={() => setShowResults(false)} className="btn-primary">确定</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

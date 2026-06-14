import { useEffect, useState } from 'react';
import { CheckSquare, Square, Archive, RotateCcw, UserCheck, Send } from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { useAuthStore } from '@/store/authStore';
import { STATUS_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { Declaration } from '@/lib/api';

const batchActions = [
  { value: 'archived', label: '批量归档', icon: Archive },
  { value: 'pending', label: '批量退回补正', icon: RotateCcw },
  { value: 'transferred', label: '批量认领', icon: UserCheck },
];

export default function BatchProcess() {
  const { list, loading, fetchList, batchProcess, addToast } = useDeclarationStore();
  const user = useAuthStore((s) => s.user);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [results, setResults] = useState<{ declarationId: number; serial_no: string; success: boolean; reason?: string }[] | null>(null);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    fetchList();
  }, []);

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === list.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(list.map((d) => d.id)));
    }
  };

  const handleSubmit = async () => {
    if (selected.size === 0) {
      addToast('error', '请选择申报单');
      return;
    }
    if (!action) {
      addToast('error', '请选择操作');
      return;
    }
    if (action === 'pending' && !reason.trim()) {
      addToast('error', '退回补正需填写原因');
      return;
    }

    const items = list
      .filter((d) => selected.has(d.id))
      .map((d) => ({
        declarationId: d.id,
        toStatus: action,
        version: d.version,
        ...(action === 'pending' ? { reason } : {}),
      }));

    try {
      const res = await batchProcess(items as any);
      const mapped = res.map((r) => {
        const decl = list.find((d) => d.id === r.declarationId);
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
      fetchList();
    } catch (e: any) {
      addToast('error', e.message || '批量操作失败');
    }
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-bold text-primary mb-6">批量处理</h2>

      <div className="card mb-4">
        <div className="flex items-center gap-4 flex-wrap">
          <button onClick={toggleAll} className="flex items-center gap-2 text-sm text-gray-600 hover:text-primary">
            {selected.size === list.length ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
            {selected.size === list.length ? '取消全选' : '全选'}
          </button>
          <span className="text-sm text-gray-400">已选 {selected.size} 项</span>
          <div className="flex-1" />
          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary"
          >
            <option value="">选择操作</option>
            {batchActions.map((a) => (
              <option key={a.value} value={a.value}>{a.label}</option>
            ))}
          </select>
          {action === 'pending' && (
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="退回原因..."
              className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary w-48"
            />
          )}
          <button onClick={handleSubmit} className="btn-primary flex items-center gap-2">
            <Send className="w-4 h-4" />
            执行
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className="card animate-pulse h-12" />)}
        </div>
      ) : list.length === 0 ? (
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
                <th className="px-4 py-3 text-left">处理人</th>
                <th className="px-4 py-3 text-left">版本</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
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
            <h3 className="text-lg font-bold mb-4">批量处理结果</h3>
            <div className="space-y-2">
              {results.map((r, i) => (
                <div key={i} className={cn('flex items-center gap-3 p-3 rounded-lg text-sm', r.success ? 'bg-green-50' : 'bg-red-50')}>
                  {r.success ? (
                    <CheckSquare className="w-4 h-4 text-green-500 flex-shrink-0" />
                  ) : (
                    <XIcon className="w-4 h-4 text-red-500 flex-shrink-0" />
                  )}
                  <span className="font-mono">{r.serial_no}</span>
                  {r.success ? (
                    <span className="text-green-700">成功</span>
                  ) : (
                    <span className="text-red-700">失败: {r.reason}</span>
                  )}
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

function XIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

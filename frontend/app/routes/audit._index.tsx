import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from '@remix-run/react';
import dayjs from 'dayjs';
import AppLayout from '~/components/AppLayout';
import { AuthProvider, useAuth } from '~/lib/auth-context';
import { api } from '~/lib/api';
import { APPROVAL_STATUS_COLORS, APPROVAL_STATUS_NAMES, ROLE_NAMES } from '~/lib/constants';
import { toast } from '~/components/Toast';

interface AuditLog {
  id: number;
  approval_id: number | null;
  user_name: string;
  user_role: string;
  action: string;
  module: string;
  old_status: string | null;
  new_status: string | null;
  remark: string | null;
  created_at: string;
  ip_address: string;
}

function AuditPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [list, setList] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const approvalId = params.get('approval_id') || '';
  const keyword = params.get('keyword') || '';
  const moduleFilter = params.get('module') || 'all';
  const page = Number(params.get('page') || 1);
  const pageSize = 50;

  const loadData = async () => {
    setLoading(true);
    const q = new URLSearchParams();
    if (approvalId) q.set('approval_id', approvalId);
    q.set('page', String(page));
    q.set('page_size', String(pageSize));
    const res = await api.get(`/audit?${q.toString()}`);
    setLoading(false);
    if (res.code === 0 && res.data) {
      setList(res.data.list || []);
      setTotal(res.data.total || 0);
    } else {
      toast.error(res.message || '加载失败');
    }
  };

  useEffect(() => { if (user) loadData(); }, [user, approvalId, page]);

  const filtered = list.filter(l => {
    if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
    if (keyword) {
      const kw = keyword.toLowerCase();
      return l.user_name.toLowerCase().includes(kw) ||
        l.action.toLowerCase().includes(kw) ||
        l.module.toLowerCase().includes(kw) ||
        (l.remark || '').toLowerCase().includes(kw);
    }
    return true;
  });

  const modules = Array.from(new Set(list.map(l => l.module)));

  const moduleColors: Record<string, string> = {
    '搭建审批单': 'bg-blue-100 text-blue-700 border-blue-200',
    '搭建申请': 'bg-indigo-100 text-indigo-700 border-indigo-200',
    '图纸审核': 'bg-amber-100 text-amber-700 border-amber-200',
    '进场放行': 'bg-emerald-100 text-emerald-700 border-emerald-200',
    '认证': 'bg-slate-100 text-slate-600 border-slate-200',
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <span>📜</span> 审计轨迹
          </h2>
          <p className="text-sm text-slate-500 mt-1">全系统操作留痕，支持按审批单、模块、操作人筛选</p>
        </div>
        <button className="btn-default text-xs" onClick={loadData}>🔄 刷新</button>
      </div>

      <div className="card">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <input
            className="input w-56"
            placeholder="搜索操作人 / 动作 / 备注"
            value={keyword}
            onChange={e => setParams(p => { p.set('keyword', e.target.value); p.set('page', '1'); return p; })}
          />
          <input
            className="input w-44"
            placeholder="审批单 ID"
            value={approvalId}
            onChange={e => setParams(p => { p.set('approval_id', e.target.value); p.set('page', '1'); return p; })}
          />
          <select
            className="input w-40"
            value={moduleFilter}
            onChange={e => setParams(p => { p.set('module', e.target.value); p.set('page', '1'); return p; })}
          >
            <option value="all">全部模块</option>
            {modules.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <div className="ml-auto text-xs text-slate-400">
            共 <span className="font-bold text-slate-600">{total}</span> 条记录
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">时间</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">操作人</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">模块</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">动作</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">审批单</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">状态变更</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-[280px]">详情 / 备注</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr><td colSpan={7} className="py-12 text-center text-slate-400 text-sm">加载中...</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={7} className="py-16 text-center">
                  <div className="text-5xl mb-3 opacity-30">📭</div>
                  <div className="text-sm text-slate-500">暂无操作记录</div>
                </td></tr>
              )}
              {filtered.map(log => (
                <tr key={log.id} className="hover:bg-slate-50/60">
                  <td className="table-cell font-mono text-xs text-slate-500">
                    {dayjs(log.created_at).format('YYYY-MM-DD')}
                    <div className="text-[10px] mt-0.5 text-slate-400">{dayjs(log.created_at).format('HH:mm:ss')}</div>
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-slate-500 to-slate-600 text-white text-xs flex items-center justify-center font-medium flex-shrink-0">
                        {log.user_name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-800">{log.user_name}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {ROLE_NAMES[log.user_role as keyof typeof ROLE_NAMES] || log.user_role}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="table-cell">
                    <span className={`badge text-[11px] ${moduleColors[log.module] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                      {log.module}
                    </span>
                  </td>
                  <td className="table-cell font-medium text-slate-700">{log.action}</td>
                  <td className="table-cell">
                    {log.approval_id ? (
                      <button
                        onClick={() => navigate(`/approvals/${log.approval_id}`)}
                        className="text-blue-600 hover:text-blue-700 hover:underline font-mono text-xs"
                      >
                        #{log.approval_id} →
                      </button>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="table-cell">
                    {log.old_status && log.new_status && log.old_status !== log.new_status ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`badge ${APPROVAL_STATUS_COLORS[log.old_status as keyof typeof APPROVAL_STATUS_COLORS]} text-[10px]`}>
                          {APPROVAL_STATUS_NAMES[log.old_status as keyof typeof APPROVAL_STATUS_NAMES]}
                        </span>
                        <span className="text-slate-400 text-xs">→</span>
                        <span className={`badge ${APPROVAL_STATUS_COLORS[log.new_status as keyof typeof APPROVAL_STATUS_COLORS]} text-[10px]`}>
                          {APPROVAL_STATUS_NAMES[log.new_status as keyof typeof APPROVAL_STATUS_NAMES]}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-300 text-xs">—</span>
                    )}
                  </td>
                  <td className="table-cell">
                    <div className="text-xs text-slate-600 max-w-[280px] whitespace-pre-line leading-5 line-clamp-2">
                      {log.remark || <span className="text-slate-300">无备注</span>}
                    </div>
                    {log.ip_address && log.ip_address !== '127.0.0.1' && (
                      <div className="text-[10px] text-slate-400 mt-1 font-mono">IP: {log.ip_address}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between">
            <div className="text-sm text-slate-500">第 {page} / {totalPages} 页</div>
            <div className="flex items-center gap-1">
              <button
                className="btn-default px-3 py-1.5 text-xs"
                disabled={page <= 1}
                onClick={() => setParams(p => { p.set('page', String(page - 1)); return p; })}
              >上一页</button>
              <button
                className="btn-default px-3 py-1.5 text-xs"
                disabled={page >= totalPages}
                onClick={() => setParams(p => { p.set('page', String(page + 1)); return p; })}
              >下一页</button>
            </div>
          </div>
        )}
      </div>

      <div className="card p-5">
        <h4 className="text-sm font-bold text-slate-700 mb-3">📖 数据一致性说明</h4>
        <div className="text-xs text-slate-500 space-y-1.5 leading-6">
          <div>• 刷新页面或重新进入时，列表、详情、统计、操作记录均从后端实时读取，确保不打架</div>
          <div>• 所有状态变更均通过后端事务写入审批单主表 + 审计轨迹表，同步一致</div>
          <div>• 到期预警实时计算（截止日期与当前日期比对），节点超时自动落到责任人（current_handler）</div>
          <div>• 批量操作返回每条记录的独立执行结果，部分成功不影响整体状态一致性</div>
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <AuthProvider>
      <AppLayout><AuditPage /></AppLayout>
    </AuthProvider>
  );
}

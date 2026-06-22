'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth';
import { useOrderRefresh } from '../../lib/orderRefresh';
import api, { Appeal } from '../../lib/api';

function statusBadge(s: string) {
  if (s === '待受理') return <span className="badge badge-appeal-pending">待受理</span>;
  if (s === '已受理') return <span className="badge badge-appeal-accepted">已受理</span>;
  if (s === '驳回补正') return <span className="badge badge-appeal-reject">驳回补正</span>;
  if (s === '申诉通过') return <span className="badge badge-appeal-approved">申诉通过</span>;
  return <span className="badge">{s}</span>;
}

export default function AppealList() {
  const { user } = useAuth();
  const { refreshTrigger } = useOrderRefresh();
  const [list, setList] = useState<Appeal[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    const p = status ? `?status=${encodeURIComponent(status)}` : '';
    api.get<any, any>(`/appeals${p}`).then((r: any) => r && setList(r.data || []))
      .catch(() => setList([])).finally(() => setLoading(false));
  };

  useEffect(() => { if (user) load(); }, [user, status, refreshTrigger]);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">异常申诉中心</h2>
          <p className="text-xs text-slate-500 mt-0.5">申诉流程：提交 → 受理 → 驳回补正 → 再次提交</p>
        </div>
      </div>
      <div className="card-body">
        <div className="flex gap-3 mb-4">
          <div className="w-48">
            <label className="label">申诉状态</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">全部</option>
              <option>待受理</option><option>已受理</option><option>驳回补正</option><option>申诉通过</option>
            </select>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>申诉编号</th>
                <th>关联订单</th>
                <th>申诉人 / 角色</th>
                <th>申诉理由</th>
                <th>状态</th>
                <th>驳回原因</th>
                <th>提交次数</th>
                <th>受理人</th>
                <th>时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={10} className="text-center text-slate-400 py-6">加载中...</td></tr>}
              {!loading && list.length === 0 && <tr><td colSpan={10} className="text-center text-slate-400 py-6">暂无申诉记录</td></tr>}
              {!loading && list.map((a) => (
                <tr key={a.id}>
                  <td className="font-mono text-xs text-primary">{a.appeal_no}</td>
                  <td>
                    <Link href={`/orders/${a.order_id}`} className="text-primary hover:underline text-xs font-mono">{a.order_no}</Link>
                  </td>
                  <td>
                    <div className="text-sm">{a.submitter}</div>
                    <div className="text-xs text-slate-500">{a.submitter_role}</div>
                  </td>
                  <td className="text-xs max-w-[240px] truncate" title={a.appeal_reason}>{a.appeal_reason}</td>
                  <td>{statusBadge(a.appeal_status)}</td>
                  <td className="text-xs max-w-[200px] truncate text-orange-700" title={a.reject_reason || ''}>
                    {a.reject_reason || '-'}
                  </td>
                  <td className="text-xs">{a.resubmit_count + 1} 次</td>
                  <td className="text-xs">{a.acceptor || '-'}</td>
                  <td className="text-xs text-slate-500">
                    {new Date(a.created_at).toLocaleString('zh-CN')}
                  </td>
                  <td>
                    <Link href={`/orders/${a.order_id}?tab=appeal`} className="text-xs text-primary hover:underline">查看处理</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import { STATUS_LABEL, ROLE_LABEL, type AuditPage, type AuditAction, type AuditTrail, type User } from '../types';
import dayjs from 'dayjs';

export default function AuditIsland() {
  const user = useAppStore(s => s.user);
  const pageTick = useAppStore(s => s.pageTick);
  const showToast = useAppStore(s => s.showToast);

  const [data, setData] = useState<AuditPage | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [q, setQ] = useState<{ page: number; pageSize: number; actorId: string; action: AuditAction | ''; orderId: string; keyword: string }>({
    page: 1, pageSize: 50, actorId: '', action: '', orderId: '', keyword: '',
  });

  const load = async () => {
    try {
      const params: any = { ...q };
      if (!params.actorId) delete params.actorId;
      if (!params.action) delete params.action;
      if (!params.orderId) delete params.orderId;
      const [d, us] = await Promise.all([
        api.audit.list(params) as Promise<AuditPage>,
        api.users() as Promise<User[]>,
      ]);
      setData(d);
      setUsers(us);
    } catch (e: any) {
      showToast('error', e.message || '加载审计轨迹失败');
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q, pageTick, user]);

  const filtered = data?.list.filter(t => {
    if (!q.keyword) return true;
    const kw = q.keyword.toLowerCase();
    return (
      (t.note || '').toLowerCase().includes(kw) ||
      (t.actorName || '').toLowerCase().includes(kw) ||
      (t.orderId || '').toLowerCase().includes(kw)
    );
  }) || [];

  const nameOf = (id?: string) => users.find(u => u.id === id)?.displayName || id?.slice(0, 8) || '-';

  return (
    <div className="card">
      <div className="filters">
        <div className="field" style={{ minWidth: 240 }}>
          <label>关键字（备注/操作人/订单ID）</label>
          <input value={q.keyword} onChange={e => setQ(s => ({ ...s, keyword: e.target.value }))} placeholder="输入关键字" />
        </div>
        <div className="field">
          <label>操作人</label>
          <select value={q.actorId} onChange={e => setQ(s => ({ ...s, actorId: e.target.value }))}>
            <option value="">全部</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}
          </select>
        </div>
        <div className="field">
          <label>操作类型</label>
          <select value={q.action} onChange={e => setQ(s => ({ ...s, action: e.target.value as any }))}>
            <option value="">全部</option>
            <option value="CREATE">CREATE 创建</option>
            <option value="UPDATE">UPDATE 更新</option>
            <option value="ADVANCE">ADVANCE 推进</option>
            <option value="UPLOAD_EVIDENCE">上传证据</option>
            <option value="BATCH_ADVANCE">批量推进</option>
            <option value="NOTE">备注</option>
          </select>
        </div>
        <div className="field" style={{ minWidth: 260 }}>
          <label>知识修订单ID（精确匹配）</label>
          <input value={q.orderId} onChange={e => setQ(s => ({ ...s, orderId: e.target.value }))} placeholder="留空为全部" />
        </div>
        <button className="primary" onClick={load}>🔍 刷新</button>
      </div>

      <h3 className="card-title">
        🕵️ 审计轨迹（与知识修订单状态变更同步写回
        <span className="card-sub">共 {filtered.length || data?.total || 0} 条记录</span>
      </h3>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>操作</th>
              <th>操作人</th>
              <th>岗位</th>
              <th>知识修订单</th>
              <th>变更前</th>
              <th>变更后</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            {!filtered.length && <tr><td colSpan={8} className="empty"><div className="emoji">📝</div>暂无数据</td></tr>}
            {filtered.map((t: AuditTrail) => (
              <tr key={t.id}>
                <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{dayjs(t.createdAt).format('YYYY-MM-DD HH:mm:ss')}</td>
                <td><span className="tag blue">{t.action}</span></td>
                <td>{t.actorName || nameOf(t.actorId)}</td>
                <td>{t.actorRole && <span className="tag gray">{ROLE_LABEL[t.actorRole as any] || t.actorRole}</span>}</td>
                <td><a href={`/orders/${t.orderId}`} style={{ fontFamily: 'monospace', fontSize: 12 }}>{t.orderId.slice(0, 8)}…</a></td>
                <td style={{ fontSize: 11, color: '#991b1b', maxWidth: 180 }}>{JSON.stringify(t.before || '-').slice(0, 80)}</td>
                <td style={{ fontSize: 11, color: '#065f46', maxWidth: 180 }}>{JSON.stringify(t.after || '-').slice(0, 80)}</td>
                <td style={{ maxWidth: 300 }}>{t.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="pagination">
          <div className="page-tip">第 {data.page} 页 · {data.total} 条</div>
          <div className="page">
            <button disabled={data.page <= 1} onClick={() => setQ(s => ({ ...s, page: s.page - 1 }))}>上一页</button>
            <button disabled={data.total <= data.pageSize * data.page} onClick={() => setQ(s => ({ ...s, page: s.page + 1 }))}>下一页</button>
          </div>
        </div>
      )}
    </div>
  );
}

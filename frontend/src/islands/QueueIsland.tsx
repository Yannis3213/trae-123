import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import {
  STATUS_LABEL, LEVEL_LABEL, ROLE_LABEL, QUEUE_LABEL,
  type QueuePage, type MonthlyQueueItem, type WarningLevel, type QueueStatus, type User
} from '../types';
import dayjs from 'dayjs';

export default function QueueIsland() {
  const user = useAppStore(s => s.user);
  const pageTick = useAppStore(s => s.pageTick);
  const showToast = useAppStore(s => s.showToast);

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [monthTag, setMonthTag] = useState(defaultMonth);
  const [q, setQ] = useState<{ ownerId: string; queueStatus: QueueStatus | ''; warningLevel: WarningLevel | 'ALL'; page: number; pageSize: number }>(
    { ownerId: '', queueStatus: '', warningLevel: 'ALL', page: 1, pageSize: 50 },
  );
  const [data, setData] = useState<QueuePage | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [syncing, setSyncing] = useState(false);

  const load = async () => {
    try {
      const params: any = { monthTag, ...q };
      if (!params.ownerId) delete params.ownerId;
      if (!params.queueStatus) delete params.queueStatus;
      if (params.warningLevel === 'ALL') delete params.warningLevel;
      const [pageData, us] = await Promise.all([
        api.queue.list(params) as Promise<QueuePage>,
        api.users() as Promise<User[]>,
      ]);
      setData(pageData);
      setUsers(us);
    } catch (e: any) {
      showToast('error', e.message || '加载月底队列失败');
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [monthTag, q, pageTick, user]);

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api.queue.sync(monthTag);
      showToast('success', `月底队列 ${monthTag} 已同步 ${r.count} 条知识修订单`);
      load();
    } catch (e: any) {
      showToast('error', e.message || '同步失败');
    } finally {
      setSyncing(false);
    }
  };

  const remind = async (id: string) => {
    try { await api.queue.remind(id); showToast('info', '提醒计数 +1'); load(); }
    catch (e: any) { showToast('error', e.message); }
  };

  const nameOf = (id?: string) => users.find(u => u.id === id)?.displayName || id?.slice(0, 8) || '-';
  const overdueWarning = (deadline?: string) => deadline && dayjs(deadline).isBefore(dayjs(), 'day');

  return (
    <>
      <div className="card">
        <div className="filters">
          <div className="field">
            <label>月份</label>
            <input type="month" value={monthTag} onChange={e => setMonthTag(e.target.value)} />
          </div>
          <div className="field">
            <label>责任人</label>
            <select value={q.ownerId} onChange={e => setQ(s => ({ ...s, ownerId: e.target.value, page: 1 }))}>
              <option value="">全部</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
            </select>
          </div>
          <div className="field">
            <label>队列状态</label>
            <select value={q.queueStatus} onChange={e => setQ(s => ({ ...s, queueStatus: e.target.value as QueueStatus, page: 1 }))}>
              <option value="">全部</option>
              {Object.entries(QUEUE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field">
            <label>预警等级</label>
            <select value={q.warningLevel} onChange={e => setQ(s => ({ ...s, warningLevel: e.target.value as any, page: 1 }))}>
              <option value="ALL">全部</option>
              {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <button className="primary" onClick={load}>🔍 查询</button>
          <button className="ghost" onClick={sync} disabled={syncing}>🔁 {syncing ? '同步中…' : `同步 ${monthTag} 队列`}</button>
        </div>

        <h3 className="card-title">
          📅 月底队列 · {data?.monthTag || monthTag}
          <span className="card-sub">责任人 / 截止时间 / 预警等级 / 修订单状态 串联，同口径展示</span>
        </h3>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>知识修订单</th>
                <th>修订单标题</th>
                <th>修订单状态</th>
                <th>队列状态</th>
                <th>预警等级</th>
                <th>责任人</th>
                <th>下一处理人</th>
                <th>截止时间</th>
                <th>提醒次数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {!data?.list.length && <tr><td colSpan={10} className="empty"><div className="emoji">🗂️</div>暂无队列数据，请点击「同步 {monthTag} 队列」从修订单生成</td></tr>}
              {data?.list.map((m: MonthlyQueueItem) => (
                <tr key={m.id} style={{ background: overdueWarning(m.deadline) && m.queueStatus !== 'DONE' ? '#fef2f2' : undefined }}>
                  <td>
                    <a href={`/orders/${m.orderId}`} style={{ fontFamily: 'monospace', fontSize: 12 }}>{m.order?.orderNo || m.orderId.slice(0, 8)}</a>
                  </td>
                  <td>
                    <div className="mini-cell" title={m.order?.title}>{m.order?.title || '-'}</div>
                    {m.order?.anomalyNote && <div style={{ fontSize: 11, color: '#9a3412' }}>⚠ {m.order?.anomalyNote}</div>}
                  </td>
                  <td>{m.order?.status && <span className={`tag status-${m.order.status}`}>{STATUS_LABEL[m.order.status]}</span>}</td>
                  <td>
                    <span className={`tag ${m.queueStatus === 'DONE' ? 'green' : m.queueStatus === 'OVERDUE' ? 'red' : m.queueStatus === 'IN_PROGRESS' ? 'blue' : 'yellow'}`}>
                      {QUEUE_LABEL[m.queueStatus]}
                    </span>
                  </td>
                  <td><span className={`tag level-${m.warningLevel}`}>{LEVEL_LABEL[m.warningLevel]}</span></td>
                  <td>{nameOf(m.ownerId || m.order?.ownerId)}</td>
                  <td>{nameOf(m.order?.nextHandlerId)}</td>
                  <td style={{ color: overdueWarning(m.deadline) && m.queueStatus !== 'DONE' ? '#991b1b' : undefined, fontWeight: overdueWarning(m.deadline) ? 600 : undefined }}>
                    {m.deadline || m.order?.deadline || <span className="tag red">未设置</span>}
                  </td>
                  <td>
                    {m.reminderCount > 0 ? <span className="tag red">🔔 {m.reminderCount}</span> : <span className="tag gray">0</span>}
                  </td>
                  <td>
                    <button className="sm" onClick={() => window.location.href = `/orders/${m.orderId}`}>查看修订单</button>
                    {m.queueStatus !== 'DONE' && <button className="sm primary" style={{ marginLeft: 6 }} onClick={() => remind(m.id)}>提醒</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="pagination">
            <div className="page-tip">第 {data.page} 页 · 共 {data.total} 条</div>
            <div className="page">
              <button disabled={data.page <= 1} onClick={() => setQ(s => ({ ...s, page: s.page - 1 }))}>上一页</button>
              <button disabled={data.total <= data.pageSize * data.page} onClick={() => setQ(s => ({ ...s, page: s.page + 1 }))}>下一页</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

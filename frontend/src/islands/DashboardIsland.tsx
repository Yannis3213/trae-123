import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import { STATUS_LABEL, STAGE_LABEL, LEVEL_LABEL, ROLE_LABEL, QUEUE_LABEL, type Dashboard as DashboardT, type QueueOverview } from '../types';
import OrdersListIsland from './OrdersListIsland';

export default function DashboardIsland() {
  const user = useAppStore(s => s.user);
  const pageTick = useAppStore(s => s.pageTick);
  const showToast = useAppStore(s => s.showToast);

  const [data, setData] = useState<DashboardT | null>(null);
  const [queue, setQueueOverview] = useState<QueueOverview | null>(null);
  const [tab, setTab] = useState<'overview' | 'orders' | 'mine'>('overview');

  const load = async () => {
    Promise.all([
      api.stats.dashboard() as Promise<DashboardT>,
      api.queue.overview() as Promise<QueueOverview>,
    ]).then(([d, q]) => { setData(d); setQueueOverview(q); }).catch((e) => showToast('error', e.message || '加载统计失败'));
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [pageTick, user]);

  if (!data || !queue) return <div className="card"><div className="empty">加载工作台数据…</div></div>;

  return (
    <>
      <div className="grid grid-4">
        <div className="kpi">
          <div className="label">知识修订单总数</div>
          <div className="value">{data.summary.total}</div>
          <div className="sub"><span className="tag green">已同步 {data.summary.SYNCED}</span></div>
        </div>
        <div className="kpi">
          <div className="label">待审核（登记后）</div>
          <div className="value" style={{ color: '#f59e0b' }}>{data.summary.PENDING_AUDIT}</div>
          <div className="sub">近7日同步 {data.summary.syncedLast7Days} 条</div>
        </div>
        <div className="kpi">
          <div className="label">审核通过（核验后）</div>
          <div className="value" style={{ color: '#2563eb' }}>{data.summary.AUDIT_PASSED}</div>
          <div className="sub">待客服经理归档</div>
        </div>
        <div className="kpi">
          <div className="label">完成率</div>
          <div className="value" style={{ color: '#10b981' }}>{data.summary.completionRate}%</div>
          <div className="progress" style={{ marginTop: 8 }}><div className="bar" style={{ width: `${data.summary.completionRate}%` }} /></div>
        </div>
      </div>

      <div className="tabs">
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>📊 概览</button>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>📋 修订单全列表</button>
        <button className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>🎯 与我相关 ({data.mine.total || 0})</button>
      </div>

      {tab === 'overview' && (
        <>
          <div className="grid grid-2">
            <div className="card">
              <div className="card-title">按状态分布（三段）</div>
              {Object.entries(STATUS_LABEL).map(([k, v]) => {
                const n = (data.summary as any)[k] || 0;
                const pct = data.summary.total ? Math.round(n / data.summary.total * 100) : 0;
                return (
                  <div key={k} className="bar-row">
                    <div className="label"><span className={`tag status-${k}`}>{v}</span></div>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${pct}%` }} /></div>
                    <div className="num">{n}</div>
                  </div>
                );
              })}
              <div style={{ marginTop: 16 }}>
                <div className="section-title">按环节分布</div>
                {Object.entries(STAGE_LABEL).map(([k, v]) => {
                  const n = (data.byStage as any)[k] || 0;
                  const total = Object.values(data.byStage).reduce((a: any, b: any) => a + b, 0) || 1;
                  const pct = Math.round(n / total * 100);
                  return (
                    <div key={k} className="bar-row">
                      <div className="label"><span className={`tag stage-${k}`}>{v}</span></div>
                      <div className="bar-track"><div className="bar-fill" style={{ width: `${pct}%`, background: k === 'REGISTER' ? '#a78bfa' : k === 'VERIFY' ? '#38bdf8' : '#34d399' }} /></div>
                      <div className="num">{n}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card">
              <div className="card-title">月底队列概览
                <span className="card-sub">把责任人、截止时间、预警等级和状态串起来</span>
              </div>
              <div className="grid grid-2">
                {[
                  { k: 'OPEN', l: '待处理' }, { k: 'IN_PROGRESS', l: '处理中' }, { k: 'DONE', l: '已完成' }, { k: 'OVERDUE', l: '已逾期' },
                ].map(x => (
                  <div className="kpi" key={x.k}>
                    <div className="label">{x.l}</div>
                    <div className="value">{(queue as any)[x.k] || 0}</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 16 }}>
                <div className="section-title">按预警等级</div>
                {Object.entries(LEVEL_LABEL).map(([k, v]) => {
                  const n = (queue as any)[k] || 0;
                  const total = (queue as any).total || 1;
                  const pct = Math.round(n / total * 100);
                  return (
                    <div key={k} className="bar-row">
                      <div className="label"><span className={`tag level-${k}`}>{v}</span></div>
                      <div className="bar-track"><div className="bar-fill" style={{ width: `${pct}%` }} /></div>
                      <div className="num">{n}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-2">
            <div className="card">
              <div className="card-title">按责任人维度</div>
              {data.byOwner.length === 0 && <div className="empty">暂无数据</div>}
              <table>
                <thead><tr><th>责任人</th><th>总数</th><th>已完成</th><th>待处理</th><th>已逾期</th><th>进度</th></tr></thead>
                <tbody>
                  {data.byOwner.map(o => (
                    <tr key={o.userId}>
                      <td>{o.name}</td>
                      <td>{o.total}</td>
                      <td style={{ color: '#065f46' }}>{o.done}</td>
                      <td>{o.pending}</td>
                      <td style={{ color: '#991b1b' }}>{o.overdue > 0 && <span className="tag red">逾期 {o.overdue}</span>}</td>
                      <td style={{ minWidth: 120 }}>
                        <div className="progress"><div className="bar" style={{ width: `${o.total ? o.done / o.total * 100 : 0}%` }} /></div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-title">最近操作记录（与统计同口径）</div>
              {data.recentOps.length === 0 && <div className="empty">暂无数据</div>}
              <div className="timeline">
                {data.recentOps.map(t => (
                  <div key={t.id} className="timeline-item">
                    <div className="t">{new Date(t.createdAt as any).toLocaleString()}</div>
                    <div className="n">
                      <span className="tag blue">{t.action}</span>
                      {t.actorName && <span style={{ marginLeft: 6 }}>{t.actorName}</span>}
                    </div>
                    <div className="d">{t.note}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <a href="/queue"><button className="primary">📋 进入月底队列</button></a>
        </>
      )}

      {tab === 'orders' && <OrdersListIsland />}
      {tab === 'mine' && <div className="card">
        <div className="card-title">🎯 与我相关
          <span className="card-sub">登记人 / 核验人 / 责任人 / 下一处理人 / 归档人</span>
        </div>
        <div className="grid grid-3" style={{ marginBottom: 16 }}>
          {Object.entries(data.mine).filter(([k]) => k !== 'total').map(([k, v]) => (
            <div key={k} className="kpi">
              <div className="label">{k === 'total' ? '合计' : STATUS_LABEL[k as keyof typeof STATUS_LABEL] || k}</div>
              <div className="value">{v}</div>
            </div>
          ))}
        </div>
        <OrdersListIsland />
      </div>}
    </>
  );
}

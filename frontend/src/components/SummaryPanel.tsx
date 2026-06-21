import { useEffect, useState } from 'react';
import { useAuth, authHeaders, statusTagClass, urgencyTagClass, formatTime } from './utils.tsx';

interface SummaryData {
  queue: { pending: number; handling: number; correction: number; archived: number; total: number };
  storeReplenishments: Array<{ store_id: string; store_name: string; count: number; total_qty: number }>;
  deliveries: Array<any>;
  stockouts: Array<any>;
}

export default function SummaryPanel({ onJump }: { onJump: (type: string, param?: any) => void }) {
  const { user } = useAuth();
  const [data, setData] = useState<SummaryData | null>(null);

  useEffect(() => {
    if (!user) return;
    fetch('/api/orders/summary', { headers: authHeaders(user) })
      .then((r) => r.json())
      .then(setData);
  }, [user]);

  if (!data) return <div className="card"><div className="empty">加载中...</div></div>;

  return (
    <div>
      <div className="summary-card" onClick={() => onJump('home', { status: 'pending_assignment' })}>
        <h3>⏳ 待分派申请</h3>
        <div className="num">{data.queue.pending}</div>
        <div className="hint">点击查看待分派列表</div>
      </div>
      <div className="summary-card" onClick={() => onJump('home', { status: 'handling' })}>
        <h3>⚙️ 办理中（含转办）</h3>
        <div className="num">{data.queue.handling}</div>
        <div className="hint">主管办理中/已转办</div>
      </div>
      <div className="summary-card" onClick={() => onJump('home', { status: 'correction_pending' })}>
        <h3>✏️ 待补正</h3>
        <div className="num" style={{ color: '#d4380d' }}>{data.queue.correction}</div>
        <div className="hint">登记员需要补正信息</div>
      </div>
      <div className="summary-card" onClick={() => onJump('home', { status: 'archived' })}>
        <h3>📦 已归档</h3>
        <div className="num" style={{ color: '#595959' }}>{data.queue.archived}</div>
        <div className="hint">已完成流程的申请</div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 className="section-title" style={{ margin: '0 0 10px' }}>🏪 门店补货摘要</h3>
        {data.storeReplenishments.length === 0 ? (
          <div className="empty">暂无</div>
        ) : (
          <table>
            <thead>
              <tr><th>门店</th><th>单数</th><th>总箱数</th></tr>
            </thead>
            <tbody>
              {data.storeReplenishments.slice(0, 5).map((s) => (
                <tr key={s.store_id} style={{ cursor: 'pointer' }} onClick={() => onJump('stores')}>
                  <td>{s.store_name}</td>
                  <td>{s.count}</td>
                  <td>{s.total_qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => onJump('stores')}>查看全部门店补货 →</button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 className="section-title" style={{ margin: '0 0 10px' }}>🚚 配送确认</h3>
        {data.deliveries.length === 0 ? (
          <div className="empty">暂无</div>
        ) : (
          <table>
            <thead>
              <tr><th>单号</th><th>数量</th></tr>
            </thead>
            <tbody>
              {data.deliveries.slice(0, 5).map((d) => (
                <tr key={d.id} style={{ cursor: 'pointer' }} onClick={() => onJump('deliveries')}>
                  <td style={{ fontSize: 12 }}>{d.order_no}</td>
                  <td>{d.delivered_qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => onJump('deliveries')}>查看全部配送 →</button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <h3 className="section-title" style={{ margin: '0 0 10px' }}>📉 缺货跟踪</h3>
        {data.stockouts.length === 0 ? (
          <div className="empty">暂无缺货</div>
        ) : (
          <table>
            <thead>
              <tr><th>门店</th><th>缺货</th></tr>
            </thead>
            <tbody>
              {data.stockouts.slice(0, 5).map((s) => (
                <tr key={s.id} style={{ cursor: 'pointer' }} onClick={() => onJump('stockouts')}>
                  <td>{s.store_name}</td>
                  <td><span className="tag tag-high">{s.missing_qty}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => onJump('stockouts')}>查看缺货详情 →</button>
        </div>
      </div>
    </div>
  );
}

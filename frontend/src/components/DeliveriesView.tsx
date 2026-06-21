import { useEffect, useState } from 'react';
import { useAuth, authHeaders, formatTime } from './utils.tsx';

export default function DeliveriesView() {
  const { user } = useAuth();
  const [list, setList] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/deliveries', { headers: authHeaders(user) })
      .then((r) => r.json())
      .then(setList);
  }, [user]);

  return (
    <div>
      <h3 className="section-title">🚚 配送确认记录</h3>
      {list.length === 0 ? <div className="card"><div className="empty">暂无记录</div></div> : (
        <table>
          <thead>
            <tr><th>申请单号</th><th>产品</th><th>门店</th><th>配送数量</th><th>确认人</th><th>确认时间</th><th>备注</th></tr>
          </thead>
          <tbody>
            {list.map((d) => (
              <tr key={d.id}>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{d.order_no}</td>
                <td>{d.product_name}</td>
                <td>{d.store_name}</td>
                <td><span className="tag tag-approved">{d.delivered_qty}</span></td>
                <td>{d.confirmer_name}</td>
                <td>{formatTime(d.confirmed_at)}</td>
                <td>{d.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

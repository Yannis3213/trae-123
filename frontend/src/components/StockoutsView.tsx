import { useEffect, useState } from 'react';
import { useAuth, authHeaders, formatTime } from './utils.tsx';

export default function StockoutsView() {
  const { user } = useAuth();
  const [list, setList] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/stockouts', { headers: authHeaders(user) })
      .then((r) => r.json())
      .then(setList);
  }, [user]);

  return (
    <div>
      <h3 className="section-title">📉 缺货跟踪记录</h3>
      {list.length === 0 ? <div className="card"><div className="empty">暂无缺货记录</div></div> : (
        <table>
          <thead>
            <tr><th>门店</th><th>门店编码</th><th>产品</th><th>产品编码</th><th>缺失数量</th><th>状态</th><th>创建时间</th><th>备注</th></tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td>{s.store_name}</td>
                <td>{s.store_code}</td>
                <td>{s.product_name}</td>
                <td>{s.product_code}</td>
                <td><span className="tag tag-high">{s.missing_qty}</span></td>
                <td><span className={`tag ${s.status === 'tracking' ? 'tag-pending' : 'tag-approved'}`}>{s.status === 'tracking' ? '跟踪中' : '已解决'}</span></td>
                <td>{formatTime(s.created_at)}</td>
                <td>{s.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

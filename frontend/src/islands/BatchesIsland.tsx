import { useEffect, useState } from 'react';
import { api, type ImportBatch } from '../lib/api';

export default function BatchesIsland() {
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBatches();
  }, []);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const batches = await api.listBatches();
      setBatches(batches);
    } catch {} finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">导入批次列表</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={loadBatches}>刷新</button>
          <a className="btn btn-primary" href="/import">新建导入</a>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#909399' }}>加载中...</div>
        ) : batches.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#909399' }}>暂无导入批次</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>批次号</th>
                <th>来源</th>
                <th>导入人</th>
                <th>导入时间</th>
                <th>总数</th>
                <th>成功</th>
                <th>失败</th>
                <th>成功率</th>
              </tr>
            </thead>
            <tbody>
              {batches.map(b => (
                <tr key={b.batch_no}>
                  <td style={{ fontWeight: 500 }}>{b.batch_no}</td>
                  <td>
                    <span className="tag">{b.source || '-'}</span>
                  </td>
                  <td>{b.created_by}</td>
                  <td>{new Date(b.created_at).toLocaleString()}</td>
                  <td>{b.total_count}</td>
                  <td>
                    <span className="tag tag-success">{b.success_count}</span>
                  </td>
                  <td>
                    <span className="tag tag-danger">{b.fail_count}</span>
                  </td>
                  <td>
                    {b.total_count > 0 ? Math.round(b.success_count / b.total_count * 100) : 0}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

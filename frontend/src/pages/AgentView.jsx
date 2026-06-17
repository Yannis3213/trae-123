import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders } from '../api';
import ExportButton from '../components/ExportButton';

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: '待审核', label: '待审核' },
  { key: '审核通过', label: '审核通过' },
  { key: '已同步', label: '已同步' },
];

const STATUS_BADGE = {
  '待审核': 'badge-pending',
  '审核通过': 'badge-approved',
  '已同步': 'badge-synced',
};

const URGENCY_BADGE = {
  normal: 'badge-normal',
  urgent: 'badge-urgent',
  emergency: 'badge-emergency',
};

const URGENCY_LABEL = {
  normal: '普通',
  urgent: '紧急',
  emergency: '特急',
};

export default function AgentView() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    setError('');
    getOrders({ status })
      .then((data) => setOrders(data.orders || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [status]);

  return (
    <div>
      <div className="page-header">
        <h1>客服坐席 - 报修单管理</h1>
        <div className="btn-group">
          <button className="btn btn-primary" onClick={() => navigate('/orders/new')}>
            + 新建报修单
          </button>
          <ExportButton filters={{ status }} />
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="tabs">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            className={`tab ${status === t.key ? 'active' : ''}`}
            onClick={() => setStatus(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="loading">加载中...</div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <p>暂无报修单记录</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>工单号</th>
                <th>报修人</th>
                <th>联系电话</th>
                <th>紧急程度</th>
                <th>状态</th>
                <th>来源</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <span className="link-cell" onClick={() => navigate(`/orders/${o.id}`)}>
                      {o.order_no}
                    </span>
                  </td>
                  <td>{o.reporter_name}</td>
                  <td>{o.reporter_phone}</td>
                  <td>
                    <span className={`badge ${URGENCY_BADGE[o.urgency] || 'badge-normal'}`}>
                      {URGENCY_LABEL[o.urgency] || o.urgency}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[o.status] || 'badge-pending'}`}>
                      {o.status}
                    </span>
                  </td>
                  <td>{o.source === 'online' ? '线上' : '导入'}</td>
                  <td>{(o.created_at || '').slice(0, 16).replace('T', ' ') || '-'}</td>
                  <td>
                    {o.status === '待审核' && (
                      <>
                        <button className="btn btn-sm btn-outline" onClick={() => navigate(`/orders/${o.id}/edit`)}>
                          编辑
                        </button>
                        {o.correction_reason && (
                          <button className="btn btn-sm btn-warning" style={{ marginLeft: 4 }} onClick={() => navigate(`/orders/${o.id}/correct`)}>
                            补正
                          </button>
                        )}
                      </>
                    )}
                    {o.status !== '待审核' && (
                      <button className="btn btn-sm btn-outline" onClick={() => navigate(`/orders/${o.id}`)}>
                        查看
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

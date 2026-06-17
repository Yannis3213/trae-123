import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders } from '../api';
import ReviewModal from '../components/ReviewModal';
import ExportButton from '../components/ExportButton';
import MiniWorkflow from '../components/MiniWorkflow';

const STATUS_TABS = [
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

export default function SupervisorView() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('待审核');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewOrder, setReviewOrder] = useState(null);
  const navigate = useNavigate();

  function loadOrders() {
    setLoading(true);
    setError('');
    getOrders({ status })
      .then((data) => setOrders(data.orders || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadOrders();
  }, [status]);

  function handleReviewDone() {
    setReviewOrder(null);
    loadOrders();
  }

  return (
    <div>
      <div className="page-header">
        <h1>安检主管 - 报修单审核</h1>
        <ExportButton filters={{ status }} />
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
                <th>紧急程度</th>
                <th>状态</th>
                <th>办理节点</th>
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
                  <td>
                    <div>{o.reporter_name}</div>
                    <div style={{ fontSize: 12, color: '#7f8c8d' }}>{o.reporter_phone}</div>
                  </td>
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
                  <td>
                    <MiniWorkflow order={o} />
                  </td>
                  <td>
                    {o.workflow_node === 'dispatched' ? (
                      <button className="btn btn-sm btn-success" onClick={() => setReviewOrder(o)}>
                        审核
                      </button>
                    ) : (
                      <div style={{ fontSize: 12 }}>
                        <button className="btn btn-sm btn-outline" onClick={() => navigate(`/orders/${o.id}`)}>
                          查看
                        </button>
                        {o.exception_reason && (
                          <div style={{ color: '#e74c3c', marginTop: 4, maxWidth: 220, whiteSpace: 'normal', lineHeight: 1.4 }}>
                            {o.exception_reason}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reviewOrder && (
        <ReviewModal order={reviewOrder} onClose={() => setReviewOrder(null)} onDone={handleReviewDone} />
      )}
    </div>
  );
}

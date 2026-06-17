import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders, dispatchOrder, callbackOrder } from '../api';
import ExportButton from '../components/ExportButton';
import DispatchModal from '../components/DispatchModal';
import CallbackModal from '../components/CallbackModal';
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

export default function AgentView() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('待审核');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dispatchOrderObj, setDispatchOrderObj] = useState(null);
  const [callbackOrderObj, setCallbackOrderObj] = useState(null);
  const [actionError, setActionError] = useState('');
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

  async function handleDispatch(note) {
    setActionError('');
    try {
      await dispatchOrder(dispatchOrderObj.id, note, dispatchOrderObj.version || 1);
      setDispatchOrderObj(null);
      loadOrders();
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function handleCallback(result) {
    setActionError('');
    try {
      await callbackOrder(callbackOrderObj.id, result, callbackOrderObj.version || 1);
      setCallbackOrderObj(null);
      loadOrders();
    } catch (err) {
      setActionError(err.message);
    }
  }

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
      {actionError && <div className="error-banner">{actionError}</div>}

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
                    {o.workflow_node === 'pending_dispatch' && (
                      <>
                        <button className="btn btn-sm btn-outline" onClick={() => navigate(`/orders/${o.id}/edit`)}>
                          编辑
                        </button>
                        <button className="btn btn-sm btn-secondary" style={{ marginLeft: 4 }} onClick={() => setDispatchOrderObj(o)}>
                          派工
                        </button>
                        {o.correction_reason && (
                          <button className="btn btn-sm btn-warning" style={{ marginLeft: 4 }} onClick={() => navigate(`/orders/${o.id}/correct`)}>
                            补正
                          </button>
                        )}
                      </>
                    )}
                    {o.workflow_node === 'dispatched' && (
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
                    {o.can_callback && (
                      <button className="btn btn-sm btn-primary" onClick={() => setCallbackOrderObj(o)}>
                        回访
                      </button>
                    )}
                    {(o.workflow_node === 'callback_done' || o.workflow_node === 'synced' || o.workflow_node === 'conflict') && (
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

      {dispatchOrderObj && (
        <DispatchModal
          order={dispatchOrderObj}
          onClose={() => setDispatchOrderObj(null)}
          onDone={() => { setDispatchOrderObj(null); loadOrders(); }}
        />
      )}

      {callbackOrderObj && (
        <CallbackModal
          order={callbackOrderObj}
          onClose={() => setCallbackOrderObj(null)}
          onDone={() => { setCallbackOrderObj(null); loadOrders(); }}
        />
      )}
    </div>
  );
}

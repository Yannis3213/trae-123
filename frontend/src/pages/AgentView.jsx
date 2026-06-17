import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders, dispatchOrder, callbackOrder } from '../api';
import ExportButton from '../components/ExportButton';
import DispatchModal from '../components/DispatchModal';
import CallbackModal from '../components/CallbackModal';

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

const NODE_LABELS = {
  report: '报修',
  dispatch: '派工',
  review: '审核',
  callback: '回访',
  sync: '同步',
};

function getNodeStatus(o) {
  const nodes = ['report'];
  if (o.dispatch_time) nodes.push('dispatch');
  if (o.status === '审核通过' || o.status === '已同步') nodes.push('review');
  if (o.callback_time) nodes.push('callback');
  if (o.status === '已同步') nodes.push('sync');
  return nodes;
}

function MiniWorkflow({ order }) {
  const done = getNodeStatus(order);
  const allSteps = ['report', 'dispatch', 'review', 'callback', 'sync'];
  const hasConflict = order.exception_reason && order.exception_reason.includes('冲突');
  const isVisitAvailable = !done.callback && done.review;
  return (
    <div className="mini-workflow">
      {allSteps.map((s, i) => {
        const isDone = done.includes(s);
        const isAvailable = s === 'callback' && isVisitAvailable;
        const isConflict = hasConflict && s === 'review';
        return (
          <span key={s} className={`mini-node ${isDone ? 'done' : ''} ${isAvailable ? 'available' : ''} ${isConflict ? 'conflict' : ''}`} title={isAvailable ? '可回访' : isConflict ? '状态冲突' : ''}>
            {NODE_LABELS[s]}
            {i < allSteps.length - 1 && <span className="mini-arrow">→</span>}
          </span>
        );
      })}
    </div>
  );
}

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
                    {o.status === '待审核' && (
                      <>
                        <button className="btn btn-sm btn-outline" onClick={() => navigate(`/orders/${o.id}/edit`)}>
                          编辑
                        </button>
                        {!o.dispatch_time && (
                          <button className="btn btn-sm btn-secondary" style={{ marginLeft: 4 }} onClick={() => setDispatchOrderObj(o)}>
                            派工
                          </button>
                        )}
                        {o.correction_reason && (
                          <button className="btn btn-sm btn-warning" style={{ marginLeft: 4 }} onClick={() => navigate(`/orders/${o.id}/correct`)}>
                            补正
                          </button>
                        )}
                      </>
                    )}
                    {o.status === '审核通过' && !o.callback_time && (
                      <button className="btn btn-sm btn-primary" style={{ marginLeft: 4 }} onClick={() => setCallbackOrderObj(o)}>
                        回访
                      </button>
                    )}
                    {((o.status === '审核通过' && o.callback_time) || o.status === '已同步') && (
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

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrderDetail, dispatchOrder, callbackOrder } from '../api';
import { useAuth } from '../context/AuthContext';
import DiffView from '../components/DiffView';
import WorkflowSteps from '../components/WorkflowSteps';
import DispatchModal from '../components/DispatchModal';
import CallbackModal from '../components/CallbackModal';
import ReviewModal from '../components/ReviewModal';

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

export default function RepairOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDispatch, setShowDispatch] = useState(false);
  const [showCallback, setShowCallback] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [actionError, setActionError] = useState('');

  function loadOrder() {
    setLoading(true);
    getOrderDetail(id)
      .then(setOrder)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadOrder();
  }, [id]);

  if (loading) return <div className="loading">加载中...</div>;
  if (error) return <div className="error-banner">{error}</div>;
  if (!order) return <div className="empty-state"><p>未找到该工单</p></div>;

  const role = user?.role;

  async function handleDispatch(note) {
    setActionError('');
    try {
      await dispatchOrder(order.id, note, order.version || 1);
      setShowDispatch(false);
      loadOrder();
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function handleCallback(result) {
    setActionError('');
    try {
      await callbackOrder(order.id, result, order.version || 1);
      setShowCallback(false);
      loadOrder();
    } catch (err) {
      setActionError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>工单详情 - {order.order_no}</h1>
        <button className="btn btn-outline" onClick={() => navigate(-1)}>
          返回
        </button>
      </div>

      <div className="detail-section card">
        <h3>办理节点</h3>
        <WorkflowSteps order={order} />
      </div>

      {actionError && <div className="error-banner">{actionError}</div>}

      <div className="detail-section card">
        <h3>基本信息</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <div className="label">工单号</div>
            <div className="value">{order.order_no}</div>
          </div>
          <div className="detail-item">
            <div className="label">状态</div>
            <div className="value">
              <span className={`badge ${STATUS_BADGE[order.status] || 'badge-pending'}`}>
                {order.status}
              </span>
            </div>
          </div>
          <div className="detail-item">
            <div className="label">报修人</div>
            <div className="value">{order.reporter_name}</div>
          </div>
          <div className="detail-item">
            <div className="label">联系电话</div>
            <div className="value">{order.reporter_phone}</div>
          </div>
          <div className="detail-item">
            <div className="label">报修地址</div>
            <div className="value">{order.reporter_address}</div>
          </div>
          <div className="detail-item">
            <div className="label">紧急程度</div>
            <div className="value">
              <span className={`badge ${URGENCY_BADGE[order.urgency] || 'badge-normal'}`}>
                {URGENCY_LABEL[order.urgency] || order.urgency}
              </span>
            </div>
          </div>
          <div className="detail-item">
            <div className="label">来源</div>
            <div className="value">{order.source === 'online' ? '线上' : '导入'}{order.import_batch_id ? ` (${order.import_batch_id})` : ''}</div>
          </div>
          <div className="detail-item">
            <div className="label">报修时间</div>
            <div className="value">{(order.report_time || '').slice(0, 19).replace('T', ' ') || '-'}</div>
          </div>
          {order.dispatch_time && (
            <div className="detail-item">
              <div className="label">派工时间</div>
              <div className="value">{(order.dispatch_time || '').slice(0, 19).replace('T', ' ')}</div>
            </div>
          )}
          {order.callback_time && (
            <div className="detail-item">
              <div className="label">回访时间</div>
              <div className="value">{(order.callback_time || '').slice(0, 19).replace('T', ' ')}</div>
            </div>
          )}
          <div className="detail-item">
            <div className="label">创建时间</div>
            <div className="value">{(order.created_at || '').slice(0, 19).replace('T', ' ') || '-'}</div>
          </div>
          {order.is_overdue === 1 && (
            <div className="detail-item">
              <div className="label">逾期</div>
              <div className="value"><span className="badge badge-emergency">逾期</span></div>
            </div>
          )}
          {order.evidence_missing === 1 && (
            <div className="detail-item">
              <div className="label">证据</div>
              <div className="value"><span className="badge badge-urgent">证据缺失</span></div>
            </div>
          )}
          <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
            <div className="label">问题描述</div>
            <div className="value">{order.description || '-'}</div>
          </div>
        </div>
      </div>

      {order.history && order.history.length > 0 && (
        <div className="detail-section card">
          <h3>办理记录</h3>
          <div className="timeline">
            {order.history.map((h, i) => (
              <div key={i} className="timeline-item">
                <div className="time">{(h.created_at || '').slice(0, 19).replace('T', ' ')}</div>
                <div className="desc">
                  {h.action}
                  {h.operator_role ? `（${h.operator_role}）` : ''}
                  {h.from_status && h.from_status !== h.to_status ? ` ${h.from_status} → ${h.to_status}` : ''}
                  {h.reason ? ` - ${h.reason}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {order.diffs && order.diffs.length > 0 && (
        <div className="detail-section card">
          <h3>导入差异对比</h3>
          <DiffView diffs={order.diffs} />
        </div>
      )}

      {order.exception_reason && (
        <div className="exception-panel">
          <h4>异常原因</h4>
          <p>{order.exception_reason}</p>
        </div>
      )}

      {order.correction_reason && (
        <div className="exception-panel">
          <h4>退回补正原因</h4>
          <p>{order.correction_reason}</p>
        </div>
      )}

      <div className="btn-group" style={{ marginTop: 16 }}>
        {role === 'agent' && (order.workflow_node === 'pending_dispatch' || order.workflow_node === 'dispatched') && (
          <>
            <button className="btn btn-primary" onClick={() => navigate(`/orders/${id}/edit`)}>
              编辑
            </button>
            {order.workflow_node === 'pending_dispatch' && (
              <button className="btn btn-secondary" onClick={() => setShowDispatch(true)}>
                抢险派工
              </button>
            )}
            {order.correction_reason && (
              <button className="btn btn-warning" onClick={() => navigate(`/orders/${id}/correct`)}>
                补正
              </button>
            )}
          </>
        )}
        {role === 'agent' && order.can_callback && (
          <button className="btn btn-primary" onClick={() => setShowCallback(true)}>
            处置回访
          </button>
        )}
        {role === 'supervisor' && order.workflow_node === 'dispatched' && (
          <button className="btn btn-success" onClick={() => setShowReview(true)}>
            审核
          </button>
        )}
        {role === 'supervisor' && order.workflow_node !== 'dispatched' && order.exception_reason && (
          <div className="exception-panel" style={{ flex: 1, margin: 0, maxWidth: 380 }}>
            <h4>当前节点不可审核</h4>
            <p>{order.exception_reason}</p>
          </div>
        )}
        <button className="btn btn-outline" onClick={() => navigate(-1)}>
          返回列表
        </button>
      </div>

      {showDispatch && (
        <DispatchModal
          order={order}
          onClose={() => setShowDispatch(false)}
          onDone={() => { setShowDispatch(false); loadOrder(); }}
        />
      )}

      {showCallback && (
        <CallbackModal
          order={order}
          onClose={() => setShowCallback(false)}
          onDone={() => { setShowCallback(false); loadOrder(); }}
        />
      )}

      {showReview && (
        <ReviewModal order={order} onClose={() => setShowReview(false)} onDone={() => { setShowReview(false); loadOrder(); }} />
      )}
    </div>
  );
}

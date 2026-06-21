import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { appealApi, orderApi } from '../api';
import dayjs from 'dayjs';
import Toast from '../components/Toast';
import OperationTimeline from '../components/OperationTimeline';

function AppealDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [appeal, setAppeal] = useState(null);
  const [order, setOrder] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [resubmitForm, setResubmitForm] = useState({
    correction_content: '',
    evidence: '',
  });
  const [rejectForm, setRejectForm] = useState({
    reject_reason: '',
  });
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showResubmitForm, setShowResubmitForm] = useState(false);

  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const result = await appealApi.getDetail(id);
      setAppeal(result.data.appeal);
      setOrder(result.data.order);
      setLogs(result.data.logs);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleAccept = async () => {
    try {
      await appealApi.accept(id, {
        handler: currentUser.name,
        handler_role: currentUser.role,
      });
      showToast('申诉已受理', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReject = async () => {
    if (!rejectForm.reject_reason) {
      showToast('请填写驳回原因', 'error');
      return;
    }
    try {
      await appealApi.reject(id, {
        reject_reason: rejectForm.reject_reason,
        handler: currentUser.name,
        handler_role: currentUser.role,
      });
      setShowRejectModal(false);
      showToast('已驳回，需补正后重新提交', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleResubmit = async () => {
    if (!resubmitForm.correction_content) {
      showToast('请填写补正内容', 'error');
      return;
    }
    try {
      await appealApi.resubmit(id, {
        correction_content: resubmitForm.correction_content,
        evidence: resubmitForm.evidence,
        submitter: currentUser.name,
        submitter_role: currentUser.role,
      });
      setShowResubmitForm(false);
      showToast('补正后重新提交成功', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleComplete = async () => {
    try {
      await appealApi.complete(id, {
        handler: currentUser.name,
        handler_role: currentUser.role,
      });
      showToast('申诉处理完成，订单状态已更新', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case '待受理': return 'status-pending';
      case '受理中': return 'type-normal';
      case '驳回补正': return 'status-exception';
      case '已完成': return 'status-completed';
      default: return '';
    }
  };

  const steps = [
    { key: 'submit', label: '提交申诉' },
    { key: 'accept', label: '受理' },
    { key: 'review', label: '处理' },
    { key: 'complete', label: '完成' },
  ];

  const getStepStatus = (stepKey) => {
    if (!appeal) return '';
    const status = appeal.status;
    if (stepKey === 'submit') return 'completed';
    if (stepKey === 'accept') {
      if (status === '待受理') return '';
      return 'completed';
    }
    if (stepKey === 'review') {
      if (status === '受理中' || status === '驳回补正' || status === '已完成') return 'active';
      return '';
    }
    if (stepKey === 'complete') {
      if (status === '已完成') return 'completed';
      return '';
    }
    return '';
  };

  const canAccept = appeal?.status === '待受理' && currentUser.role === '仓配主管';
  const canReject = appeal?.status === '受理中' && currentUser.role === '店铺负责人';
  const canComplete = appeal?.status === '受理中' && currentUser.role === '店铺负责人';
  const canResubmit = appeal?.status === '驳回补正' && currentUser.role === '运营专员';

  if (loading) {
    return <div>加载中...</div>;
  }

  if (!appeal) {
    return <div>申诉不存在</div>;
  }

  const timelineLogs = logs.map(l => ({
    ...l,
    operation_type: l.action,
    operator: l.operator,
    operator_role: l.operator_role,
    remark: l.remark,
  }));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <button className="btn btn-default btn-sm" onClick={() => navigate('/appeals')} style={{ marginRight: '12px' }}>
            ← 返回列表
          </button>
          <span style={{ fontSize: '20px', fontWeight: '600' }}>
            申诉详情 #{appeal.id}
          </span>
          <span className={`status-tag ${getStatusClass(appeal.status)}`} style={{ marginLeft: '12px' }}>
            {appeal.status}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {order && (
            <button className="btn btn-default" onClick={() => navigate(`/orders/${order.id}`)}>
              查看订单
            </button>
          )}
          {canAccept && (
            <button className="btn btn-primary" onClick={handleAccept}>
              受理申诉
            </button>
          )}
          {canReject && (
            <button className="btn btn-warning" onClick={() => setShowRejectModal(true)}>
              驳回补正
            </button>
          )}
          {canComplete && (
            <button className="btn btn-success" onClick={handleComplete}>
              处理完成
            </button>
          )}
          {canResubmit && (
            <button className="btn btn-primary" onClick={() => setShowResubmitForm(true)}>
              补正后重新提交
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="step-indicator" style={{ justifyContent: 'center' }}>
          {steps.map((step, index) => (
            <React.Fragment key={step.key}>
              <div className={`step-item ${getStepStatus(step.key)}`}>
                <div className="step-number">{index + 1}</div>
                <div className="step-label">{step.label}</div>
              </div>
              {index < steps.length - 1 && <div className="step-line" />}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
        <div>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>申诉信息</h3>

            <div className="detail-section">
              <h4 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#374151' }}>申诉原因</h4>
              <p style={{ fontSize: '14px', lineHeight: '1.6', color: '#4b5563', padding: '12px', background: '#f9fafb', borderRadius: '6px' }}>
                {appeal.reason}
              </p>
            </div>

            {appeal.evidence && (
              <div className="detail-section">
                <h4 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#374151' }}>证据材料</h4>
                <p style={{ fontSize: '14px', color: '#3b82f6' }}>{appeal.evidence}</p>
              </div>
            )}

            {appeal.reject_reason && (
              <div className="detail-section">
                <h4 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#ef4444' }}>驳回原因</h4>
                <div className="alert alert-error">{appeal.reject_reason}</div>
              </div>
            )}

            {appeal.correction_content && (
              <div className="detail-section">
                <h4 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#374151' }}>补正内容</h4>
                <p style={{ fontSize: '14px', lineHeight: '1.6', color: '#4b5563', padding: '12px', background: '#fef3c7', borderRadius: '6px' }}>
                  {appeal.correction_content}
                </p>
              </div>
            )}

            {showResubmitForm && (
              <div className="card" style={{ background: '#f9fafb', marginTop: '20px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '16px', color: '#374151' }}>补正后重新提交</h4>
                <div className="form-group">
                  <label className="form-label">补正内容 *</label>
                  <textarea
                    className="form-textarea"
                    value={resubmitForm.correction_content}
                    onChange={(e) => setResubmitForm({ ...resubmitForm, correction_content: e.target.value })}
                    placeholder="请详细描述补正内容"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">补充证据</label>
                  <input
                    type="text"
                    className="form-input"
                    value={resubmitForm.evidence}
                    onChange={(e) => setResubmitForm({ ...resubmitForm, evidence: e.target.value })}
                    placeholder="补充的证据材料文件名"
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button className="btn btn-default" onClick={() => setShowResubmitForm(false)}>取消</button>
                  <button className="btn btn-primary" onClick={handleResubmit}>提交补正</button>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>申诉处理轨迹</h3>
            <OperationTimeline logs={timelineLogs} />
          </div>
        </div>

        <div>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>关联订单</h3>
            {order && (
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">订单号</span>
                  <span className="detail-value" style={{ fontFamily: 'monospace', fontSize: '12px' }}>{order.order_no}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">状态</span>
                  <span className="detail-value">
                    <span className={`status-tag status-${order.status === '待签收' ? 'pending' : order.status === '异常回传' ? 'exception' : 'completed'}`}>
                      {order.status}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">商品</span>
                  <span className="detail-value">{order.product_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">目的国</span>
                  <span className="detail-value">{order.destination_country}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">记录类型</span>
                  <span className="detail-value">
                    <span className={`status-tag ${order.record_type === '正常' ? 'status-completed' : 'status-exception'}`} title={order.record_type}>
                      {order.record_type_summary || order.record_type}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">当前阶段</span>
                  <span className="detail-value" style={{ fontSize: '13px', color: '#059669' }}>
                    {order.current_stage}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">责任人</span>
                  <span className="detail-value" style={{ fontSize: '13px' }}>
                    {order.responsible_person}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">提交人</span>
                  <span className="detail-value">{appeal.submitter}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">处理人</span>
                  <span className="detail-value">{appeal.handler || '-'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">重提次数</span>
                  <span className="detail-value">{appeal.resubmit_count || 0}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showRejectModal && (
        <div className="modal-overlay" onClick={() => setShowRejectModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">驳回补正</h3>
              <button className="modal-close" onClick={() => setShowRejectModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">驳回原因 *</label>
                <textarea
                  className="form-textarea"
                  value={rejectForm.reject_reason}
                  onChange={(e) => setRejectForm({ ...rejectForm, reject_reason: e.target.value })}
                  placeholder="请详细说明驳回原因和需要补正的内容"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowRejectModal(false)}>取消</button>
              <button className="btn btn-warning" onClick={handleReject}>确认驳回</button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}

export default AppealDetail;

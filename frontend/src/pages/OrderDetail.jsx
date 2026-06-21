import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { orderApi } from '../api';
import dayjs from 'dayjs';
import Toast from '../components/Toast';
import OperationTimeline from '../components/OperationTimeline';
import AppealListByOrder from '../components/AppealListByOrder';
import AppealCreateModal from '../components/AppealCreateModal';

function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [logs, setLogs] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('register');
  const [toast, setToast] = useState(null);
  const [showAppealModal, setShowAppealModal] = useState(false);

  const [registerForm, setRegisterForm] = useState({
    sku: '',
    product_name: '',
    quantity: 1,
    amount: 0,
    destination_country: '',
    tracking_no: '',
    evidence: '',
    remark: '',
  });

  const [verifyForm, setVerifyForm] = useState({
    status: '待签收',
    evidence: '',
    exception_reason: '',
    record_type: '正常',
    remark: '',
  });

  const [reviewForm, setReviewForm] = useState({
    status: '签收完成',
    evidence: '',
    exception_reason: '',
    record_type: '正常',
    remark: '',
  });

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const result = await orderApi.getDetail(id);
      setOrder(result.data.order);
      setLogs(result.data.logs);
      setAppeals(result.data.appeals);

      const o = result.data.order;
      setRegisterForm({
        sku: o.sku || '',
        product_name: o.product_name || '',
        quantity: o.quantity || 1,
        amount: o.amount || 0,
        destination_country: o.destination_country || '',
        tracking_no: o.tracking_no || '',
        evidence: o.evidence || '',
        remark: o.remark || '',
      });
      setVerifyForm({
        status: o.status,
        evidence: o.evidence || '',
        exception_reason: o.exception_reason || '',
        record_type: o.record_type,
        remark: '',
      });
      setReviewForm({
        status: o.status,
        evidence: o.evidence || '',
        exception_reason: o.exception_reason || '',
        record_type: o.record_type,
        remark: '',
      });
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

  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');

  const handleRegister = async () => {
    try {
      await orderApi.update(id, {
        ...registerForm,
        operator: currentUser.name,
        operator_role: currentUser.role,
        operation_type: '订单登记',
      });
      showToast('订单登记更新成功', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleVerify = async () => {
    try {
      await orderApi.updateStatus(id, {
        ...verifyForm,
        operation_type: '过程核验',
        operator: currentUser.name,
        operator_role: currentUser.role,
      });
      showToast('过程核验完成，状态已更新', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReview = async () => {
    try {
      await orderApi.updateStatus(id, {
        ...reviewForm,
        operation_type: '复核归档',
        operator: currentUser.name,
        operator_role: currentUser.role,
      });
      showToast('复核归档完成，状态已更新', 'success');
      loadDetail();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAppealCreated = () => {
    setShowAppealModal(false);
    loadDetail();
    showToast('申诉提交成功', 'success');
  };

  const getStatusClass = (status) => {
    switch (status) {
      case '待签收': return 'status-pending';
      case '异常回传': return 'status-exception';
      case '签收完成': return 'status-completed';
      default: return '';
    }
  };

  const getTypeClass = (type) => {
    switch (type) {
      case '正常': return 'type-normal';
      case '缺材料': return 'type-missing';
      case '逾期': return 'type-overdue';
      case '退回补正': return 'type-returned';
      case '状态冲突': return 'type-conflict';
      default: return '';
    }
  };

  if (loading) {
    return <div>加载中...</div>;
  }

  if (!order) {
    return <div>订单不存在</div>;
  }

  const tabs = [
    { key: 'register', label: '📝 跨境订单登记' },
    { key: 'verify', label: '🔍 过程核验' },
    { key: 'review', label: '📦 复核归档' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <button className="btn btn-default btn-sm" onClick={() => navigate('/orders')} style={{ marginRight: '12px' }}>
            ← 返回列表
          </button>
          <span style={{ fontSize: '20px', fontWeight: '600' }}>
            订单详情：{order.order_no}
          </span>
          <span className={`status-tag ${getStatusClass(order.status)}`} style={{ marginLeft: '12px' }}>
            {order.status}
          </span>
          <span className={`status-tag ${getTypeClass(order.record_type)}`} style={{ marginLeft: '8px' }}>
            {order.record_type}
          </span>
        </div>
        <div>
          {order.status === '异常回传' && (
            <button className="btn btn-warning" onClick={() => setShowAppealModal(true)}>
              📝 发起异常申诉
            </button>
          )}
          {order.record_type === '退回补正' && (
            <button className="btn btn-warning" onClick={() => setActiveTab('verify')}>
              🔄 补正入口
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
        <div>
          <div className="card">
            <div className="tabs">
              {tabs.map(tab => (
                <div
                  key={tab.key}
                  className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </div>
              ))}
            </div>

            {activeTab === 'register' && (
              <div>
                <div className="alert alert-info" style={{ marginBottom: '20px' }}>
                  <strong>说明：</strong>运营专员在此登记跨境订单基础信息，录入订单编号、商品信息、物流信息等，完成订单初始登记。
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">SKU</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.sku}
                      onChange={(e) => setRegisterForm({ ...registerForm, sku: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">商品名称</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.product_name}
                      onChange={(e) => setRegisterForm({ ...registerForm, product_name: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">数量</label>
                    <input
                      type="number"
                      className="form-input"
                      value={registerForm.quantity}
                      onChange={(e) => setRegisterForm({ ...registerForm, quantity: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">金额 (元)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={registerForm.amount}
                      onChange={(e) => setRegisterForm({ ...registerForm, amount: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">目的国家</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.destination_country}
                      onChange={(e) => setRegisterForm({ ...registerForm, destination_country: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">运单号</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.tracking_no}
                      onChange={(e) => setRegisterForm({ ...registerForm, tracking_no: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">证据文件</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="请输入证据文件名或链接"
                    value={registerForm.evidence}
                    onChange={(e) => setRegisterForm({ ...registerForm, evidence: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">备注</label>
                  <textarea
                    className="form-textarea"
                    value={registerForm.remark}
                    onChange={(e) => setRegisterForm({ ...registerForm, remark: e.target.value })}
                  />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button className="btn btn-primary" onClick={handleRegister}>
                    保存登记信息
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'verify' && (
              <div>
                <div className="alert alert-warning" style={{ marginBottom: '20px' }}>
                  <strong>说明：</strong>仓配主管在此核验订单物流状态，处理异常情况，更新订单状态、证据和异常原因。
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">订单状态</label>
                    <select
                      className="form-select"
                      value={verifyForm.status}
                      onChange={(e) => setVerifyForm({ ...verifyForm, status: e.target.value })}
                    >
                      <option value="待签收">待签收</option>
                      <option value="异常回传">异常回传</option>
                      <option value="签收完成">签收完成</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">记录类型</label>
                    <select
                      className="form-select"
                      value={verifyForm.record_type}
                      onChange={(e) => setVerifyForm({ ...verifyForm, record_type: e.target.value })}
                    >
                      <option value="正常">正常</option>
                      <option value="缺材料">缺材料</option>
                      <option value="逾期">逾期</option>
                      <option value="退回补正">退回补正</option>
                      <option value="状态冲突">状态冲突</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">核验证据</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="请输入核验证据文件名或链接"
                    value={verifyForm.evidence}
                    onChange={(e) => setVerifyForm({ ...verifyForm, evidence: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">异常原因</label>
                  <textarea
                    className="form-textarea"
                    placeholder="如有异常，请填写异常原因"
                    value={verifyForm.exception_reason}
                    onChange={(e) => setVerifyForm({ ...verifyForm, exception_reason: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">核验备注</label>
                  <textarea
                    className="form-textarea"
                    value={verifyForm.remark}
                    onChange={(e) => setVerifyForm({ ...verifyForm, remark: e.target.value })}
                  />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button className="btn btn-primary" onClick={handleVerify}>
                    提交核验结果
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'review' && (
              <div>
                <div className="alert alert-info" style={{ marginBottom: '20px' }}>
                  <strong>说明：</strong>店铺负责人在此复核订单信息，确认签收或归档，最终决定订单状态。
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">订单状态</label>
                    <select
                      className="form-select"
                      value={reviewForm.status}
                      onChange={(e) => setReviewForm({ ...reviewForm, status: e.target.value })}
                    >
                      <option value="待签收">待签收</option>
                      <option value="异常回传">异常回传</option>
                      <option value="签收完成">签收完成</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">记录类型</label>
                    <select
                      className="form-select"
                      value={reviewForm.record_type}
                      onChange={(e) => setReviewForm({ ...reviewForm, record_type: e.target.value })}
                    >
                      <option value="正常">正常</option>
                      <option value="缺材料">缺材料</option>
                      <option value="逾期">逾期</option>
                      <option value="退回补正">退回补正</option>
                      <option value="状态冲突">状态冲突</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">复核证据</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="请输入复核证据文件名或链接"
                    value={reviewForm.evidence}
                    onChange={(e) => setReviewForm({ ...reviewForm, evidence: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">异常原因（复核）</label>
                  <textarea
                    className="form-textarea"
                    placeholder="如确认异常，请填写异常原因"
                    value={reviewForm.exception_reason}
                    onChange={(e) => setReviewForm({ ...reviewForm, exception_reason: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">复核备注</label>
                  <textarea
                    className="form-textarea"
                    value={reviewForm.remark}
                    onChange={(e) => setReviewForm({ ...reviewForm, remark: e.target.value })}
                  />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button className="btn btn-success" onClick={handleReview}>
                    确认复核归档
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>操作记录（审计轨迹）</h3>
            <OperationTimeline logs={logs} />
          </div>
        </div>

        <div>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>订单基本信息</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">订单号</span>
                <span className="detail-value" style={{ fontFamily: 'monospace', fontSize: '12px' }}>{order.order_no}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">状态</span>
                <span className="detail-value">
                  <span className={`status-tag ${getStatusClass(order.status)}`}>{order.status}</span>
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">商品</span>
                <span className="detail-value">{order.product_name}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">SKU</span>
                <span className="detail-value">{order.sku}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">数量</span>
                <span className="detail-value">{order.quantity}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">金额</span>
                <span className="detail-value">¥{order.amount?.toFixed(2)}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">目的国</span>
                <span className="detail-value">{order.destination_country}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">运单号</span>
                <span className="detail-value" style={{ fontFamily: 'monospace', fontSize: '12px' }}>{order.tracking_no}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">记录类型</span>
                <span className="detail-value">
                  <span className={`status-tag ${getTypeClass(order.record_type)}`}>{order.record_type}</span>
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">创建人</span>
                <span className="detail-value">{order.created_by}</span>
              </div>
            </div>

            {order.evidence && (
              <div className="detail-item" style={{ marginTop: '12px' }}>
                <span className="detail-label">证据</span>
                <span className="detail-value" style={{ color: '#3b82f6' }}>{order.evidence}</span>
              </div>
            )}

            {order.exception_reason && (
              <div className="detail-item" style={{ marginTop: '12px' }}>
                <span className="detail-label">异常原因</span>
                <span className="detail-value" style={{ color: '#ef4444' }}>{order.exception_reason}</span>
              </div>
            )}

            {order.remark && (
              <div className="detail-item" style={{ marginTop: '12px' }}>
                <span className="detail-label">备注</span>
                <span className="detail-value">{order.remark}</span>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '16px' }}>异常申诉记录</h3>
            <AppealListByOrder appeals={appeals} />
          </div>
        </div>
      </div>

      {showAppealModal && (
        <AppealCreateModal
          orderId={order.id}
          orderNo={order.order_no}
          onClose={() => setShowAppealModal(false)}
          onSuccess={handleAppealCreated}
        />
      )}

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}

export default OrderDetail;

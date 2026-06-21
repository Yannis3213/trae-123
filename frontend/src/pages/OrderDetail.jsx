import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { orderApi } from '../api';
import dayjs from 'dayjs';
import Toast from '../components/Toast';
import OperationTimeline from '../components/OperationTimeline';
import AppealListByOrder from '../components/AppealListByOrder';
import AppealCreateModal from '../components/AppealCreateModal';

const ROLE_TAB_MAPPING = {
  '运营专员': 'register',
  '仓配主管': 'verify',
  '店铺负责人': 'review',
};

const ROLE_TAB_LABELS = {
  '运营专员': '📝 跨境订单登记（运营专员）',
  '仓配主管': '🔍 过程核验（仓配主管）',
  '店铺负责人': '📦 复核归档（店铺负责人）',
};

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
    status: '待签收',
    record_type: '正常',
    evidence: '',
    exception_reason: '',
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

  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');
  const userRole = currentUser.role || '';

  useEffect(() => {
    loadDetail();
  }, [id]);

  useEffect(() => {
    if (userRole && ROLE_TAB_MAPPING[userRole]) {
      setActiveTab(ROLE_TAB_MAPPING[userRole]);
    }
  }, [userRole]);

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
        status: o.status || '待签收',
        record_type: o.record_type || '正常',
        evidence: o.evidence || '',
        exception_reason: o.exception_reason || '',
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

  const canEditTab = (tabKey) => {
    if (!userRole) return true;
    if (userRole === '运营专员' && tabKey === 'register') return true;
    if (userRole === '仓配主管' && tabKey === 'verify') return true;
    if (userRole === '店铺负责人' && tabKey === 'review') return true;
    return false;
  };

  const getTabDisabledReason = (tabKey) => {
    if (userRole === '运营专员' && tabKey !== 'register') return '仅运营专员可编辑';
    if (userRole === '仓配主管' && tabKey !== 'verify') return '仅仓配主管可编辑';
    if (userRole === '店铺负责人' && tabKey !== 'review') return '仅店铺负责人可编辑';
    return '';
  };

  const handleRegister = async () => {
    try {
      await orderApi.update(id, {
        sku: registerForm.sku,
        product_name: registerForm.product_name,
        quantity: registerForm.quantity,
        amount: registerForm.amount,
        destination_country: registerForm.destination_country,
        tracking_no: registerForm.tracking_no,
        status: registerForm.status,
        record_type: registerForm.record_type,
        evidence: registerForm.evidence,
        exception_reason: registerForm.exception_reason,
        remark: registerForm.remark,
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

  const renderReadOnlyBadge = (tabKey) => {
    if (!canEditTab(tabKey)) {
      return (
        <span className="status-tag status-exception" style={{ marginLeft: '8px', fontSize: '12px' }}>
          ⚠️ {getTabDisabledReason(tabKey)}
        </span>
      );
    }
    return null;
  };

  if (loading) {
    return <div>加载中...</div>;
  }

  if (!order) {
    return <div>订单不存在</div>;
  }

  const tabs = [
    { key: 'register', label: ROLE_TAB_LABELS['运营专员'] },
    { key: 'verify', label: ROLE_TAB_LABELS['仓配主管'] },
    { key: 'review', label: ROLE_TAB_LABELS['店铺负责人'] },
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
          {currentUser.name && (
            <span className="status-tag type-normal" style={{ marginLeft: '8px' }}>
              👤 {currentUser.name}（{currentUser.role}）
            </span>
          )}
        </div>
        <div>
          {order.status === '异常回传' && order.record_type !== '退回补正' && (
            <button className="btn btn-warning" onClick={() => setShowAppealModal(true)}>
              📝 发起异常申诉
            </button>
          )}
          {appeals.some(a => a.status === '驳回补正') && currentUser.role === '运营专员' && (
            <button className="btn btn-warning" onClick={() => {
              const pendingAppeal = appeals.find(a => a.status === '驳回补正');
              if (pendingAppeal) navigate(`/appeals/${pendingAppeal.id}`);
            }}>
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
                  className={`tab-item ${activeTab === tab.key ? 'active' : ''} ${!canEditTab(tab.key) ? 'tab-disabled' : ''}`}
                  onClick={() => canEditTab(tab.key) && setActiveTab(tab.key)}
                  title={!canEditTab(tab.key) ? getTabDisabledReason(tab.key) : ''}
                >
                  {tab.label}
                </div>
              ))}
            </div>

            {activeTab === 'register' && (
              <div>
                <div className="alert alert-info" style={{ marginBottom: '20px' }}>
                  <strong>说明：</strong>运营专员在此登记跨境订单基础信息，录入订单编号、商品信息、物流信息等，并可设置订单状态、证据和异常原因。
                  {renderReadOnlyBadge('register')}
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">订单状态</label>
                    <select
                      className="form-select"
                      value={registerForm.status}
                      disabled={!canEditTab('register')}
                      onChange={(e) => setRegisterForm({ ...registerForm, status: e.target.value })}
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
                      value={registerForm.record_type}
                      disabled={!canEditTab('register')}
                      onChange={(e) => setRegisterForm({ ...registerForm, record_type: e.target.value })}
                    >
                      <option value="正常">正常</option>
                      <option value="缺材料">缺材料</option>
                      <option value="逾期">逾期</option>
                      <option value="退回补正">退回补正</option>
                      <option value="状态冲突">状态冲突</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">SKU</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.sku}
                      disabled={!canEditTab('register')}
                      onChange={(e) => setRegisterForm({ ...registerForm, sku: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">商品名称</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.product_name}
                      disabled={!canEditTab('register')}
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
                      disabled={!canEditTab('register')}
                      onChange={(e) => setRegisterForm({ ...registerForm, quantity: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">金额 (元)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={registerForm.amount}
                      disabled={!canEditTab('register')}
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
                      disabled={!canEditTab('register')}
                      onChange={(e) => setRegisterForm({ ...registerForm, destination_country: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">运单号</label>
                    <input
                      type="text"
                      className="form-input"
                      value={registerForm.tracking_no}
                      disabled={!canEditTab('register')}
                      onChange={(e) => setRegisterForm({ ...registerForm, tracking_no: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">登记证据</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="请输入证据文件名或链接"
                    value={registerForm.evidence}
                    disabled={!canEditTab('register')}
                    onChange={(e) => setRegisterForm({ ...registerForm, evidence: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">异常原因（登记）</label>
                  <textarea
                    className="form-textarea"
                    placeholder="如有异常，请填写异常原因"
                    value={registerForm.exception_reason}
                    disabled={!canEditTab('register')}
                    onChange={(e) => setRegisterForm({ ...registerForm, exception_reason: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">登记备注</label>
                  <textarea
                    className="form-textarea"
                    value={registerForm.remark}
                    disabled={!canEditTab('register')}
                    onChange={(e) => setRegisterForm({ ...registerForm, remark: e.target.value })}
                  />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button
                    className="btn btn-primary"
                    onClick={handleRegister}
                    disabled={!canEditTab('register')}
                  >
                    保存登记信息
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'verify' && (
              <div>
                <div className="alert alert-warning" style={{ marginBottom: '20px' }}>
                  <strong>说明：</strong>仓配主管在此核验订单物流状态，处理异常情况，更新订单状态、证据和异常原因。
                  {renderReadOnlyBadge('verify')}
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">订单状态</label>
                    <select
                      className="form-select"
                      value={verifyForm.status}
                      disabled={!canEditTab('verify')}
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
                      disabled={!canEditTab('verify')}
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
                    disabled={!canEditTab('verify')}
                    onChange={(e) => setVerifyForm({ ...verifyForm, evidence: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">异常原因（核验）</label>
                  <textarea
                    className="form-textarea"
                    placeholder="如有异常，请填写异常原因"
                    value={verifyForm.exception_reason}
                    disabled={!canEditTab('verify')}
                    onChange={(e) => setVerifyForm({ ...verifyForm, exception_reason: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">核验备注</label>
                  <textarea
                    className="form-textarea"
                    value={verifyForm.remark}
                    disabled={!canEditTab('verify')}
                    onChange={(e) => setVerifyForm({ ...verifyForm, remark: e.target.value })}
                  />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button
                    className="btn btn-primary"
                    onClick={handleVerify}
                    disabled={!canEditTab('verify')}
                  >
                    提交核验结果
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'review' && (
              <div>
                <div className="alert alert-info" style={{ marginBottom: '20px' }}>
                  <strong>说明：</strong>店铺负责人在此复核订单信息，确认签收或归档，最终决定订单状态、证据和异常原因。
                  {renderReadOnlyBadge('review')}
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">订单状态</label>
                    <select
                      className="form-select"
                      value={reviewForm.status}
                      disabled={!canEditTab('review')}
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
                      disabled={!canEditTab('review')}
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
                    disabled={!canEditTab('review')}
                    onChange={(e) => setReviewForm({ ...reviewForm, evidence: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">异常原因（复核）</label>
                  <textarea
                    className="form-textarea"
                    placeholder="如确认异常，请填写异常原因"
                    value={reviewForm.exception_reason}
                    disabled={!canEditTab('review')}
                    onChange={(e) => setReviewForm({ ...reviewForm, exception_reason: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">复核备注</label>
                  <textarea
                    className="form-textarea"
                    value={reviewForm.remark}
                    disabled={!canEditTab('review')}
                    onChange={(e) => setReviewForm({ ...reviewForm, remark: e.target.value })}
                  />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button
                    className="btn btn-success"
                    onClick={handleReview}
                    disabled={!canEditTab('review')}
                  >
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
                  <span className={`status-tag ${getTypeClass(order.record_type)}`} title={order.record_type}>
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
                <span className="detail-label">审计状态</span>
                <span className="detail-value">
                  <span className={`status-tag ${order.audit_status === '已审计' ? 'status-completed' : 'status-pending'}`}>
                    {order.audit_status}
                  </span>
                </span>
              </div>
            </div>

            <div className="detail-section" style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
              <h4 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#374151' }}>处理人员</h4>
              <div className="detail-item">
                <span className="detail-label">创建人</span>
                <span className="detail-value">{order.created_by || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">核验人</span>
                <span className="detail-value">{order.verified_by || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">复核人</span>
                <span className="detail-value">{order.reviewed_by || '-'}</span>
              </div>
              {order.verified_at && (
                <div className="detail-item">
                  <span className="detail-label">核验时间</span>
                  <span className="detail-value" style={{ fontSize: '12px' }}>{order.verified_at}</span>
                </div>
              )}
              {order.reviewed_at && (
                <div className="detail-item">
                  <span className="detail-label">复核时间</span>
                  <span className="detail-value" style={{ fontSize: '12px' }}>{order.reviewed_at}</span>
                </div>
              )}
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

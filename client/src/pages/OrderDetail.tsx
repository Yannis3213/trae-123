import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { orderApi, warningApi, reviewApi, compensationApi } from '../services/api';
import { useAuthStore } from '../store/auth';
import type {
  DeviationOrder,
  DeviationAttachment,
  ProcessingTrajectory,
  DeviationWarning,
  ElectricityReview,
  CompensationConfirmation,
} from '../types';
import { STATUS_COLORS, RECORD_TYPE_COLORS, WARNING_LEVEL_COLORS, ROLE_NAMES } from '../types';

const OrderDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [order, setOrder] = useState<DeviationOrder | null>(null);
  const [attachments, setAttachments] = useState<DeviationAttachment[]>([]);
  const [trajectories, setTrajectories] = useState<ProcessingTrajectory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'basic' | 'attachments' | 'trajectory' | 'evidence'>('basic');

  const [warnings, setWarnings] = useState<DeviationWarning[]>([]);
  const [reviews, setReviews] = useState<ElectricityReview[]>([]);
  const [compensations, setCompensations] = useState<CompensationConfirmation[]>([]);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [evidenceLoadError, setEvidenceLoadError] = useState<string | null>(null);

  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusAction, setStatusAction] = useState<'accept' | 'approve' | 'feedback'>('accept');
  const [statusForm, setStatusForm] = useState({
    processing_opinion: '',
    audit_remark: '',
    failure_reason: '',
  });
  const [statusErrors, setStatusErrors] = useState<Record<string, string>>({});
  const [statusLoading, setStatusLoading] = useState(false);

  const [showEvidenceModal, setShowEvidenceModal] = useState(false);
  const [evidenceType, setEvidenceType] = useState<'warning' | 'review' | 'compensation'>('warning');
  const [evidenceDetail, setEvidenceDetail] = useState<any>(null);
  const [evidenceDetailLoading, setEvidenceDetailLoading] = useState(false);
  const [evidenceDetailError, setEvidenceDetailError] = useState<string | null>(null);

  const fetchData = async () => {
    if (!id) return;
    
    setLoading(true);
    setError(null);
    try {
      const orderId = parseInt(id);
      const [orderRes, attachmentsRes, trajectoriesRes] = await Promise.all([
        orderApi.getDetail(orderId),
        orderApi.getAttachments(orderId),
        orderApi.getTrajectories(orderId),
      ]);
      setOrder(orderRes.data);
      setAttachments(attachmentsRes.data);
      setTrajectories(trajectoriesRes.data);
    } catch (err: any) {
      console.error('获取订单详情失败:', err);
      setError(err.message || '获取订单详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchEvidence = async () => {
    if (!id) return;
    
    setEvidenceLoading(true);
    setEvidenceLoadError(null);
    try {
      const orderId = parseInt(id);
      const [warningRes, reviewRes, compensationRes] = await Promise.all([
        warningApi.getList({ order_id: orderId } as any),
        reviewApi.getList({ order_id: orderId } as any),
        compensationApi.getList({ order_id: orderId } as any),
      ]);
      setWarnings(warningRes.data.list);
      setReviews(reviewRes.data.list);
      setCompensations(compensationRes.data.list);
    } catch (err: any) {
      console.error('获取相关证据失败:', err);
      setEvidenceLoadError(err.message || '获取证据列表失败，请稍后重试或联系风控经理');
    } finally {
      setEvidenceLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'evidence') {
      fetchEvidence();
    }
  }, [activeTab, id]);

  const renderTag = (text: string, colors: Record<string, string>) => (
    <span className="tag" style={{ background: colors[text] || '#d9d9d9', color: '#fff' }}>
      {text}
    </span>
  );

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return '🖼️';
    if (fileType.startsWith('video/')) return '🎬';
    if (fileType.startsWith('audio/')) return '🎵';
    if (fileType.includes('pdf')) return '📄';
    if (fileType.includes('word') || fileType.includes('doc')) return '📝';
    if (fileType.includes('excel') || fileType.includes('sheet')) return '📊';
    return '📁';
  };

  const canAccept = (user?.role === 'trading_specialist' || user?.role === 'risk_manager') && order?.status === '待接单';
  const canApprove = user?.role === 'risk_manager' && order?.status === '已接单';
  const canFeedback = order && order.status !== '验收通过';

  const openStatusModal = (action: 'accept' | 'approve' | 'feedback') => {
    setStatusAction(action);
    setStatusForm({ processing_opinion: '', audit_remark: '', failure_reason: '' });
    setStatusErrors({});
    setShowStatusModal(true);
  };

  const validateStatusForm = (): boolean => {
    const errors: Record<string, string> = {};
    
    if (statusAction === 'feedback') {
      if (!statusForm.processing_opinion.trim()) {
        errors.processing_opinion = '请输入处理意见';
      }
      if (!statusForm.failure_reason.trim()) {
        errors.failure_reason = '请输入失败原因';
      }
    }
    
    setStatusErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const getTargetStatus = (action: string): string => {
    if (action === 'accept') return '已接单';
    if (action === 'approve') return '验收通过';
    return order?.status || '';
  };

  const handleStatusSubmit = async () => {
    if (!validateStatusForm() || !order) return;

    setStatusLoading(true);
    try {
      const data = {
        status: getTargetStatus(statusAction),
        ...(statusForm.processing_opinion && { processing_opinion: statusForm.processing_opinion }),
        ...(statusForm.audit_remark && { audit_remark: statusForm.audit_remark }),
        ...(statusForm.failure_reason && { failure_reason: statusForm.failure_reason }),
      };
      await orderApi.updateStatus(order.id, data);
      alert('操作成功');
      setShowStatusModal(false);
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.detail || '操作失败');
    } finally {
      setStatusLoading(false);
    }
  };

  const tabs = [
    { key: 'basic', label: '基本信息' },
    { key: 'attachments', label: '附件列表' },
    { key: 'trajectory', label: '处理轨迹' },
    { key: 'evidence', label: '相关证据' },
  ];

  const viewEvidenceDetail = async (type: 'warning' | 'review' | 'compensation', evidenceId: number) => {
    setEvidenceType(type);
    setShowEvidenceModal(true);
    setEvidenceDetail(null);
    setEvidenceDetailError(null);
    setEvidenceDetailLoading(true);

    try {
      const currentOrderId = order?.id ? parseInt(order.id as any) || order.id : undefined;
      let res;
      if (type === 'warning') {
        res = await warningApi.getDetail(evidenceId, currentOrderId);
      } else if (type === 'review') {
        res = await reviewApi.getDetail(evidenceId, currentOrderId);
      } else {
        res = await compensationApi.getDetail(evidenceId, currentOrderId);
      }
      setEvidenceDetail(res.data);
    } catch (err: any) {
      console.error('获取证据详情失败:', err);
      setEvidenceDetailError(err.message || '获取证据详情失败');
    } finally {
      setEvidenceDetailLoading(false);
    }
  };

  const getEvidenceTitle = () => {
    switch (evidenceType) {
      case 'warning': return '预警详情';
      case 'review': return '复盘详情';
      case 'compensation': return '补偿确认详情';
      default: return '详情';
    }
  };

  if (loading) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '60px' }}>
          加载中...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '60px' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
          <h3 style={{ marginBottom: '8px', color: '#ff4d4f' }}>访问受限</h3>
          <p style={{ color: '#666', marginBottom: '20px' }}>{error}</p>
          <button className="btn btn-primary" onClick={() => navigate('/orders')}>
            返回列表
          </button>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '60px' }}>
          订单不存在
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button className="btn btn-default" onClick={() => navigate('/orders')}>
            ← 返回
          </button>
          <h1>偏差处理单详情</h1>
          {renderTag(order.status, STATUS_COLORS)}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {canAccept && (
            <button className="btn btn-primary" onClick={() => openStatusModal('accept')}>
              接单
            </button>
          )}
          {canApprove && (
            <button className="btn btn-success" onClick={() => openStatusModal('approve')}>
              验收通过
            </button>
          )}
          {canFeedback && (
            <button className="btn btn-warning" onClick={() => openStatusModal('feedback')}>
              反馈
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '1px solid #f0f0f0' }}>
          {tabs.map((tab) => (
            <button
              key={tab.key}
              className="btn"
              style={{
                background: activeTab === tab.key ? '#1890ff' : 'transparent',
                color: activeTab === tab.key ? '#fff' : '#666',
                border: 'none',
                borderRadius: 0,
                borderBottom: activeTab === tab.key ? '2px solid #1890ff' : '2px solid transparent',
                marginBottom: '-1px',
              }}
              onClick={() => setActiveTab(tab.key as any)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'basic' && (
          <div>
            <div className="detail-section">
              <h4>基本信息</h4>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="label">订单号：</span>
                  <span className="value">{order.order_no}</span>
                </div>
                <div className="detail-item">
                  <span className="label">标题：</span>
                  <span className="value">{order.title}</span>
                </div>
                <div className="detail-item">
                  <span className="label">客户：</span>
                  <span className="value">{order.customer_name}</span>
                </div>
                <div className="detail-item">
                  <span className="label">偏差金额：</span>
                  <span className="value">¥{order.deviation_amount.toLocaleString()}</span>
                </div>
                <div className="detail-item">
                  <span className="label">偏差率：</span>
                  <span className="value">{(order.deviation_rate * 100).toFixed(2)}%</span>
                </div>
                <div className="detail-item">
                  <span className="label">记录类型：</span>
                  <span className="value">{renderTag(order.record_type, RECORD_TYPE_COLORS)}</span>
                </div>
                <div className="detail-item">
                  <span className="label">状态：</span>
                  <span className="value">{renderTag(order.status, STATUS_COLORS)}</span>
                </div>
                <div className="detail-item">
                  <span className="label">预警等级：</span>
                  <span className="value">{renderTag(order.warning_level, WARNING_LEVEL_COLORS)}</span>
                </div>
                <div className="detail-item">
                  <span className="label">责任人：</span>
                  <span className="value">{order.responsible_name}</span>
                </div>
                <div className="detail-item">
                  <span className="label">截止时间：</span>
                  <span className="value">{order.due_date}</span>
                </div>
                {order.batch_id && (
                  <div className="detail-item">
                    <span className="label">关联批次：</span>
                    <span className="value">
                      <a href="javascript:void(0)" onClick={() => navigate(`/batch/${order.batch_id}`)} style={{ color: '#1890ff' }}>
                        查看批次详情 →
                      </a>
                    </span>
                  </div>
                )}
                <div className="detail-item">
                  <span className="label">创建时间：</span>
                  <span className="value">{order.created_at}</span>
                </div>
                <div className="detail-item">
                  <span className="label">更新时间：</span>
                  <span className="value">{order.updated_at}</span>
                </div>
              </div>
            </div>

            {order.processing_opinion && (
              <div className="detail-section">
                <h4>处理意见</h4>
                <div style={{ background: '#f5f5f5', padding: '12px', borderRadius: '4px' }}>
                  {order.processing_opinion}
                </div>
              </div>
            )}

            {order.audit_remark && (
              <div className="detail-section">
                <h4>审核备注</h4>
                <div style={{ background: '#f5f5f5', padding: '12px', borderRadius: '4px' }}>
                  {order.audit_remark}
                </div>
              </div>
            )}

            {order.failure_reason && (
              <div className="detail-section">
                <h4>失败原因</h4>
                <div className="alert alert-danger">
                  <strong>失败原因：</strong>
                  {order.failure_reason}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'attachments' && (
          <div className="detail-section">
            <h4>附件列表</h4>
            {attachments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                暂无附件
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="evidence-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => window.open(attachment.file_url, '_blank')}
                  >
                    <div className="info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '24px' }}>{getFileIcon(attachment.file_type)}</span>
                        <div>
                          <div className="title">{attachment.file_name}</div>
                          <div className="desc">
                            {formatFileSize(attachment.file_size)} · 上传于 {attachment.uploaded_at}
                          </div>
                        </div>
                      </div>
                    </div>
                    <a href={attachment.file_url} target="_blank" rel="noopener noreferrer">
                      下载
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'trajectory' && (
          <div className="detail-section">
            <h4>处理轨迹</h4>
            {trajectories.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                暂无处理轨迹
              </div>
            ) : (
              <div className="timeline">
                {trajectories.map((trajectory) => (
                  <div key={trajectory.id} className="timeline-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <strong>{trajectory.operator_name}</strong>
                      <span style={{ color: '#999', fontSize: '13px' }}>{trajectory.operated_at}</span>
                    </div>
                    <div style={{ color: '#666', marginBottom: '4px' }}>
                      {trajectory.from_status && (
                        <>
                          {renderTag(trajectory.from_status, STATUS_COLORS)}
                          <span style={{ margin: '0 8px' }}>→</span>
                        </>
                      )}
                      {renderTag(trajectory.to_status, STATUS_COLORS)}
                    </div>
                    {trajectory.remark && (
                      <div style={{ color: '#666', fontSize: '14px' }}>
                        备注：{trajectory.remark}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'evidence' && (
          <div>
            {evidenceLoadError && (
              <div className="alert alert-danger" style={{ marginBottom: '16px' }}>
                ⚠️ {evidenceLoadError}
              </div>
            )}
            {evidenceLoading ? (
              <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
            ) : (
              <>
                <div className="detail-section">
                  <h4>预警记录</h4>
                  {warnings.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px', color: '#999' }}>
                      <div style={{ fontSize: '24px', marginBottom: '6px' }}>📭</div>
                      当前订单暂无预警记录
                      <div style={{ fontSize: '12px', color: '#bbb', marginTop: '4px' }}>
                        如确认应存在预警，请联系风控经理核查
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '12px' }}>
                      {warnings.map((warning) => (
                        <div key={warning.id} className="evidence-card">
                          <div className="info">
                            <div className="title">
                              {warning.warning_type}
                              {renderTag(warning.level, WARNING_LEVEL_COLORS)}
                            </div>
                            <div className="desc">{warning.content}</div>
                            <div className="desc" style={{ marginTop: '4px' }}>
                              创建时间：{warning.created_at}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
                            <button
                              className="btn btn-default"
                              style={{ fontSize: '12px', padding: '4px 10px' }}
                              onClick={() => viewEvidenceDetail('warning', warning.id)}
                            >
                              查看详情
                            </button>
                            {warning.evidence_url && (
                              <a href={warning.evidence_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px' }}>
                                查看证据
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="detail-section">
                  <h4>复盘记录</h4>
                  {reviews.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px', color: '#999' }}>
                      <div style={{ fontSize: '24px', marginBottom: '6px' }}>📭</div>
                      当前订单暂无复盘记录
                      <div style={{ fontSize: '12px', color: '#bbb', marginTop: '4px' }}>
                        如确认应存在复盘，请联系风控经理核查
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '12px' }}>
                      {reviews.map((review) => (
                        <div key={review.id} className="evidence-card">
                          <div className="info">
                            <div className="title">{review.review_month} 复盘</div>
                            <div className="desc">
                              实际用量：{review.actual_usage} · 预测用量：{review.forecast_usage} · 偏差：{review.deviation}
                            </div>
                            <div className="desc" style={{ marginTop: '4px' }}>
                              分析：{review.analysis}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
                            <button
                              className="btn btn-default"
                              style={{ fontSize: '12px', padding: '4px 10px' }}
                              onClick={() => viewEvidenceDetail('review', review.id)}
                            >
                              查看详情
                            </button>
                            {review.evidence_url && (
                              <a href={review.evidence_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px' }}>
                                查看证据
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="detail-section">
                  <h4>补偿确认</h4>
                  {compensations.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px', color: '#999' }}>
                      <div style={{ fontSize: '24px', marginBottom: '6px' }}>📭</div>
                      当前订单暂无补偿确认
                      <div style={{ fontSize: '12px', color: '#bbb', marginTop: '4px' }}>
                        如确认应存在补偿记录，请联系风控经理核查
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '12px' }}>
                      {compensations.map((compensation) => (
                        <div key={compensation.id} className="evidence-card">
                          <div className="info">
                            <div className="title">
                              补偿金额：¥{compensation.compensation_amount.toLocaleString()}
                              <span className="tag" style={{ marginLeft: '8px', background: compensation.confirmation_status === '已确认' ? '#52c41a' : '#faad14', color: '#fff' }}>
                                {compensation.confirmation_status}
                              </span>
                            </div>
                            <div className="desc">
                              客户：{compensation.customer_name}
                              {compensation.confirmed_at && ` · 确认时间：${compensation.confirmed_at}`}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
                            <button
                              className="btn btn-default"
                              style={{ fontSize: '12px', padding: '4px 10px' }}
                              onClick={() => viewEvidenceDetail('compensation', compensation.id)}
                            >
                              查看详情
                            </button>
                            {compensation.evidence_url && (
                              <a href={compensation.evidence_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px' }}>
                                查看证据
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {showEvidenceModal && (
        <div className="modal-overlay" onClick={() => setShowEvidenceModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>{getEvidenceTitle()}</h3>
              <button className="close-btn" onClick={() => setShowEvidenceModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              {evidenceDetailLoading ? (
                <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
              ) : evidenceDetailError ? (
                <div style={{ textAlign: 'center', padding: '40px' }}>
                  <div style={{ fontSize: '36px', marginBottom: '12px' }}>⚠️</div>
                  <p style={{ color: '#ff4d4f', margin: 0 }}>{evidenceDetailError}</p>
                </div>
              ) : evidenceDetail ? (
                <div>
                  {evidenceType === 'warning' && (
                    <>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">预警类型：</span>
                        <span className="value">{evidenceDetail.warning_type}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">预警等级：</span>
                        <span className="value">{renderTag(evidenceDetail.level, WARNING_LEVEL_COLORS)}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">关联订单：</span>
                        <span className="value">{evidenceDetail.order_id || '无'}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">预警内容：</span>
                        <div style={{ flex: 1, background: '#f5f5f5', padding: '10px', borderRadius: '4px' }}>
                          {evidenceDetail.content}
                        </div>
                      </div>
                      {evidenceDetail.evidence_url && (
                        <div className="detail-item">
                          <span className="label">证据链接：</span>
                          <span className="value">
                            <a href={evidenceDetail.evidence_url} target="_blank" rel="noopener noreferrer" style={{ color: '#1890ff' }}>
                              查看证据 →
                            </a>
                          </span>
                        </div>
                      )}
                      <div className="detail-item" style={{ marginTop: '12px' }}>
                        <span className="label">创建时间：</span>
                        <span className="value">{evidenceDetail.created_at}</span>
                      </div>
                    </>
                  )}

                  {evidenceType === 'review' && (
                    <>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">客户名称：</span>
                        <span className="value">{evidenceDetail.customer_name}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">复盘月份：</span>
                        <span className="value">{evidenceDetail.review_month}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">实际用电量：</span>
                        <span className="value">{evidenceDetail.actual_usage} kWh</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">预测用电量：</span>
                        <span className="value">{evidenceDetail.forecast_usage} kWh</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">偏差量：</span>
                        <span className="value" style={{ color: evidenceDetail.deviation > 0 ? '#ff4d4f' : '#52c41a' }}>
                          {evidenceDetail.deviation > 0 ? '+' : ''}{evidenceDetail.deviation} kWh
                        </span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">分析内容：</span>
                        <div style={{ flex: 1, background: '#f5f5f5', padding: '10px', borderRadius: '4px' }}>
                          {evidenceDetail.analysis}
                        </div>
                      </div>
                      {evidenceDetail.evidence_url && (
                        <div className="detail-item">
                          <span className="label">证据链接：</span>
                          <span className="value">
                            <a href={evidenceDetail.evidence_url} target="_blank" rel="noopener noreferrer" style={{ color: '#1890ff' }}>
                              查看证据 →
                            </a>
                          </span>
                        </div>
                      )}
                      <div className="detail-item" style={{ marginTop: '12px' }}>
                        <span className="label">创建时间：</span>
                        <span className="value">{evidenceDetail.created_at}</span>
                      </div>
                    </>
                  )}

                  {evidenceType === 'compensation' && (
                    <>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">客户名称：</span>
                        <span className="value">{evidenceDetail.customer_name}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">补偿金额：</span>
                        <span className="value">¥{evidenceDetail.compensation_amount.toLocaleString()}</span>
                      </div>
                      <div className="detail-item" style={{ marginBottom: '12px' }}>
                        <span className="label">确认状态：</span>
                        <span className="value">
                          <span className="tag" style={{
                            background: evidenceDetail.confirmation_status === '已确认' ? '#52c41a' : '#faad14',
                            color: '#fff'
                          }}>
                            {evidenceDetail.confirmation_status}
                          </span>
                        </span>
                      </div>
                      {evidenceDetail.evidence_url && (
                        <div className="detail-item" style={{ marginBottom: '12px' }}>
                          <span className="label">证据链接：</span>
                          <span className="value">
                            <a href={evidenceDetail.evidence_url} target="_blank" rel="noopener noreferrer" style={{ color: '#1890ff' }}>
                              查看证据 →
                            </a>
                          </span>
                        </div>
                      )}
                      {evidenceDetail.confirmed_at && (
                        <div className="detail-item" style={{ marginBottom: '12px' }}>
                          <span className="label">确认时间：</span>
                          <span className="value">{evidenceDetail.confirmed_at}</span>
                        </div>
                      )}
                      <div className="detail-item">
                        <span className="label">创建时间：</span>
                        <span className="value">{evidenceDetail.created_at}</span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>暂无数据</div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowEvidenceModal(false)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {showStatusModal && (
        <div className="modal-overlay" onClick={() => setShowStatusModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {statusAction === 'accept' && '接单'}
                {statusAction === 'approve' && '验收通过'}
                {statusAction === 'feedback' && '反馈'}
              </h3>
              <button className="close-btn" onClick={() => setShowStatusModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>当前订单：</label>
                <div style={{ padding: '8px 12px', background: '#f5f5f5', borderRadius: '4px' }}>
                  {order.order_no} - {order.title}
                </div>
              </div>
              <div className="form-group">
                <label>当前状态：</label>
                <div>{renderTag(order.status, STATUS_COLORS)}</div>
              </div>
              <div className="form-group">
                <label>目标状态：</label>
                <div>{renderTag(getTargetStatus(statusAction), STATUS_COLORS)}</div>
              </div>

              {statusAction === 'feedback' && (
                <>
                  <div className="form-group">
                    <label>处理意见 <span style={{ color: '#ff4d4f' }}>*</span></label>
                    <textarea
                      rows={3}
                      value={statusForm.processing_opinion}
                      onChange={(e) => setStatusForm((prev) => ({ ...prev, processing_opinion: e.target.value }))}
                      placeholder="请输入处理意见"
                    />
                    {statusErrors.processing_opinion && (
                      <div className="error-text">{statusErrors.processing_opinion}</div>
                    )}
                  </div>
                  <div className="form-group">
                    <label>失败原因 <span style={{ color: '#ff4d4f' }}>*</span></label>
                    <textarea
                      rows={3}
                      value={statusForm.failure_reason}
                      onChange={(e) => setStatusForm((prev) => ({ ...prev, failure_reason: e.target.value }))}
                      placeholder="请输入失败原因"
                    />
                    {statusErrors.failure_reason && (
                      <div className="error-text">{statusErrors.failure_reason}</div>
                    )}
                  </div>
                </>
              )}

              {statusAction === 'approve' && (
                <div className="form-group">
                  <label>审核备注</label>
                  <textarea
                    rows={3}
                    value={statusForm.audit_remark}
                    onChange={(e) => setStatusForm((prev) => ({ ...prev, audit_remark: e.target.value }))}
                    placeholder="请输入审核备注（可选）"
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowStatusModal(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleStatusSubmit}
                disabled={statusLoading}
              >
                {statusLoading ? '提交中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderDetail;

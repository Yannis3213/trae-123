import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  appointmentAPI, attachmentAPI, auditAPI, exceptionAPI, authAPI
} from '../api';
import { showToast } from '../components/Toast';
import Modal from '../components/Modal';
import StageTimeline from '../components/StageTimeline';
import {
  STAGE_OPTIONS, UPLOAD_TYPE_OPTIONS, DEAL_RESULT_OPTIONS,
  CUSTOMER_CONFIRM_OPTIONS, EXCEPTION_TYPE_OPTIONS, RESOLVE_STATUS_OPTIONS,
  QUEUE_ROLE_OPTIONS, QUEUE_ROLE_NAMES,
  canCorrectAppointment, canAssignAppointment, canAdvanceStage,
  canConfirmCustomer, canConfirmDeal, canArchive, canReject,
  canUploadAttachment, canDeleteAttachment, canAddAuditNote,
  canDeleteAuditNote, canAddException, canEditException,
  getStatusColor, getStageColor, getWarningColor, getUserRoleName
} from '../utils/constants';
import dayjs from 'dayjs';

const STAGES = ['看车预约', '客户确认', '成交跟进'];

export default function AppointmentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('basic');
  const [users, setUsers] = useState([]);

  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showDealModal, setShowDealModal] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showExceptionModal, setShowExceptionModal] = useState(false);

  const [formData, setFormData] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadType, setUploadType] = useState('');
  const [uploadStage, setUploadStage] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    loadData();
    authAPI.getUsers().then(res => setUsers(res.data.users)).catch(console.error);
  }, [id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await appointmentAPI.getDetail(id);
      setData(res.data);
    } catch (e) {
      showToast('加载失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile || !uploadType || !uploadStage) {
      showToast('请选择文件、上传类型和阶段', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('appointment_id', id);
      formData.append('upload_type', uploadType);
      formData.append('stage', uploadStage);
      formData.append('description', uploadDesc);
      await attachmentAPI.upload(formData);
      showToast('上传成功', 'success');
      setShowUploadModal(false);
      setSelectedFile(null);
      setUploadType('');
      setUploadStage('');
      setUploadDesc('');
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '上传失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAttachment = async (attId) => {
    if (!confirm('确定要删除该附件吗？')) return;
    try {
      await attachmentAPI.delete(attId);
      showToast('删除成功', 'success');
      loadData();
    } catch (e) {
      showToast('删除失败', 'error');
    }
  };

  const handleCorrect = async () => {
    setSubmitting(true);
    try {
      const updateData = {};
      Object.keys(formData).forEach(key => {
        if (formData[key] !== '' && formData[key] !== undefined) {
          updateData[key] = formData[key];
        }
      });
      if (updateData.viewing_date) {
        updateData.viewing_date = new Date(updateData.viewing_date).toISOString();
      }
      if (updateData.due_date) {
        updateData.due_date = new Date(updateData.due_date).toISOString();
      }
      await appointmentAPI.correct(id, updateData);
      showToast('补正成功', 'success');
      setShowCorrectModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '补正失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssign = async () => {
    setSubmitting(true);
    try {
      await appointmentAPI.assign(id, formData);
      showToast('派发成功', 'success');
      setShowAssignModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '派发失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceStage = async () => {
    setSubmitting(true);
    try {
      await appointmentAPI.advanceStage(id, formData);
      showToast('阶段推进成功', 'success');
      setShowAdvanceModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '推进失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCustomer = async () => {
    setSubmitting(true);
    try {
      await appointmentAPI.confirmCustomer(id, formData);
      showToast('客户确认成功', 'success');
      setShowConfirmModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '确认失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeal = async () => {
    setSubmitting(true);
    try {
      await appointmentAPI.confirmDeal(id, formData);
      showToast('成交跟进确认成功', 'success');
      setShowDealModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '确认失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    setSubmitting(true);
    try {
      await appointmentAPI.archive(id, formData);
      showToast('归档成功', 'success');
      setShowArchiveModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '归档失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    setSubmitting(true);
    try {
      await appointmentAPI.reject(id, formData);
      showToast('已退回', 'warning');
      setShowRejectModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '操作失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddAudit = async () => {
    setSubmitting(true);
    try {
      await auditAPI.create(formData);
      showToast('备注添加成功', 'success');
      setShowAuditModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast('添加失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddException = async () => {
    setSubmitting(true);
    try {
      await exceptionAPI.create({ ...formData, appointment_id: parseInt(id) });
      showToast('异常已记录', 'warning');
      setShowExceptionModal(false);
      setFormData({});
      loadData();
    } catch (e) {
      showToast('记录失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveException = async (excId, status) => {
    try {
      await exceptionAPI.update(excId, { resolve_status: status });
      showToast('状态已更新', 'success');
      loadData();
    } catch (e) {
      showToast('更新失败', 'error');
    }
  };

  const handleDeleteAudit = async (auditId) => {
    if (!confirm('确定要删除该备注吗？')) return;
    try {
      await auditAPI.delete(auditId);
      showToast('删除成功', 'success');
      loadData();
    } catch (e) {
      showToast('删除失败', 'error');
    }
  };

  if (loading || !data) return <div style={{ padding: '48px', textAlign: 'center' }}>加载中...</div>;

  const { appointment, attachments, records, audits, exceptions, timeouts } = data;
  const currentStageIdx = STAGES.indexOf(appointment.stage);
  const nextStages = STAGES.slice(currentStageIdx + 1);

  const formatPrice = (price) => price ? `¥${price.toLocaleString()}` : '-';

  const tabItems = [
    { key: 'basic', label: '基本信息' },
    { key: 'stages', label: '三段流程' },
    { key: 'attachments', label: `附件证据 (${attachments.length})` },
    { key: 'records', label: `处理记录 (${records.length})` },
    { key: 'audit', label: `审计备注 (${audits.length})` },
    { key: 'exception', label: `异常原因 (${exceptions.length})` },
    { key: 'timeout', label: `节点超时 (${timeouts.length})` },
  ];

  const stageAttachments = (stage) => attachments.filter(a => a.stage === stage);

  return (
    <div>
      <div className="breadcrumb">
        <span onClick={() => navigate('/appointments')} className="row-link">预约单列表</span>
        <span>/</span>
        <span>预约单详情</span>
      </div>

      <div className="page-header">
        <h2 className="page-title">
          {appointment.appointment_no}
          <span className="badge badge-status" style={{ marginLeft: 12, background: getStatusColor(appointment.status) + '20', color: getStatusColor(appointment.status) }}>
            {appointment.status}
          </span>
          <span className={`badge badge-warning-${appointment.warning_level === '正常' ? 'normal' : appointment.warning_level === '临期' ? 'approaching' : 'overdue'}`} style={{ marginLeft: 8 }}>
            {appointment.warning_level}
          </span>
        </h2>
        <div className="btn-group">
          {canCorrectAppointment(user, appointment) && (
            <button className="warning" onClick={() => { setFormData({}); setShowCorrectModal(true); }}>✏️ 补正</button>
          )}
          {canAssignAppointment(user, appointment) && (
            <button className="primary" onClick={() => { setFormData({ queue_role: 'car_consultant', handler_id: '', remark: '' }); setShowAssignModal(true); }}>📤 派发</button>
          )}
          {canAdvanceStage(user, appointment) && (
            <button className="primary" onClick={() => { setFormData({ next_stage: nextStages[0] || '', handler_id: '', remark: '' }); setShowAdvanceModal(true); }}>
              ➡️ 推进阶段
            </button>
          )}
          {canConfirmCustomer(user, appointment) && (
            <button className="primary" onClick={() => { setFormData({ confirm_status: '已确认', remark: '' }); setShowConfirmModal(true); }}>
              ✅ 客户确认
            </button>
          )}
          {canConfirmDeal(user, appointment) && (
            <button className="success" onClick={() => { setFormData({ deal_result: '已成交', followup_status: '已完成', remark: '' }); setShowDealModal(true); }}>
              💰 成交确认
            </button>
          )}
          {canReject(user, appointment) && (
            <button className="danger" onClick={() => { setFormData({ reject_reason: '', remark: '' }); setShowRejectModal(true); }}>
              ❌ 退回
            </button>
          )}
          {canArchive(user, appointment) && (
            <button className="success" onClick={() => { setFormData({ remark: '' }); setShowArchiveModal(true); }}>
              📦 复核归档
            </button>
          )}
          <button className="default" onClick={() => navigate('/appointments')}>← 返回</button>
        </div>
      </div>

      <div className="card">
        <StageTimeline currentStage={appointment.stage} />
      </div>

      <div className="card">
        <div className="tabs">
          {tabItems.map(tab => (
            <div
              key={tab.key}
              className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </div>
          ))}
        </div>

        {activeTab === 'basic' && (
          <div>
            <div className="section-title">客户信息</div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">客户姓名：</span>
                <span className="detail-value">{appointment.customer_name}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">联系电话：</span>
                <span className="detail-value">{appointment.customer_phone}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">意向车型：</span>
                <span className="detail-value">{appointment.car_model}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">VIN码：</span>
                <span className="detail-value">{appointment.car_vin || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">车辆报价：</span>
                <span className="detail-value">{formatPrice(appointment.car_price)}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">看车日期：</span>
                <span className="detail-value">{dayjs(appointment.viewing_date).format('YYYY-MM-DD HH:mm')}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">看车地点：</span>
                <span className="detail-value">{appointment.viewing_location}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">处理到期日：</span>
                <span className="detail-value" style={{ color: getWarningColor(appointment.warning_level) }}>
                  {dayjs(appointment.due_date).format('YYYY-MM-DD')}
                </span>
              </div>
            </div>

            <div className="section-title" style={{ marginTop: 24 }}>处理信息</div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">当前状态：</span>
                <span className="badge badge-status">{appointment.status}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">当前阶段：</span>
                <span className="badge badge-stage">{appointment.stage}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">处理队列：</span>
                <span className="badge badge-queue">{appointment.queue_owner_role ? QUEUE_ROLE_NAMES[appointment.queue_owner_role] : '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">预警级别：</span>
                <span className={`badge badge-warning-${appointment.warning_level === '正常' ? 'normal' : appointment.warning_level === '临期' ? 'approaching' : 'overdue'}`}>
                  {appointment.warning_level}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">登记员：</span>
                <span className="detail-value">{appointment.registrar_name || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">审核主管：</span>
                <span className="detail-value">{appointment.auditor_name || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">当前处理人：</span>
                <span className="detail-value">{appointment.handler_name || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">复核人：</span>
                <span className="detail-value">{appointment.reviewer_name || '-'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">客户确认状态：</span>
                <span className="detail-value">{appointment.customer_confirm_status}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">成交跟进状态：</span>
                <span className="detail-value">{appointment.deal_followup_status}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">成交结果：</span>
                <span className="detail-value" style={{ color: appointment.deal_result === '已成交' ? '#52c41a' : '#8c8c8c' }}>
                  {appointment.deal_result || '-'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">创建时间：</span>
                <span className="detail-value">{dayjs(appointment.created_at).format('YYYY-MM-DD HH:mm:ss')}</span>
              </div>
            </div>

            {appointment.overdue_reason && (
              <div className="exception-item" style={{ marginTop: 16 }}>
                <span className="exception-type">逾期原因</span>
                <div className="exception-content">{appointment.overdue_reason}</div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'stages' && (
          <div>
            {STAGES.map((stage, idx) => {
              const stageApts = stageAttachments(stage);
              const isActive = idx === currentStageIdx;
              const isCompleted = idx < currentStageIdx;
              return (
                <div key={stage} className="card" style={{ border: isActive ? '2px solid #1677ff' : '1px solid #e8e8e8', opacity: isCompleted || isActive ? 1 : 0.5 }}>
                  <div className="card-header">
                    <div className="card-title" style={{ color: getStageColor(stage) }}>
                      {isCompleted && '✓ '}
                      {idx + 1}. {stage}
                      {isActive && <span className="badge badge-status" style={{ marginLeft: 8 }}>当前</span>}
                    </div>
                    {(isActive || isCompleted) && canUploadAttachment(user, appointment) && (
                      <button className="primary" style={{ padding: '4px 12px', fontSize: '12px' }} onClick={() => {
                        setUploadStage(stage);
                        setUploadType('');
                        setShowUploadModal(true);
                      }}>
                        📎 上传证据
                      </button>
                    )}
                  </div>

                  {stage === '看车预约' && (
                    <div className="detail-grid" style={{ marginBottom: 16 }}>
                      <div className="detail-item">
                        <span className="detail-label">看车日期：</span>
                        <span className="detail-value">{dayjs(appointment.viewing_date).format('YYYY-MM-DD HH:mm')}</span>
                      </div>
                      <div className="detail-item">
                        <span className="detail-label">看车地点：</span>
                        <span className="detail-value">{appointment.viewing_location}</span>
                      </div>
                    </div>
                  )}

                  {stage === '客户确认' && (
                    <div className="detail-grid" style={{ marginBottom: 16 }}>
                      <div className="detail-item">
                        <span className="detail-label">确认状态：</span>
                        <span className="badge" style={{
                          background: appointment.customer_confirm_status === '已确认' ? '#f6ffed' : '#fff1f0',
                          color: appointment.customer_confirm_status === '已确认' ? '#52c41a' : '#ff4d4f'
                        }}>{appointment.customer_confirm_status}</span>
                      </div>
                    </div>
                  )}

                  {stage === '成交跟进' && (
                    <div className="detail-grid" style={{ marginBottom: 16 }}>
                      <div className="detail-item">
                        <span className="detail-label">跟进状态：</span>
                        <span className="detail-value">{appointment.deal_followup_status}</span>
                      </div>
                      <div className="detail-item">
                        <span className="detail-label">成交结果：</span>
                        <span className="detail-value" style={{ color: appointment.deal_result === '已成交' ? '#52c41a' : '#8c8c8c' }}>
                          {appointment.deal_result || '-'}
                        </span>
                      </div>
                    </div>
                  )}

                  {stageApts.length > 0 ? (
                    <div className="attachment-list">
                      {stageApts.map(att => (
                        <div key={att.id} className="attachment-item">
                          <div className="attachment-info">
                            <div className="attachment-icon">
                              {att.file_type?.startsWith('image') ? '🖼️' : att.file_type === 'application/pdf' ? '📄' : '📎'}
                            </div>
                            <div>
                              <div className="attachment-name">{att.file_name}</div>
                              <div className="attachment-meta">
                                {att.upload_type} · 上传人：{att.uploader_name} · {dayjs(att.created_at).format('MM-DD HH:mm')}
                              </div>
                            </div>
                          </div>
                          <div className="btn-group">
                            <button className="default" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => window.open(att.file_path, '_blank')}>查看</button>
                            {canDeleteAttachment(user, att, appointment) && (
                              <button className="danger" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => handleDeleteAttachment(att.id)}>删除</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state" style={{ padding: '24px' }}>暂无附件证据</div>
                  )}
                </div>
              );
            })}

            <div className="btn-group" style={{ marginTop: 16, justifyContent: 'center' }}>
              {canAddException(user, appointment) && (
                <button className="default" onClick={() => { setFormData({}); setShowExceptionModal(true); }}>
                  ⚠️ 记录异常
                </button>
              )}
              {canAddAuditNote(user, appointment) && (
                <button className="default" onClick={() => { setFormData({ note_type: 'info' }); setShowAuditModal(true); }}>
                  📝 添加备注
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'attachments' && (
          <div>
            <div className="btn-group" style={{ marginBottom: 16 }}>
              {canUploadAttachment(user, appointment) && (
                <button className="primary" onClick={() => { setUploadStage(appointment.stage); setUploadType(''); setShowUploadModal(true); }}>
                  📎 上传附件
                </button>
              )}
            </div>
            {attachments.length === 0 ? (
              <div className="empty-state">暂无附件</div>
            ) : (
              <div className="attachment-list">
                {attachments.map(att => (
                  <div key={att.id} className="attachment-item">
                    <div className="attachment-info">
                      <div className="attachment-icon">
                        {att.file_type?.startsWith('image') ? '🖼️' : att.file_type === 'application/pdf' ? '📄' : '📎'}
                      </div>
                      <div>
                        <div className="attachment-name">{att.file_name}</div>
                        <div className="attachment-meta">
                          <span className="badge badge-stage" style={{ marginRight: 8 }}>{att.stage}</span>
                          {att.upload_type} · 上传人：{att.uploader_name} · {dayjs(att.created_at).format('YYYY-MM-DD HH:mm')}
                          {att.description && <><br />备注：{att.description}</>}
                        </div>
                      </div>
                    </div>
                    <div className="btn-group">
                      <button className="default" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => window.open(att.file_path, '_blank')}>查看</button>
                      {canDeleteAttachment(user, att, appointment) && (
                        <button className="danger" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => handleDeleteAttachment(att.id)}>删除</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'records' && (
          <div>
            {records.length === 0 ? (
              <div className="empty-state">暂无处理记录</div>
            ) : (
              <ul className="timeline-list">
                {records.map(record => (
                  <li key={record.id} className="timeline-item">
                    <div className="timeline-time">{dayjs(record.created_at).format('YYYY-MM-DD HH:mm:ss')}</div>
                    <div className="timeline-action">
                      {record.action}
                      {record.from_status && record.to_status && (
                        <span style={{ color: '#8c8c8c', fontSize: 12, marginLeft: 8 }}>
                          [{record.from_status} → {record.to_status}]
                        </span>
                      )}
                      {record.from_stage && record.to_stage && record.from_stage !== record.to_stage && (
                        <span style={{ color: '#722ed1', fontSize: 12, marginLeft: 8 }}>
                          [{record.from_stage} → {record.to_stage}]
                        </span>
                      )}
                    </div>
                    <div className="timeline-operator">
                      操作人：{record.operator_name} ({record.operator_role})
                    </div>
                    {record.remark && <div className="timeline-remark">{record.remark}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div>
            <div className="btn-group" style={{ marginBottom: 16 }}>
              {canAddAuditNote(user, appointment) && (
                <button className="primary" onClick={() => { setFormData({ note_type: 'info' }); setShowAuditModal(true); }}>
                  📝 添加备注
                </button>
              )}
            </div>
            {audits.length === 0 ? (
              <div className="empty-state">暂无审计备注</div>
            ) : (
              audits.map(audit => (
                <div key={audit.id} className={`audit-note ${audit.note_type}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <strong>{audit.creator_name}</strong>
                    <span style={{ fontSize: 11, color: '#8c8c8c' }}>{dayjs(audit.created_at).format('YYYY-MM-DD HH:mm')}</span>
                  </div>
                  <div style={{ fontSize: 13 }}>{audit.note_content}</div>
                  {canDeleteAuditNote(user, audit, appointment) && (
                    <button className="danger" style={{ padding: '2px 8px', fontSize: '11px', marginTop: 8 }} onClick={() => handleDeleteAudit(audit.id)}>
                      删除
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'exception' && (
          <div>
            <div className="btn-group" style={{ marginBottom: 16 }}>
              {canAddException(user, appointment) && (
                <button className="primary" onClick={() => { setFormData({}); setShowExceptionModal(true); }}>
                  ⚠️ 记录异常
                </button>
              )}
            </div>
            {exceptions.length === 0 ? (
              <div className="empty-state">暂无异常记录</div>
            ) : (
              exceptions.map(exc => (
                <div key={exc.id} className="exception-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span className="exception-type">{exc.reason_type}</span>
                    <span className={`badge badge-${exc.resolve_status === '已解决' ? 'warning-normal' : exc.resolve_status === '处理中' ? 'warning-approaching' : 'warning-overdue'}`}>
                      {exc.resolve_status}
                    </span>
                  </div>
                  <div className="exception-content">{exc.reason_content}</div>
                  <div className="exception-meta">
                    报告人：{exc.reporter_name} · 处理人：{exc.handler_name || '未分配'} · {dayjs(exc.created_at).format('YYYY-MM-DD HH:mm')}
                  </div>
                  {exc.resolve_status !== '已解决' && canEditException(user, exc, appointment) && (
                    <div className="btn-group" style={{ marginTop: 8 }}>
                      <button className="success" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => handleResolveException(exc.id, '已解决')}>
                        标记已解决
                      </button>
                      <button className="warning" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => handleResolveException(exc.id, '处理中')}>
                        标记处理中
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'timeout' && (
          <div>
            {timeouts.length === 0 ? (
              <div className="empty-state">暂无节点超时记录</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>阶段</th>
                    <th>期望时间</th>
                    <th>实际时间</th>
                    <th>责任人</th>
                    <th>是否超时</th>
                    <th>超时时长</th>
                    <th>记录时间</th>
                  </tr>
                </thead>
                <tbody>
                  {timeouts.map(nt => (
                    <tr key={nt.id}>
                      <td><span className="badge badge-stage">{nt.stage}</span></td>
                      <td>{dayjs(nt.expected_time).format('YYYY-MM-DD HH:mm')}</td>
                      <td>{nt.actual_time ? dayjs(nt.actual_time).format('YYYY-MM-DD HH:mm') : '-'}</td>
                      <td>{nt.responsible_name}</td>
                      <td>
                        <span className={`badge ${nt.is_timeout ? 'badge-warning-overdue' : 'badge-warning-normal'}`}>
                          {nt.is_timeout ? '已超时' : '正常'}
                        </span>
                      </td>
                      <td>{nt.timeout_hours ? `${nt.timeout_hours} 小时` : '-'}</td>
                      <td>{dayjs(nt.created_at).format('YYYY-MM-DD HH:mm')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* 补正 Modal */}
      {showCorrectModal && (
        <Modal
          title="补正预约单"
          onClose={() => setShowCorrectModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowCorrectModal(false)}>取消</button>
              <button className="primary" onClick={handleCorrect} disabled={submitting}>
                {submitting ? '提交中...' : '确认补正'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>客户姓名</label>
              <input type="text" value={formData.customer_name || appointment.customer_name} onChange={e => setFormData({ ...formData, customer_name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>联系电话</label>
              <input type="tel" value={formData.customer_phone || appointment.customer_phone} onChange={e => setFormData({ ...formData, customer_phone: e.target.value })} />
            </div>
            <div className="form-group">
              <label>意向车型</label>
              <input type="text" value={formData.car_model || appointment.car_model} onChange={e => setFormData({ ...formData, car_model: e.target.value })} />
            </div>
            <div className="form-group">
              <label>看车日期时间</label>
              <input type="datetime-local" value={formData.viewing_date || dayjs(appointment.viewing_date).format('YYYY-MM-DDTHH:mm')} onChange={e => setFormData({ ...formData, viewing_date: e.target.value })} />
            </div>
            <div className="form-group">
              <label>看车地点</label>
              <input type="text" value={formData.viewing_location || appointment.viewing_location} onChange={e => setFormData({ ...formData, viewing_location: e.target.value })} />
            </div>
            <div className="form-group">
              <label>处理到期日</label>
              <input type="date" value={formData.due_date || dayjs(appointment.due_date).format('YYYY-MM-DD')} onChange={e => setFormData({ ...formData, due_date: e.target.value })} />
            </div>
            <div className="form-group">
              <label>补正备注</label>
              <textarea rows={3} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入补正说明" />
            </div>
          </div>
        </Modal>
      )}

      {/* 派发 Modal */}
      {showAssignModal && (
        <Modal
          title="派发预约单"
          onClose={() => setShowAssignModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowAssignModal(false)}>取消</button>
              <button className="primary" onClick={handleAssign} disabled={submitting}>
                {submitting ? '提交中...' : '确认派发'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>派发队列</label>
              <select value={formData.queue_role} onChange={e => setFormData({ ...formData, queue_role: e.target.value, handler_id: '' })}>
                {QUEUE_ROLE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>指定处理人（可选）</label>
              <select value={formData.handler_id || ''} onChange={e => setFormData({ ...formData, handler_id: e.target.value })}>
                <option value="">自动分配</option>
                {users.filter(u => u.queue_role === formData.queue_role).map(u => (
                  <option key={u.id} value={u.id}>{u.name} - {QUEUE_ROLE_NAMES[u.queue_role]}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea rows={3} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入派发备注" />
            </div>
          </div>
        </Modal>
      )}

      {/* 推进阶段 Modal */}
      {showAdvanceModal && (
        <Modal
          title="推进阶段"
          onClose={() => setShowAdvanceModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowAdvanceModal(false)}>取消</button>
              <button className="primary" onClick={handleAdvanceStage} disabled={submitting}>
                {submitting ? '提交中...' : '确认推进'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <p style={{ fontSize: 13, color: '#595959' }}>
              当前阶段：<strong style={{ color: '#1677ff' }}>{appointment.stage}</strong>
            </p>
            <div className="form-group">
              <label>目标阶段</label>
              <select value={formData.next_stage} onChange={e => setFormData({ ...formData, next_stage: e.target.value })}>
                <option value="">请选择目标阶段</option>
                {nextStages.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>指定处理人（可选）</label>
              <select value={formData.handler_id || ''} onChange={e => setFormData({ ...formData, handler_id: e.target.value })}>
                <option value="">自动分配</option>
                {users.filter(u => {
                  if (formData.next_stage === '客户确认') return u.queue_role === 'appraiser';
                  if (formData.next_stage === '成交跟进') return u.queue_role === 'store_manager';
                  return false;
                }).map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea rows={3} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入推进备注" />
            </div>
          </div>
        </Modal>
      )}

      {/* 客户确认 Modal */}
      {showConfirmModal && (
        <Modal
          title="客户确认"
          onClose={() => setShowConfirmModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowConfirmModal(false)}>取消</button>
              <button className="primary" onClick={handleConfirmCustomer} disabled={submitting}>
                {submitting ? '提交中...' : '确认'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>确认状态</label>
              <select value={formData.confirm_status} onChange={e => setFormData({ ...formData, confirm_status: e.target.value })}>
                {CUSTOMER_CONFIRM_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>确认备注</label>
              <textarea rows={3} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入确认备注" />
            </div>
          </div>
        </Modal>
      )}

      {/* 成交确认 Modal */}
      {showDealModal && (
        <Modal
          title="成交跟进确认"
          onClose={() => setShowDealModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowDealModal(false)}>取消</button>
              <button className="primary" onClick={handleConfirmDeal} disabled={submitting}>
                {submitting ? '提交中...' : '确认'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>成交结果</label>
              <select value={formData.deal_result} onChange={e => setFormData({ ...formData, deal_result: e.target.value })}>
                {DEAL_RESULT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>跟进状态</label>
              <select value={formData.followup_status} onChange={e => setFormData({ ...formData, followup_status: e.target.value })}>
                <option value="进行中">进行中</option>
                <option value="已完成">已完成</option>
              </select>
            </div>
            <div className="form-group">
              <label>跟进备注</label>
              <textarea rows={3} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入跟进备注" />
            </div>
          </div>
        </Modal>
      )}

      {/* 复核归档 Modal */}
      {showArchiveModal && (
        <Modal
          title="复核归档"
          onClose={() => setShowArchiveModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowArchiveModal(false)}>取消</button>
              <button className="success" onClick={handleArchive} disabled={submitting}>
                {submitting ? '提交中...' : '确认归档'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <p style={{ fontSize: 13, color: '#52c41a' }}>
              归档后该预约单将标记为"已关闭"，所有操作将不可修改。
            </p>
            <div className="form-group">
              <label>复核备注</label>
              <textarea rows={3} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入复核意见" />
            </div>
          </div>
        </Modal>
      )}

      {/* 退回 Modal */}
      {showRejectModal && (
        <Modal
          title="复核退回"
          onClose={() => setShowRejectModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowRejectModal(false)}>取消</button>
              <button className="danger" onClick={handleReject} disabled={submitting}>
                {submitting ? '提交中...' : '确认退回'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <p style={{ fontSize: 13, color: '#ff4d4f' }}>
              退回后预约单将回到"看车预约"阶段，需要重新处理。
            </p>
            <div className="form-group">
              <label>退回原因 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <textarea rows={3} value={formData.reject_reason || ''} onChange={e => setFormData({ ...formData, reject_reason: e.target.value })} placeholder="请输入退回原因" required />
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea rows={2} value={formData.remark || ''} onChange={e => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入补充说明" />
            </div>
          </div>
        </Modal>
      )}

      {/* 上传附件 Modal */}
      {showUploadModal && (
        <Modal
          title="上传附件证据"
          onClose={() => { setShowUploadModal(false); setSelectedFile(null); }}
          footer={
            <>
              <button className="default" onClick={() => { setShowUploadModal(false); setSelectedFile(null); }}>取消</button>
              <button className="primary" onClick={handleUpload} disabled={submitting || !selectedFile}>
                {submitting ? '上传中...' : '确认上传'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>上传阶段</label>
              <select value={uploadStage} onChange={e => setUploadStage(e.target.value)}>
                {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>上传类型</label>
              <select value={uploadType} onChange={e => setUploadType(e.target.value)}>
                <option value="">请选择上传类型</option>
                {UPLOAD_TYPE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>文件描述</label>
              <input type="text" value={uploadDesc} onChange={e => setUploadDesc(e.target.value)} placeholder="请输入文件描述" />
            </div>
            <div className="form-group">
              <label>选择文件</label>
              <div
                className={`upload-area ${dragOver ? 'dragover' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => document.getElementById('fileInput')?.click()}
              >
                {selectedFile ? (
                  <div>
                    <div style={{ fontSize: 16, marginBottom: 4 }}>📎 {selectedFile.name}</div>
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>{(selectedFile.size / 1024).toFixed(2)} KB</div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 24, marginBottom: 8 }}>📁</div>
                    <div style={{ color: '#8c8c8c' }}>点击或拖拽文件到此处上传</div>
                    <div style={{ fontSize: 11, color: '#bfbfbf', marginTop: 4 }}>支持图片、PDF、Office文档，最大10MB</div>
                  </div>
                )}
                <input
                  id="fileInput"
                  type="file"
                  style={{ display: 'none' }}
                  onChange={handleFileSelect}
                  accept=".jpg,.jpeg,.png,.gif,.pdf,.doc,.docx,.xls,.xlsx"
                />
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* 添加备注 Modal */}
      {showAuditModal && (
        <Modal
          title="添加审计备注"
          onClose={() => setShowAuditModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowAuditModal(false)}>取消</button>
              <button className="primary" onClick={handleAddAudit} disabled={submitting}>
                {submitting ? '提交中...' : '确认添加'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>备注类型</label>
              <select value={formData.note_type} onChange={e => setFormData({ ...formData, note_type: e.target.value })}>
                <option value="info">📢 一般备注</option>
                <option value="warning">⚠️ 预警提醒</option>
                <option value="positive">✅ 正面评价</option>
                <option value="negative">❌ 负面提醒</option>
              </select>
            </div>
            <div className="form-group">
              <label>备注内容</label>
              <textarea
                rows={4}
                value={formData.note_content || ''}
                onChange={e => setFormData({ ...formData, note_content: e.target.value, appointment_id: parseInt(id) })}
                placeholder="请输入备注内容"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* 记录异常 Modal */}
      {showExceptionModal && (
        <Modal
          title="记录异常原因"
          onClose={() => setShowExceptionModal(false)}
          footer={
            <>
              <button className="default" onClick={() => setShowExceptionModal(false)}>取消</button>
              <button className="warning" onClick={handleAddException} disabled={submitting}>
                {submitting ? '提交中...' : '确认记录'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <div className="form-group">
              <label>异常类型</label>
              <select value={formData.reason_type || ''} onChange={e => setFormData({ ...formData, reason_type: e.target.value })}>
                <option value="">请选择异常类型</option>
                {EXCEPTION_TYPE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>异常内容</label>
              <textarea
                rows={4}
                value={formData.reason_content || ''}
                onChange={e => setFormData({ ...formData, reason_content: e.target.value })}
                placeholder="请详细描述异常情况"
              />
            </div>
            <div className="form-group">
              <label>处理人（可选）</label>
              <select value={formData.handler_id || ''} onChange={e => setFormData({ ...formData, handler_id: e.target.value })}>
                <option value="">未指定</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>{u.name} - {getUserRoleName(u)}</option>
                ))}
              </select>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from '@remix-run/react';
import Layout from '~/components/Layout';
import { useAuth } from '~/context/auth';
import { api } from '~/utils/api';
import {
  PowerGenerationAnalysis,
  WARNING_STATUS,
  WARNING_COLORS,
  NODE_NAMES,
  EVIDENCE_CATEGORIES,
  EvidenceCheck,
  ExceptionReason,
  ProcessingRecord,
  Attachment,
  AuditNote,
} from '~/types';

export default function AnalysisDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [analysis, setAnalysis] = useState<PowerGenerationAnalysis | null>(null);
  const [evidenceCheck, setEvidenceCheck] = useState<EvidenceCheck | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('basic');
  const [actionLoading, setActionLoading] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnOpinion, setReturnOpinion] = useState('');
  const [pendingReturnAction, setPendingReturnAction] = useState<string | null>(null);
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [selectedException, setSelectedException] = useState<ExceptionReason | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [newDeadlineDays, setNewDeadlineDays] = useState('5');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadCategory, setUploadCategory] = useState('operation_log');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [comment, setComment] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');

  const loadData = async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [detailRes, evidenceRes] = await Promise.all([
        api.getAnalysisDetail(parseInt(id)),
        api.checkEvidence(parseInt(id)),
      ]);
      setAnalysis((detailRes as any).analysis);
      setEvidenceCheck(evidenceRes as EvidenceCheck);
    } catch (err: any) {
      if (err.status === 401) {
        navigate('/');
      } else {
        setError(err.message || '加载数据失败');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser && id) {
      loadData();
    }
  }, [currentUser, id]);

  const handleAction = async (action: string) => {
    if (!analysis) return;
    setActionLoading(true);
    setError('');
    try {
      let result;
      const commonData = {
        version: analysis.version,
        comment: comment || undefined,
      };
      if (action === 'submit') {
        result = await api.submitRegistration(analysis.id, {
          ...commonData,
          correction_reason: correctionReason || undefined,
        });
      } else if (action === 'approve') {
        result = await api.approveVerification(analysis.id, commonData);
      } else if (action === 'return_verification') {
        setPendingReturnAction('return_verification');
        setShowReturnModal(true);
        setActionLoading(false);
        return;
      } else if (action === 'review_approve') {
        result = await api.approveReview(analysis.id, commonData);
      } else if (action === 'return_review') {
        setPendingReturnAction('return_review');
        setShowReturnModal(true);
        setActionLoading(false);
        return;
      } else if (action === 'sync') {
        result = await api.syncAnalysis(analysis.id, commonData);
      }
      if (result) {
        setAnalysis((result as any).analysis);
        await loadData();
        setComment('');
        setCorrectionReason('');
      }
    } catch (err: any) {
      setError(err.message || '操作失败');
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const confirmReturn = async () => {
    if (!analysis || !pendingReturnAction) return;
    if (!returnOpinion) {
      setError('请填写退回意见');
      return;
    }
    setActionLoading(true);
    setError('');
    try {
      let result;
      const commonData = {
        version: analysis.version,
        comment: comment || undefined,
        return_opinion: returnOpinion,
      };
      if (pendingReturnAction === 'return_verification') {
        result = await api.returnVerification(analysis.id, commonData);
      } else if (pendingReturnAction === 'return_review') {
        result = await api.returnReview(analysis.id, commonData);
      }
      if (result) {
        setAnalysis((result as any).analysis);
        await loadData();
        setShowReturnModal(false);
        setReturnOpinion('');
        setPendingReturnAction(null);
        setComment('');
        setCorrectionReason('');
      }
    } catch (err: any) {
      setError(err.message || '操作失败');
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpload = async () => {
    if (!analysis || !uploadFile) return;
    setActionLoading(true);
    setError('');
    try {
      await api.uploadAttachment(analysis.id, uploadFile, uploadCategory);
      await loadData();
      setShowUploadModal(false);
      setUploadFile(null);
    } catch (err: any) {
      setError(err.message || '上传失败');
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!analysis) return;
    if (!confirm('确定要删除该附件吗？')) return;
    try {
      await api.deleteAttachment(analysis.id, attachmentId);
      await loadData();
    } catch (err: any) {
      setError(err.message || '删除失败');
      await loadData();
    }
  };

  const handleResolveException = async () => {
    if (!analysis || !selectedException) return;
    if (!resolutionNote) {
      setError('请填写解决说明');
      return;
    }
    setActionLoading(true);
    setError('');
    try {
      const result = await api.resolveException(analysis.id, selectedException.id, {
        resolution_note: resolutionNote,
        new_deadline_days:
          selectedException.exception_type === 'overdue'
            ? parseInt(newDeadlineDays)
            : undefined,
      });
      setAnalysis((result as any).analysis);
      await loadData();
      setShowExceptionModal(false);
      setSelectedException(null);
      setResolutionNote('');
    } catch (err: any) {
      setError(err.message || '解决失败');
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case '待审核':
        return 'status-pending';
      case '审核通过':
        return 'status-approved';
      case '已同步':
        return 'status-synced';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const canProcess = () => {
    if (!analysis || !currentUser) return false;
    if (analysis.status === '已同步') return false;
    if (analysis.current_handler_id === currentUser.id) return true;
    if (
      analysis.current_node === 'verification' &&
      currentUser.role === 'engineer' &&
      !analysis.current_handler_id
    )
      return true;
    return false;
  };

  const getAvailableActions = () => {
    if (!analysis || !currentUser) return [];
    const actions: {
      key: string;
      label: string;
      type: 'primary' | 'danger' | 'warning' | 'secondary';
      confirm?: boolean;
    }[] = [];
    if (analysis.current_node === 'registration' && currentUser.role === 'inspector') {
      actions.push({ key: 'submit', label: '提交至核验', type: 'primary' });
    } else if (analysis.current_node === 'verification' && currentUser.role === 'engineer') {
      actions.push({ key: 'approve', label: '核验通过', type: 'primary' });
      actions.push({ key: 'return_verification', label: '退回补正', type: 'danger', confirm: true });
    } else if (analysis.current_node === 'review' && currentUser.role === 'manager') {
      actions.push({ key: 'review_approve', label: '复核通过', type: 'primary' });
      actions.push({ key: 'return_review', label: '退回补正', type: 'danger', confirm: true });
      if (analysis.status === '审核通过') {
        actions.push({ key: 'sync', label: '同步归档', type: 'secondary' });
      }
    }
    return actions;
  };

  if (!currentUser || !analysis) {
    return null;
  }

  const tabs = [
    { key: 'basic', label: '基本信息' },
    { key: 'evidence', label: '证据材料' },
    { key: 'exceptions', label: '异常原因' },
    { key: 'records', label: '处理记录' },
    { key: 'audit', label: '审计轨迹' },
  ];

  return (
    <Layout>
      <div className="breadcrumb">
        <Link to="/analyses" className="text-gray-500 hover:text-green-600">
          发电分析单列表
        </Link>
        <span>/</span>
        <span className="font-medium text-gray-900">发电分析单详情</span>
      </div>

      {error && (
        <div className="alert alert-error">
          {error}
          <button onClick={() => setError('')} className="float-right text-red-600 hover:text-red-800">
            ×
          </button>
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center text-gray-500">加载中...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <div className="lg:col-span-2">
              <div className="card p-6">
                <div className="flex items-start justify-between mb-6">
                  <div>
                    <h1 className="text-xl font-bold text-gray-900 mb-2">
                      {analysis.analysis_no}
                    </h1>
                    <div className="flex items-center space-x-3">
                      <span className={`status-badge ${getStatusClass(analysis.status)}`}>
                        {analysis.status}
                      </span>
                      <span className={`status-badge ${WARNING_COLORS[analysis.warning_status]}`}>
                        {WARNING_STATUS[analysis.warning_status]}
                      </span>
                      <span className="text-sm text-gray-500">
                        {analysis.current_node_name}
                      </span>
                    </div>
                  </div>
                </div>

                {analysis.is_overdue && (
                  <div className="alert alert-error mb-4">
                    <div className="font-medium">单据已逾期</div>
                    <div className="text-sm">
                      截止日期：{new Date(analysis.deadline).toLocaleDateString()}，已超过办理期限。
                      {currentUser.role === 'manager' && (
                        <button
                          onClick={() => {
                            const overdueEx = analysis.exception_reasons?.find(
                              (e) => e.exception_type === 'overdue' && !e.resolved
                            );
                            if (overdueEx) {
                              setSelectedException(overdueEx);
                              setShowExceptionModal(true);
                            }
                          }}
                          className="ml-2 text-red-700 underline hover:text-red-900"
                        >
                          点击处理逾期
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {evidenceCheck && !evidenceCheck.has_all_evidence && (
                  <div className="alert alert-warning mb-4">
                    <div className="font-medium">证据材料不完整</div>
                    <div className="text-sm">
                      缺少必备证据：
                      <span className="font-medium text-yellow-800">
                        {evidenceCheck.missing_names.join('、')}
                      </span>
                    </div>
                  </div>
                )}

                <div className="border-b border-gray-200 mb-4">
                  <div className="flex space-x-1">
                    {tabs.map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        className={`tab ${activeTab === tab.key ? 'tab-active' : ''}`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeTab === 'basic' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">站点名称</label>
                      <div className="text-gray-900">{analysis.station_name}</div>
                    </div>
                    <div>
                      <label className="label">统计月份</label>
                      <div className="text-gray-900">{analysis.month}</div>
                    </div>
                    <div>
                      <label className="label">实际发电量</label>
                      <div className="text-gray-900">
                        {analysis.power_generation.toLocaleString()} kWh
                      </div>
                    </div>
                    <div>
                      <label className="label">理论发电量</label>
                      <div className="text-gray-900">
                        {analysis.theoretical_power.toLocaleString()} kWh
                      </div>
                    </div>
                    <div>
                      <label className="label">发电效率</label>
                      <div className="text-gray-900">{analysis.efficiency.toFixed(2)}%</div>
                    </div>
                    <div>
                      <label className="label">异常损失</label>
                      <div className="text-gray-900">
                        {analysis.abnormal_loss.toLocaleString()} kWh
                      </div>
                    </div>
                    <div>
                      <label className="label">登记人</label>
                      <div className="text-gray-900">
                        {analysis.registration_user?.name || '-'}
                      </div>
                    </div>
                    <div>
                      <label className="label">核验人</label>
                      <div className="text-gray-900">
                        {analysis.verification_user?.name || '-'}
                      </div>
                    </div>
                    <div>
                      <label className="label">复核人</label>
                      <div className="text-gray-900">
                        {analysis.review_user?.name || '-'}
                      </div>
                    </div>
                    <div>
                      <label className="label">当前处理人</label>
                      <div className="text-gray-900">
                        {analysis.current_handler?.name || '待分配'}
                      </div>
                    </div>
                    <div>
                      <label className="label">版本号</label>
                      <div className="text-gray-900">V{analysis.version}</div>
                    </div>
                    <div>
                      <label className="label">截止日期</label>
                      <div
                        className={analysis.is_overdue ? 'text-red-600 font-medium' : 'text-gray-900'}
                      >
                        {new Date(analysis.deadline).toLocaleString()}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'evidence' && (
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-medium text-gray-900">证据材料</h3>
                      {canProcess() && analysis.status !== '已同步' && (
                        <button
                          onClick={() => setShowUploadModal(true)}
                          className="btn btn-primary text-sm py-1.5"
                        >
                          上传证据
                        </button>
                      )}
                    </div>
                    {evidenceCheck && (
                      <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                        <div className="text-sm text-gray-600">
                          必备证据：
                          {Object.entries(EVIDENCE_CATEGORIES).map(([key, label]) => {
                            const has = evidenceCheck.provided_categories.includes(key);
                            return (
                              <span
                                key={key}
                                className={`inline-block px-2 py-0.5 text-xs rounded-full mr-2 ${
                                  has ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {label} {has ? '✓' : '✗'}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {analysis.attachments && analysis.attachments.length > 0 ? (
                      <div className="space-y-2">
                        {analysis.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                          >
                            <div className="flex items-center space-x-3">
                              <div className="w-8 h-8 bg-blue-100 rounded flex items-center justify-center">
                                <svg
                                  className="w-4 h-4 text-blue-600"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                  />
                                </svg>
                              </div>
                              <div>
                                <div className="font-medium text-gray-900">{att.file_name}</div>
                                <div className="text-xs text-gray-500">
                                  {EVIDENCE_CATEGORIES[att.category] || att.category} ·{' '}
                                  {att.uploader_name} ·{' '}
                                  {new Date(att.created_at).toLocaleDateString()}
                                </div>
                              </div>
                            </div>
                            {canProcess() &&
                              att.uploaded_by === currentUser.id &&
                              analysis.status !== '已同步' && (
                                <button
                                  onClick={() => handleDeleteAttachment(att.id)}
                                  className="text-red-600 hover:text-red-800 text-sm"
                                >
                                  删除
                                </button>
                              )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">暂无附件</div>
                    )}
                  </div>
                )}

                {activeTab === 'exceptions' && (
                  <div>
                    <h3 className="font-medium text-gray-900 mb-4">异常原因</h3>
                    {analysis.exception_reasons && analysis.exception_reasons.length > 0 ? (
                      <div className="space-y-3">
                        {analysis.exception_reasons.map((ex) => (
                          <div
                            key={ex.id}
                            className={`p-4 rounded-lg border ${
                              ex.resolved
                                ? 'bg-gray-50 border-gray-200'
                                : 'bg-red-50 border-red-200'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center space-x-2">
                                  <span
                                    className={`status-badge ${
                                      ex.resolved
                                        ? 'bg-gray-200 text-gray-800'
                                        : 'bg-red-100 text-red-800'
                                    }`}
                                  >
                                    {ex.exception_type_name}
                                  </span>
                                  <span
                                    className={`status-badge ${
                                      ex.resolved
                                        ? 'bg-green-100 text-green-800'
                                        : 'bg-yellow-100 text-yellow-800'
                                    }`}
                                  >
                                    {ex.resolved ? '已解决' : '待处理'}
                                  </span>
                                </div>
                                <div className="mt-2 text-gray-900">{ex.description}</div>
                                {ex.resolved && (
                                  <div className="mt-2 text-sm text-gray-600">
                                    <div className="font-medium">解决说明：{ex.resolution_note}</div>
                                    <div className="text-gray-500">
                                      处理人：{ex.resolved_by_name} ·{' '}
                                      {ex.resolved_at &&
                                        new Date(ex.resolved_at).toLocaleString()}
                                    </div>
                                  </div>
                                )}
                                <div className="mt-1 text-xs text-gray-500">
                                  创建人：{ex.user_name} ·{' '}
                                  {new Date(ex.created_at).toLocaleString()}
                                  {ex.processing_record_id && (
                                    <span className="ml-2 text-gray-400">
                                      关联记录 #{ex.processing_record_id}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {!ex.resolved && canProcess() && (
                                (ex.exception_type === 'returned' ||
                                  (ex.exception_type === 'overdue' &&
                                    currentUser.role === 'manager')) && (
                                  <button
                                    onClick={() => {
                                      setSelectedException(ex);
                                      setShowExceptionModal(true);
                                    }}
                                    className="btn btn-primary text-sm py-1.5"
                                  >
                                    处理
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">暂无异常记录</div>
                    )}
                  </div>
                )}

                {activeTab === 'records' && (
                  <div>
                    <h3 className="font-medium text-gray-900 mb-4">处理记录</h3>
                    {analysis.processing_records &&
                    analysis.processing_records.length > 0 ? (
                      <div className="space-y-1">
                        {analysis.processing_records.map((record) => (
                          <div
                            key={record.id}
                            className={`timeline-item ${record.is_failed ? 'border-l-4 border-red-400 pl-4' : ''}`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="font-medium text-gray-900">
                                  {record.action_name}
                                  {record.is_failed && (
                                    <span className="ml-2 text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded">
                                      操作失败
                                    </span>
                                  )}
                                </div>
                                <div className="text-sm text-gray-600">
                                  {record.node_name} · {record.user_name}
                                </div>
                                {record.previous_handler_name && (
                                  <div className="text-sm text-gray-500">
                                    上一处理人：{record.previous_handler_name}
                                  </div>
                                )}
                                {record.new_handler_name && !record.is_failed && (
                                  <div className="text-sm text-gray-500">
                                    下一处理人：{record.new_handler_name}
                                  </div>
                                )}
                                {record.comment && (
                                  <div className="text-sm text-gray-600">
                                    备注：{record.comment}
                                  </div>
                                )}
                                {record.return_opinion && (
                                  <div className="text-sm text-red-600 bg-red-50 p-1.5 rounded">
                                    退回意见：{record.return_opinion}
                                  </div>
                                )}
                                {record.correction_reason && (
                                  <div className="text-sm text-blue-600 bg-blue-50 p-1.5 rounded">
                                    补正原因：{record.correction_reason}
                                  </div>
                                )}
                                {record.is_timeout && (
                                  <div className="text-sm text-orange-600 bg-orange-50 p-1.5 rounded">
                                    ⚠️ 节点超时，责任人：{record.timeout_responsible_name || '未知'}
                                  </div>
                                )}
                                {record.is_failed && record.failure_reason && (
                                  <div className="text-sm text-red-600 bg-red-50 p-1.5 rounded">
                                    失败原因：{record.failure_reason === 'overdue' ? '单据已逾期' :
                                      record.failure_reason === 'missing_evidence' ? '证据材料不完整' :
                                      record.failure_reason === 'status_conflict' ? '状态冲突' :
                                      record.failure_reason === 'version_conflict' ? '版本冲突' :
                                      record.failure_reason === 'permission_denied' ? '无操作权限' :
                                      record.failure_reason}
                                  </div>
                                )}
                                <div className="text-xs text-gray-400">
                                  版本 V{record.version_before} → V{record.version_after}
                                </div>
                              </div>
                              <div className="text-xs text-gray-500 flex-shrink-0 ml-4">
                                {record.processing_time
                                  ? new Date(record.processing_time).toLocaleString()
                                  : new Date(record.created_at).toLocaleString()}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">暂无处理记录</div>
                    )}
                  </div>
                )}

                {activeTab === 'audit' && (
                  <div>
                    <h3 className="font-medium text-gray-900 mb-4">审计轨迹</h3>
                    {analysis.audit_notes && analysis.audit_notes.length > 0 ? (
                      <div className="space-y-2">
                        {analysis.audit_notes.map((note) => (
                          <div
                            key={note.id}
                            className={`p-3 rounded-lg ${
                              note.note_type === 'overdue_blocked' ? 'bg-red-50 border border-red-200' :
                              note.note_type === 'return' ? 'bg-orange-50 border border-orange-200' :
                              note.note_type === 'version_conflict' ? 'bg-yellow-50 border border-yellow-200' :
                              note.note_type === 'attachment' ? 'bg-blue-50 border border-blue-200' :
                              'bg-gray-50'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="font-medium text-gray-900">
                                  {note.content}
                                </div>
                                <div className="text-xs text-gray-500 mt-1">
                                  {note.user_name}
                                  {note.note_type && (
                                    <span className="ml-2 text-gray-400">
                                      [{note.note_type === 'overdue_blocked' ? '逾期拦截' :
                                        note.note_type === 'return' ? '退回' :
                                        note.note_type === 'node_transition' ? '节点流转' :
                                        note.note_type === 'version_conflict' ? '版本冲突' :
                                        note.note_type === 'attachment' ? '附件' :
                                        note.note_type === 'exception_resolve' ? '异常处理' :
                                        note.note_type === 'batch' ? '批量处理' :
                                        note.note_type}]
                                    </span>
                                  )}
                                  {note.reference_record_id && (
                                    <span className="ml-2 text-gray-400">
                                      关联记录 #{note.reference_record_id}
                                    </span>
                                  )}
                                  <span className="ml-2">
                                    {new Date(note.created_at).toLocaleString()}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">暂无审计记录</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-1">
              <div className="card p-6 mb-4">
                <h3 className="font-medium text-gray-900 mb-4">办理操作</h3>
                {canProcess() ? (
                  <div className="space-y-3">
                    <div>
                      <label className="label">处理备注</label>
                      <textarea
                        className="input"
                        rows={3}
                        placeholder="请输入处理备注（可选）"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                    </div>
                    {analysis.current_node === 'registration' && (
                      <div>
                        <label className="label">补正原因</label>
                        <textarea
                          className="input"
                          rows={2}
                          placeholder="如有退回补正说明（可选）"
                          value={correctionReason}
                          onChange={(e) => setCorrectionReason(e.target.value)}
                        />
                      </div>
                    )}
                    <div className="space-y-2">
                      {getAvailableActions().map((action) => (
                        <div key={action.key}>
                          <button
                            onClick={() => handleAction(action.key)}
                            disabled={actionLoading}
                            className={`btn w-full ${
                              action.type === 'danger'
                                ? 'btn-danger'
                                : action.type === 'warning'
                                ? 'btn-warning'
                                : action.type === 'secondary'
                                ? 'btn-secondary'
                                : 'btn-primary'
                            }`}
                          >
                            {actionLoading ? '处理中...' : action.label}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-gray-500 text-sm">
                    {analysis.status === '已同步'
                      ? '该单据已同步归档，无法再进行操作。'
                      : '您不是当前处理人，无法进行操作。'}
                  </div>
                )}
              </div>

              <div className="card p-6">
                <h3 className="font-medium text-gray-900 mb-4">处理进度</h3>
                <div className="space-y-4">
                  <div className="flex items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        analysis.registration_at
                          ? 'bg-green-500 text-white'
                          : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      1
                    </div>
                    <div className="ml-3">
                      <div className="font-medium text-gray-900">登记</div>
                      <div className="text-xs text-gray-500">
                        {analysis.registration_user?.name || '待处理'}
                      </div>
                    </div>
                    {analysis.registration_at && (
                      <div className="ml-auto text-xs text-gray-500">
                        {new Date(analysis.registration_at).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                  <div className="w-0.5 h-6 bg-gray-200 ml-4" />
                  <div className="flex items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        analysis.verification_at
                          ? 'bg-green-500 text-white'
                          : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      2
                    </div>
                    <div className="ml-3">
                      <div className="font-medium text-gray-900">核验</div>
                      <div className="text-xs text-gray-500">
                        {analysis.verification_user?.name || '待处理'}
                      </div>
                    </div>
                    {analysis.verification_at && (
                      <div className="ml-auto text-xs text-gray-500">
                        {new Date(analysis.verification_at).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                  <div className="w-0.5 h-6 bg-gray-200 ml-4" />
                  <div className="flex items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        analysis.review_at
                          ? 'bg-green-500 text-white'
                          : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      3
                    </div>
                    <div className="ml-3">
                      <div className="font-medium text-gray-900">复核</div>
                      <div className="text-xs text-gray-500">
                        {analysis.review_user?.name || '待处理'}
                      </div>
                    </div>
                    {analysis.review_at && (
                      <div className="ml-auto text-xs text-gray-500">
                        {new Date(analysis.review_at).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                  <div className="w-0.5 h-6 bg-gray-200 ml-4" />
                  <div className="flex items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        analysis.status === '已同步'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      4
                    </div>
                    <div className="ml-3">
                      <div className="font-medium text-gray-900">归档</div>
                      <div className="text-xs text-gray-500">
                        {analysis.status === '已同步' ? '已完成' : '待处理'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {showReturnModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">退回补正</h3>
            <div className="mb-4">
              <label className="label">退回意见</label>
              <textarea
                className="input"
                rows={4}
                placeholder="请填写退回意见（必填）"
                value={returnOpinion}
                onChange={(e) => setReturnOpinion(e.target.value)}
              />
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowReturnModal(false);
                  setReturnOpinion('');
                  setPendingReturnAction(null);
                }}
                className="btn btn-secondary flex-1"
              >
                取消
              </button>
              <button
                onClick={confirmReturn}
                disabled={actionLoading}
                className="btn btn-danger flex-1"
              >
                {actionLoading ? '处理中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUploadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">上传证据</h3>
            <div className="mb-4">
              <label className="label">证据类别</label>
              <select
                className="input"
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value)}
              >
                {Object.entries(EVIDENCE_CATEGORIES).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="label">选择文件</label>
              <input
                type="file"
                className="input"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              />
              {uploadFile && (
                <div className="mt-2 text-sm text-gray-600">
                  已选择：{uploadFile.name} ({(uploadFile.size / 1024).toFixed(2)} KB)
                </div>
              )}
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  setUploadFile(null);
                }}
                className="btn btn-secondary flex-1"
              >
                取消
              </button>
              <button
                onClick={handleUpload}
                disabled={!uploadFile || actionLoading}
                className="btn btn-primary flex-1"
              >
                {actionLoading ? '上传中...' : '确认上传'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showExceptionModal && selectedException && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              处理异常 - {selectedException.exception_type_name}
            </h3>
            <div className="mb-4 p-3 bg-red-50 rounded-lg">
              <div className="text-sm text-red-800">
                <div className="font-medium">异常描述：</div>
                <div>{selectedException.description}</div>
              </div>
            </div>
            <div className="mb-4">
              <label className="label">解决说明</label>
              <textarea
                className="input"
                rows={4}
                placeholder="请填写解决说明（必填）"
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
              />
            </div>
            {selectedException.exception_type === 'overdue' && (
              <div className="mb-4">
                <label className="label">新截止日期（天数）</label>
                <input
                  type="number"
                  className="input"
                  min="1"
                  value={newDeadlineDays}
                  onChange={(e) => setNewDeadlineDays(e.target.value)}
                />
                <div className="text-xs text-gray-500 mt-1">
                  设置新的办理期限，从今日起计算
                </div>
              </div>
            )}
            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowExceptionModal(false);
                  setSelectedException(null);
                  setResolutionNote('');
                }}
                className="btn btn-secondary flex-1"
              >
                取消
              </button>
              <button
                onClick={handleResolveException}
                disabled={!resolutionNote || actionLoading}
                className="btn btn-primary flex-1"
              >
                {actionLoading ? '处理中...' : '确认处理'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

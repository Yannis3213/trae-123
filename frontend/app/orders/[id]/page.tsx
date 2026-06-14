'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import MainLayout from '@/components/MainLayout';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import {
  OrderDetailResponse,
  OrderActionRequest,
  RecordCreateRequest,
  STATUS_MAP,
  ABNORMAL_LEVEL_MAP,
  ErrorResponse,
} from '@/types';

export default function OrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const orderId = parseInt(params?.id as string);

  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedAction, setSelectedAction] = useState<string>('');
  const [actionRemark, setActionRemark] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'inspection' | 'exception' | 'rectification'>('inspection');
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recordType, setRecordType] = useState<'inspection' | 'exception' | 'rectification'>('inspection');
  const [recordContent, setRecordContent] = useState('');
  const [recordLocation, setRecordLocation] = useState('');
  const [recordAbnormalType, setRecordAbnormalType] = useState('');
  const [recordAbnormalLevel, setRecordAbnormalLevel] = useState('');

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<OrderDetailResponse>(`/orders/${orderId}`);
      setDetail(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || '加载详情失败');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) {
      fetchDetail();
    }
  }, [orderId, fetchDetail]);

  const getStatusBadgeClass = (status: string) => {
    return `status-badge status-${status}`;
  };

  const getAvailableActions = () => {
    if (!detail || !user) return [];
    const actions: { value: string; label: string; type: string }[] = [];
    const status = detail.order.status;

    if (user.role === 'registrar') {
      if (status === 'draft') {
        actions.push({ value: 'submit', label: '提交审核', type: 'primary' });
      }
      if (status === 'rejected') {
        actions.push({ value: 're_submit', label: '重新提交', type: 'primary' });
      }
      if (status === 'rectifying') {
        actions.push({ value: 'rectify_complete', label: '整改完成', type: 'success' });
      }
    } else if (user.role === 'supervisor') {
      if (status === 'pending_review') {
        actions.push({ value: 'approve', label: '审核通过', type: 'success' });
        actions.push({ value: 'find_exception', label: '发现异常', type: 'warning' });
        actions.push({ value: 'reject', label: '退回补正', type: 'danger' });
      }
    } else if (user.role === 'reviewer') {
      if (status === 'pending_confirm') {
        actions.push({ value: 'confirm', label: '确认归档', type: 'success' });
        actions.push({ value: 'reject', label: '退回补正', type: 'danger' });
      }
      if (status === 'confirmed') {
        actions.push({ value: 'archive', label: '归档', type: 'primary' });
      }
    }

    return actions;
  };

  const handleAction = async () => {
    if (!selectedAction || !detail) return;

    try {
      const req: OrderActionRequest = {
        id: orderId,
        version: detail.order.version,
        action: selectedAction,
        remark: actionRemark,
      };

      await api.post('/orders/action', req);
      setShowActionModal(false);
      setSelectedAction('');
      setActionRemark('');
      fetchDetail();
    } catch (err: any) {
      const errData: ErrorResponse = err.response?.data;
      if (errData) {
        setError(`${errData.message}${errData.details ? ` - ${errData.details}` : ''}`);
      } else {
        setError('操作失败');
      }
    }
  };

  const handleAddRecord = async () => {
    if (!recordContent || !detail) return;

    try {
      const req: RecordCreateRequest = {
        order_id: orderId,
        record_type: recordType,
        content: recordContent,
        location: recordLocation,
        abnormal_type: recordAbnormalType,
        abnormal_level: recordAbnormalLevel,
      };

      await api.post('/orders/records', req);
      setShowRecordModal(false);
      setRecordContent('');
      setRecordLocation('');
      setRecordAbnormalType('');
      setRecordAbnormalLevel('');
      fetchDetail();
    } catch (err: any) {
      const errData: ErrorResponse = err.response?.data;
      if (errData) {
        setError(`${errData.message}${errData.details ? ` - ${errData.details}` : ''}`);
      } else {
        setError('添加记录失败');
      }
    }
  };

  const getRecordsByType = (type: string) => {
    return detail?.records.filter(r => r.record_type === type) || [];
  };

  const canAddRecord = () => {
    if (!detail || !user) return false;
    const allowedStatuses = ['draft', 'pending_review', 'rejected', 'rectifying'];
    return allowedStatuses.includes(detail.order.status) && 
      (detail.order.created_by === user.username || detail.order.current_handler === user.real_name);
  };

  const canPerformAction = () => {
    if (!detail || !user) return false;
    return detail.order.current_handler === user.real_name;
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
        </div>
      </MainLayout>
    );
  }

  if (!detail) {
    return (
      <MainLayout>
        <div className="alert alert-error">
          加载详情失败，<Link href="/" className="underline">返回列表</Link>
        </div>
      </MainLayout>
    );
  }

  const availableActions = getAvailableActions();
  const inspectionRecords = getRecordsByType('inspection');
  const exceptionRecords = getRecordsByType('exception');
  const rectificationRecords = getRecordsByType('rectification');

  return (
    <MainLayout>
      <div className="space-y-6">
        {error && (
          <div className="alert alert-error" onClick={() => setError('')}>
            {error}
          </div>
        )}

        {/* 顶部操作栏 */}
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Link href="/" className="text-primary-600 hover:text-primary-900">
                ← 返回列表
              </Link>
              <h2 className="text-lg font-semibold text-gray-900">
                线路巡检单详情
              </h2>
            </div>
            <div className="flex items-center space-x-3">
              {canAddRecord() && (
                <>
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setRecordType('inspection');
                      setActiveTab('inspection');
                      setShowRecordModal(true);
                    }}
                  >
                    + 添加巡检记录
                  </button>
                  <button
                    className="btn btn-warning"
                    onClick={() => {
                      setRecordType('exception');
                      setActiveTab('exception');
                      setShowRecordModal(true);
                    }}
                  >
                    + 异常上报
                  </button>
                  <button
                    className="btn btn-success"
                    onClick={() => {
                      setRecordType('rectification');
                      setActiveTab('rectification');
                      setShowRecordModal(true);
                    }}
                  >
                    + 整改跟踪
                  </button>
                </>
              )}
              {canPerformAction() && availableActions.length > 0 && (
                <button
                  className="btn btn-primary"
                  onClick={() => setShowActionModal(true)}
                >
                  办理
                </button>
              )}
            </div>
          </div>

          {/* 基本信息 */}
          <div className="card-body">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div>
                <label className="text-sm text-gray-500">单据编号</label>
                <p className="font-mono font-medium">{detail.order.order_no}</p>
              </div>
              <div>
                <label className="text-sm text-gray-500">线路名称</label>
                <p className="font-medium">{detail.order.line_name}</p>
              </div>
              <div>
                <label className="text-sm text-gray-500">巡检日期</label>
                <p>{detail.order.inspection_date}</p>
              </div>
              <div>
                <label className="text-sm text-gray-500">巡检员</label>
                <p>{detail.order.inspector}</p>
              </div>
              <div>
                <label className="text-sm text-gray-500">状态</label>
                <p>
                  <span className={getStatusBadgeClass(detail.order.status)}>
                    {STATUS_MAP[detail.order.status]}
                  </span>
                </p>
              </div>
              <div>
                <label className="text-sm text-gray-500">当前处理人</label>
                <p>{detail.order.current_handler}</p>
              </div>
              <div>
                <label className="text-sm text-gray-500">到期日期</label>
                <p>{detail.order.due_date}</p>
              </div>
              <div>
                <label className="text-sm text-gray-500">版本号</label>
                <p>v{detail.order.version}</p>
              </div>
            </div>

            {/* 材料统计 */}
            <div className="mt-6 grid grid-cols-3 gap-4">
              <div className={`p-4 rounded-lg ${detail.order.inspection_material_count > 0 ? 'bg-green-50' : 'bg-red-50'}`}>
                <div className="text-sm text-gray-500">线路巡检材料</div>
                <div className={`text-2xl font-bold ${detail.order.inspection_material_count > 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {detail.order.inspection_material_count} 份
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  {detail.order.inspection_material_count > 0 ? '✓ 已提交' : '✗ 缺失'}
                </div>
              </div>
              <div className={`p-4 rounded-lg ${detail.order.exception_count > 0 ? 'bg-orange-50' : 'bg-gray-50'}`}>
                <div className="text-sm text-gray-500">异常上报数</div>
                <div className={`text-2xl font-bold ${detail.order.exception_count > 0 ? 'text-orange-600' : 'text-gray-600'}`}>
                  {detail.order.exception_count} 项
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  {detail.order.exception_deadline && `异常上报时限: ${detail.order.exception_deadline}`}
                </div>
              </div>
              <div className={`p-4 rounded-lg ${detail.order.rectification_evidence_count >= detail.order.exception_count * 2 ? 'bg-green-50' : detail.order.exception_count > 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                <div className="text-sm text-gray-500">整改跟踪证据</div>
                <div className={`text-2xl font-bold ${detail.order.rectification_evidence_count >= detail.order.exception_count * 2 ? 'text-green-600' : detail.order.exception_count > 0 ? 'text-red-600' : 'text-gray-600'}`}>
                  {detail.order.rectification_evidence_count} / {detail.order.exception_count * 2} 份
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  {detail.order.rectification_deadline && `整改时限: ${detail.order.rectification_deadline}`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 记录标签页 */}
        <div className="card">
          <div className="card-header border-b-0">
            <div className="flex space-x-8">
              {[
                { key: 'inspection', label: '线路巡检', count: inspectionRecords.length },
                { key: 'exception', label: '异常上报', count: exceptionRecords.length },
                { key: 'rectification', label: '整改跟踪', count: rectificationRecords.length },
              ].map((tab) => (
                <button
                  key={tab.key}
                  className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.key
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                  onClick={() => setActiveTab(tab.key as any)}
                >
                  {tab.label}
                  <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-600">
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="card-body pt-0">
            {/* 巡检记录 */}
            {activeTab === 'inspection' && (
              <div className="space-y-4">
                {inspectionRecords.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    暂无巡检记录
                    {canAddRecord() && (
                      <p className="mt-2">
                        <button
                          className="text-primary-600 hover:underline"
                          onClick={() => {
                            setRecordType('inspection');
                            setShowRecordModal(true);
                          }}
                        >
                          + 添加第一条巡检记录
                        </button>
                      </p>
                    )}
                  </div>
                ) : (
                  inspectionRecords.map((record) => (
                    <div key={record.id} className="p-4 bg-gray-50 rounded-lg">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <p className="font-medium">{record.content}</p>
                          {record.location && (
                            <p className="text-sm text-gray-500 mt-1">📍 位置：{record.location}</p>
                          )}
                          <p className="text-xs text-gray-400 mt-2">
                            记录人：{record.created_by} · {record.created_at}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 异常记录 */}
            {activeTab === 'exception' && (
              <div className="space-y-4">
                {exceptionRecords.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    暂无异常记录
                    {canAddRecord() && (
                      <p className="mt-2">
                        <button
                          className="text-primary-600 hover:underline"
                          onClick={() => {
                            setRecordType('exception');
                            setShowRecordModal(true);
                          }}
                        >
                          + 上报异常
                        </button>
                      </p>
                    )}
                  </div>
                ) : (
                  exceptionRecords.map((record) => {
                    const causes = detail.exception_causes.filter(c => c.record_id === record.id);
                    return (
                      <div key={record.id} className="p-4 bg-orange-50 rounded-lg border border-orange-200">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <span className="status-badge bg-orange-100 text-orange-800">
                                {record.abnormal_level ? ABNORMAL_LEVEL_MAP[record.abnormal_level] : '未分级'}
                              </span>
                              {record.abnormal_type && (
                                <span className="text-sm text-gray-500">{record.abnormal_type}</span>
                              )}
                            </div>
                            <p className="font-medium mt-2">{record.content}</p>
                            {record.location && (
                              <p className="text-sm text-gray-500 mt-1">📍 位置：{record.location}</p>
                            )}
                            {record.reported_at && (
                              <p className="text-sm text-gray-500 mt-1">⏰ 上报时间：{record.reported_at}</p>
                            )}
                            {causes.length > 0 && (
                              <div className="mt-3 p-3 bg-white rounded">
                                <p className="text-sm font-medium text-gray-700 mb-2">异常原因：</p>
                                {causes.map((cause, idx) => (
                                  <p key={cause.id} className="text-sm text-gray-600">
                                    {idx + 1}. {cause.cause_type}：{cause.description}
                                  </p>
                                ))}
                              </div>
                            )}
                            <p className="text-xs text-gray-400 mt-2">
                              记录人：{record.created_by} · {record.created_at}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* 整改记录 */}
            {activeTab === 'rectification' && (
              <div className="space-y-4">
                {detail.trackings.length > 0 && (
                  <div className="mb-6">
                    <h4 className="font-medium text-gray-700 mb-3">整改跟踪流程</h4>
                    <div className="space-y-2">
                      {detail.trackings.map((tracking) => (
                        <div key={tracking.id} className="flex items-start p-3 bg-blue-50 rounded-lg">
                          <div className="flex-shrink-0 w-3 h-3 mt-1.5 rounded-full bg-blue-500"></div>
                          <div className="ml-3 flex-1">
                            <div className="flex justify-between">
                              <span className="font-medium">{tracking.tracking_step}</span>
                              <span className="text-xs text-gray-500">{tracking.operate_at}</span>
                            </div>
                            <p className="text-sm text-gray-600 mt-1">{tracking.action_description}</p>
                            <div className="flex items-center mt-2 text-xs text-gray-500">
                              <span>操作人：{tracking.operator}</span>
                              {tracking.evidence_required > 0 && (
                                <span className="ml-4">
                                  证据：{tracking.evidence_provided}/{tracking.evidence_required}
                                  {tracking.evidence_provided >= tracking.evidence_required ? ' ✓' : ' ✗'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {rectificationRecords.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    暂无整改记录
                    {canAddRecord() && (
                      <p className="mt-2">
                        <button
                          className="text-primary-600 hover:underline"
                          onClick={() => {
                            setRecordType('rectification');
                            setShowRecordModal(true);
                          }}
                        >
                          + 添加整改记录
                        </button>
                      </p>
                    )}
                  </div>
                ) : (
                  rectificationRecords.map((record) => (
                    <div key={record.id} className="p-4 bg-green-50 rounded-lg border border-green-200">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <p className="font-medium">{record.content}</p>
                          {record.location && (
                            <p className="text-sm text-gray-500 mt-1">📍 位置：{record.location}</p>
                          )}
                          {record.rectified_at && (
                            <p className="text-sm text-gray-500 mt-1">⏰ 整改完成时间：{record.rectified_at}</p>
                          )}
                          <p className="text-xs text-gray-400 mt-2">
                            记录人：{record.created_by} · {record.created_at}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* 附件和操作记录 */}
        {detail.attachments.length > 0 && (
          <div className="card">
            <div className="card-header">
              <h3 className="font-semibold">附件证据</h3>
            </div>
            <div className="card-body">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {detail.attachments.map((att) => (
                  <div key={att.id} className="p-3 border rounded-lg">
                    <div className="text-sm font-medium truncate">{att.file_name}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {att.evidence_type && `类型: ${att.evidence_type}`}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      {att.uploaded_by} · {att.uploaded_at}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 处理记录 */}
        <div className="card">
          <div className="card-header">
            <h3 className="font-semibold">处理记录</h3>
          </div>
          <div className="card-body">
            <div className="space-y-3">
              {detail.processing_records.map((record) => (
                <div key={record.id} className="flex items-start">
                  <div className="flex-shrink-0 w-2 h-2 mt-2 rounded-full bg-gray-400"></div>
                  <div className="ml-4 flex-1">
                    <div className="flex justify-between items-center">
                      <span className="font-medium">{record.action}</span>
                      <span className="text-xs text-gray-500">{record.operate_at}</span>
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {record.from_status && record.to_status && (
                        <span>
                          {STATUS_MAP[record.from_status]} → {STATUS_MAP[record.to_status]}
                        </span>
                      )}
                      <span className="ml-2">操作人: {record.operator}</span>
                      <span className="ml-2 text-gray-400">v{record.version}</span>
                    </div>
                    {record.remark && (
                      <div className="mt-2 p-2 bg-gray-50 rounded text-sm text-gray-600">
                        备注: {record.remark}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 审计备注 */}
        {detail.audit_notes.length > 0 && (
          <div className="card">
            <div className="card-header">
              <h3 className="font-semibold">审计备注</h3>
            </div>
            <div className="card-body">
              <div className="space-y-3">
                {detail.audit_notes.map((note) => (
                  <div
                    key={note.id}
                    className={`p-3 rounded-lg ${
                      note.note_type === 'rejection' ? 'bg-red-50 border border-red-200' :
                      note.note_type === 'warning' ? 'bg-yellow-50 border border-yellow-200' :
                      note.note_type === 'overdue' ? 'bg-red-50 border border-red-200' :
                      'bg-gray-50'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <span className="text-xs font-medium text-gray-500 uppercase">
                          {note.note_type}
                        </span>
                        <p className="mt-1">{note.content}</p>
                      </div>
                      <div className="text-xs text-gray-500 ml-4">
                        {note.noted_by} · {note.noted_at}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 办理弹窗 */}
      {showActionModal && (
        <div className="modal-overlay" onClick={() => setShowActionModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="text-lg font-semibold">办理单据</h3>
            </div>
            <div className="card-body space-y-4">
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="text-sm">
                  <span className="text-gray-500">单据：</span>
                  <span className="font-mono">{detail.order.order_no}</span>
                </p>
                <p className="text-sm mt-1">
                  <span className="text-gray-500">当前状态：</span>
                  <span className={getStatusBadgeClass(detail.order.status)}>
                    {STATUS_MAP[detail.order.status]}
                  </span>
                </p>
              </div>

              <div>
                <label className="label">选择操作</label>
                <div className="space-y-2">
                  {availableActions.map((action) => (
                    <label
                      key={action.value}
                      className={`flex items-center p-3 border rounded-lg cursor-pointer transition-colors ${
                        selectedAction === action.value
                          ? 'border-primary-500 bg-primary-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="action"
                        value={action.value}
                        checked={selectedAction === action.value}
                        onChange={() => setSelectedAction(action.value)}
                        className="mr-3"
                      />
                      <span className="font-medium">{action.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {(selectedAction === 'reject' || selectedAction === 'find_exception') && (
                <div>
                  <label className="label">备注说明</label>
                  <textarea
                    className="textarea"
                    rows={4}
                    value={actionRemark}
                    onChange={(e) => setActionRemark(e.target.value)}
                    placeholder={selectedAction === 'reject' ? '请说明退回原因' : '请说明异常情况'}
                    required={selectedAction === 'reject'}
                  />
                </div>
              )}

              {/* 校验提示 */}
              {selectedAction && (
                <div className={`p-3 rounded-lg ${
                  detail.order.inspection_material_count > 0 &&
                  (detail.order.exception_count === 0 || detail.order.rectification_evidence_count >= detail.order.exception_count * 2)
                    ? 'bg-green-50 text-green-700'
                    : 'bg-red-50 text-red-700'
                }`}>
                  <p className="font-medium">材料校验：</p>
                  <ul className="list-disc list-inside mt-1 text-sm">
                    <li>
                      线路巡检材料：{detail.order.inspection_material_count} 份
                      {detail.order.inspection_material_count > 0 ? ' ✓' : ' ✗ 至少需要1份'}
                    </li>
                    {detail.order.exception_count > 0 && (
                      <li>
                        整改证据：{detail.order.rectification_evidence_count}/{detail.order.exception_count * 2} 份
                        {detail.order.rectification_evidence_count >= detail.order.exception_count * 2 ? ' ✓' : ' ✗ 不足'}
                      </li>
                    )}
                  </ul>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowActionModal(false)}
                >
                  取消
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleAction}
                  disabled={!selectedAction}
                >
                  确认提交
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 添加记录弹窗 */}
      {showRecordModal && (
        <div className="modal-overlay" onClick={() => setShowRecordModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="text-lg font-semibold">
                {recordType === 'inspection' ? '添加巡检记录' :
                 recordType === 'exception' ? '异常上报' : '整改跟踪'}
              </h3>
            </div>
            <div className="card-body space-y-4">
              <div>
                <label className="label">内容 *</label>
                <textarea
                  className="textarea"
                  rows={4}
                  value={recordContent}
                  onChange={(e) => setRecordContent(e.target.value)}
                  placeholder={`请输入${recordType === 'inspection' ? '巡检' : recordType === 'exception' ? '异常' : '整改'}内容`}
                  required
                />
              </div>

              <div>
                <label className="label">位置</label>
                <input
                  type="text"
                  className="input"
                  value={recordLocation}
                  onChange={(e) => setRecordLocation(e.target.value)}
                  placeholder="请输入位置信息"
                />
              </div>

              {recordType === 'exception' && (
                <>
                  <div>
                    <label className="label">异常类型</label>
                    <select
                      className="select"
                      value={recordAbnormalType}
                      onChange={(e) => setRecordAbnormalType(e.target.value)}
                    >
                      <option value="">请选择</option>
                      <option value="facility_damage">设施损坏</option>
                      <option value="road_damage">路面损坏</option>
                      <option value="signal_fault">信号故障</option>
                      <option value="other">其他</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">异常等级</label>
                    <select
                      className="select"
                      value={recordAbnormalLevel}
                      onChange={(e) => setRecordAbnormalLevel(e.target.value)}
                    >
                      <option value="">请选择</option>
                      <option value="minor">一般</option>
                      <option value="major">较大</option>
                      <option value="critical">重大</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowRecordModal(false)}
                >
                  取消
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleAddRecord}
                  disabled={!recordContent}
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

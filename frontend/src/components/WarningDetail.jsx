import { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'

const VARIANCE_TYPE_MAP = {
  field_value: '字段值差异',
  evidence: '证据内容差异',
  missing_field: '缺失字段',
  data_format: '数据格式差异',
}

const DISPOSITION_MAP = {
  keep_existing: '保留现有',
  overwrite: '覆盖现有',
  create_new: '新建预警单',
  merge: '合并记录',
}

const DISPOSITION_COLOR = {
  keep_existing: 'bg-blue-100 text-blue-700',
  overwrite: 'bg-orange-100 text-orange-700',
  create_new: 'bg-green-100 text-green-700',
  merge: 'bg-purple-100 text-purple-700',
}

const STATUS_MAP = {
  pending: '待处理',
  processing: '处理中',
  success: '成功',
  failed: '失败',
  duplicate: '重复拦截',
  variance: '差异待处置',
}

const STATUS_COLOR = {
  pending: 'bg-gray-100 text-gray-800',
  processing: 'bg-blue-100 text-blue-800',
  success: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  duplicate: 'bg-yellow-100 text-yellow-800',
  variance: 'bg-orange-100 text-orange-800',
}

function WarningDetail({ warningId, role, onClose, onUpdated, onSelectBatch }) {
  const api = getRoleApi(role)
  const [warning, setWarning] = useState(null)
  const [activeTab, setActiveTab] = useState('info')
  const [showDispatch, setShowDispatch] = useState(false)
  const [showReturn, setShowReturn] = useState(false)
  const [showAuditNote, setShowAuditNote] = useState(false)
  const [showException, setShowException] = useState(false)
  const [dispatchQueue, setDispatchQueue] = useState('risk_control')
  const [dispatchComment, setDispatchComment] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [returnComment, setReturnComment] = useState('')
  const [auditNote, setAuditNote] = useState('')
  const [exceptionType, setExceptionType] = useState('material_missing')
  const [exceptionDesc, setExceptionDesc] = useState('')
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({ evidence: '', exception_reason: '' })
  const [ledgerData, setLedgerData] = useState({
    batchDetails: [],
    variances: [],
    duplicates: [],
    loading: true,
  })

  useEffect(() => {
    if (warningId) {
      loadDetail()
      loadLedgerData()
    }
  }, [warningId])

  const loadDetail = () => {
    api.getWarning(warningId).then(setWarning).catch(console.error)
  }

  const loadLedgerData = async () => {
    try {
      const [details, variances, duplicates] = await Promise.all([
        api.listBatchDetails({ risk_warning_id: warningId }),
        api.listVariances({ risk_warning_id: warningId }),
        api.listDuplicates({ risk_warning_id: warningId }),
      ])
      setLedgerData({
        batchDetails: details,
        variances,
        duplicates,
        loading: false,
      })
    } catch (err) {
      console.error('Failed to load ledger data:', err)
      setLedgerData(prev => ({ ...prev, loading: false }))
    }
  }

  const handleDispatch = async () => {
    try {
      await api.dispatchWarning(warningId, { queue: dispatchQueue, comment: dispatchComment })
      setShowDispatch(false)
      setDispatchComment('')
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('派发失败')
    }
  }

  const handleReturn = async () => {
    try {
      await api.returnWarning(warningId, { reason: returnReason, comment: returnComment })
      setShowReturn(false)
      setReturnReason('')
      setReturnComment('')
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('退回失败')
    }
  }

  const handleResubmit = async () => {
    if (!confirm('确认重新提交该预警单？')) return
    try {
      await api.resubmitWarning(warningId)
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('提交失败')
    }
  }

  const handleProcess = async (action, targetQueue = null, targetStatus = null) => {
    try {
      await api.processWarning(warningId, {
        action,
        target_queue: targetQueue,
        target_status: targetStatus,
        comment: '',
      })
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('操作失败')
    }
  }

  const handleReview = async (action) => {
    try {
      await api.reviewWarning(warningId, {
        action,
        comment: '',
      })
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('复核操作失败')
    }
  }

  const handleAuditNote = async () => {
    if (!auditNote.trim()) return
    try {
      await api.addAuditNote(warningId, { note: auditNote })
      setShowAuditNote(false)
      setAuditNote('')
      loadDetail()
    } catch (e) {
      alert('添加备注失败')
    }
  }

  const handleAddException = async () => {
    if (!exceptionDesc.trim()) return
    try {
      await api.addException(warningId, {
        reason_type: exceptionType,
        description: exceptionDesc,
      })
      setShowException(false)
      setExceptionDesc('')
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('添加异常失败')
    }
  }

  const handleEdit = async () => {
    try {
      await api.updateWarning(warningId, editForm)
      setEditing(false)
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('保存失败')
    }
  }

  if (!warning) return null

  const canEdit = role === 'registrar' && warning.status === 'pending_dispatch'
  const canDispatch = role === 'auditor' && warning.status !== 'closed'
  const canProcess = role === 'auditor' && warning.status === 'processing'
  const canReturn = (role === 'auditor' || role === 'reviewer') && warning.status !== 'closed'
  const canResubmit = role === 'registrar' && warning.is_returned && warning.status === 'pending_dispatch'
  const canReview = role === 'reviewer' && warning.status === 'processing' && warning.current_queue === 'funds_manager'

  const exceptionTypeMap = {
    material_missing: '缺材料',
    overdue: '超时逾期',
    returned: '退回补正',
    status_conflict: '状态冲突',
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: '800px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            风险预警单详情
            <span style={{ marginLeft: '10px', fontSize: '13px', fontWeight: 'normal', color: '#6b7280' }}>
              {warning.warning_no}
            </span>
          </h3>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
            <span className={`status-badge ${warning.status === 'closed' ? 'closed' : warning.status === 'pending_dispatch' ? 'pending' : 'processing'}`}>
              {warning.status_display}
            </span>
            <span className="tag info">{warning.current_queue_display}</span>
            <span className="tag">{warning.source_display}</span>
            {warning.is_overdue && <span className="tag danger">已逾期</span>}
            {warning.has_material_missing && <span className="tag warning">缺材料</span>}
            {warning.has_status_conflict && <span className="tag warning">状态冲突</span>}
            {warning.is_returned && <span className="tag danger">退回补正</span>}
          </div>

          <div className="tabs-header">
            <button className={`tab-btn ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>
              基本信息
            </button>
            <button className={`tab-btn ${activeTab === 'evidence' ? 'active' : ''}`} onClick={() => setActiveTab('evidence')}>
              证据材料
            </button>
            <button className={`tab-btn ${activeTab === 'exception' ? 'active' : ''}`} onClick={() => setActiveTab('exception')}>
              异常原因
            </button>
            <button className={`tab-btn ${activeTab === 'process' ? 'active' : ''}`} onClick={() => setActiveTab('process')}>
              处理记录
            </button>
            <button className={`tab-btn ${activeTab === 'audit' ? 'active' : ''}`} onClick={() => setActiveTab('audit')}>
              审计备注
            </button>
            <button className={`tab-btn ${activeTab === 'ledger' ? 'active' : ''}`} onClick={() => setActiveTab('ledger')}>
              台账关联
              {(ledgerData.variances.length > 0 || ledgerData.duplicates.length > 0) && (
                <span className="ml-1 px-1.5 py-0.5 text-xs bg-red-500 text-white rounded-full">
                  {ledgerData.variances.length + ledgerData.duplicates.length}
                </span>
              )}
            </button>
          </div>

          {activeTab === 'info' && (
            <div>
              {editing ? (
                <div>
                  <div className="form-group">
                    <label>证据描述</label>
                    <textarea
                      value={editForm.evidence}
                      onChange={e => setEditForm({ ...editForm, evidence: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>异常原因</label>
                    <textarea
                      value={editForm.exception_reason}
                      onChange={e => setEditForm({ ...editForm, exception_reason: e.target.value })}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button className="btn" onClick={() => setEditing(false)}>取消</button>
                    <button className="btn btn-primary" onClick={handleEdit}>保存</button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <span className="label">预警单号</span>
                      <span className="value">{warning.warning_no}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">客户名称</span>
                      <span className="value">{warning.customer_name}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">预警类型</span>
                      <span className="value">{warning.warning_type}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">预警级别</span>
                      <span className="value">{warning.warning_level}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">批次号</span>
                      <span className="value">{warning.batch_no}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">来源</span>
                      <span className="value">{warning.source_display}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">创建人</span>
                      <span className="value">{warning.created_by_name}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">创建时间</span>
                      <span className="value">{new Date(warning.created_at).toLocaleString()}</span>
                    </div>
                    {warning.deadline && (
                      <div className="detail-item">
                        <span className="label">截止时间</span>
                        <span className="value" style={{ color: warning.is_overdue ? '#dc2626' : 'inherit' }}>
                          {new Date(warning.deadline).toLocaleString()}
                        </span>
                      </div>
                    )}
                    {warning.closed_at && (
                      <div className="detail-item">
                        <span className="label">关闭时间</span>
                        <span className="value">{new Date(warning.closed_at).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  <div className="detail-section">
                    <div className="detail-section-title">证据描述</div>
                    <p style={{ fontSize: '13px', lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>
                      {warning.evidence || '暂无'}
                    </p>
                  </div>

                  {warning.exception_reason && (
                    <div className="detail-section">
                      <div className="detail-section-title">异常原因</div>
                      <p style={{ fontSize: '13px', lineHeight: 1.7, color: '#b91c1c', whiteSpace: 'pre-wrap' }}>
                        {warning.exception_reason}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'evidence' && (
            <div>
              <div className="detail-section">
                <div className="detail-section-title">附件列表</div>
                {warning.attachments?.length > 0 ? (
                  <div className="attachment-list">
                    {warning.attachments.map(att => (
                      <div key={att.id} className="attachment-item">
                        <span className="file-icon">📄</span>
                        <span className="file-name">{att.file_name}</span>
                        <span className="file-meta">{att.file_type}</span>
                        <span className="file-meta">{att.uploaded_by_name}</span>
                        <span className="file-meta">{new Date(att.uploaded_at).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">暂无附件</div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'exception' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div className="detail-section-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
                  异常原因记录
                </div>
                {(role === 'auditor' || role === 'registrar') && warning.status !== 'closed' && (
                  <button className="btn btn-sm btn-warning" onClick={() => setShowException(true)}>
                    + 添加异常
                  </button>
                )}
              </div>
              {warning.exception_reasons?.length > 0 ? (
                <div className="exception-list">
                  {warning.exception_reasons.map(ex => (
                    <div key={ex.id} className={`exception-item ${ex.resolved ? 'resolved' : ''}`}>
                      <div className="exception-type">
                        {exceptionTypeMap[ex.reason_type] || ex.reason_type}
                        {ex.resolved && <span style={{ marginLeft: '8px', fontSize: '11px' }}>✓ 已解决</span>}
                      </div>
                      <div className="exception-desc">{ex.description}</div>
                      <div className="exception-status">
                        {ex.created_by_name} · {new Date(ex.created_at).toLocaleString()}
                        {ex.resolved && ex.resolved_at && (
                          <span> · 解决于 {new Date(ex.resolved_at).toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">暂无异常记录</div>
              )}
            </div>
          )}

          {activeTab === 'process' && (
            <div>
              <div className="detail-section-title">处理流程</div>
              {warning.processing_records?.length > 0 ? (
                <div className="timeline">
                  {warning.processing_records.map(record => (
                    <div key={record.id} className="timeline-item">
                      <div className="time">{new Date(record.created_at).toLocaleString()}</div>
                      <div className="action">{record.action}</div>
                      <div className="operator">操作人: {record.operator_name} ({record.operator_role})</div>
                      {record.comment && <div className="comment">{record.comment}</div>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">暂无处理记录</div>
              )}
            </div>
          )}

          {activeTab === 'audit' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div className="detail-section-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
                  审计备注
                </div>
                <button className="btn btn-sm" onClick={() => setShowAuditNote(true)}>
                  + 添加备注
                </button>
              </div>
              {warning.audit_notes?.length > 0 ? (
                <div className="audit-notes">
                  {warning.audit_notes.map(note => (
                    <div key={note.id} className="audit-note-item">
                      <div className="note-meta">
                        {note.author_name} · {new Date(note.created_at).toLocaleString()}
                      </div>
                      <div className="note-content">{note.note}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">暂无审计备注</div>
              )}
            </div>
          )}

          {activeTab === 'ledger' && (
            <div className="space-y-6 max-h-96 overflow-y-auto">
              {ledgerData.loading ? (
                <div className="text-center py-8 text-gray-500">加载中...</div>
              ) : (
                <>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-blue-900">导入批次明细</h4>
                      <span className="text-xs text-blue-700">共 {ledgerData.batchDetails.length} 条</span>
                    </div>
                    {ledgerData.batchDetails.length > 0 ? (
                      <div className="space-y-2">
                        {ledgerData.batchDetails.map((bd) => (
                          <div key={bd.id} className="bg-white rounded p-3 text-sm border border-blue-100">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-gray-500">批次：</span>
                                <span className="font-medium">{bd.batch_import?.batch_no || '-'}</span>
                                <span className="text-gray-400">|</span>
                                <span className="text-gray-500">行号：</span>
                                <span>{bd.line_no}</span>
                              </div>
                              <span className={`px-2 py-0.5 text-xs font-medium rounded ${STATUS_COLOR[bd.status]}`}>
                                {bd.status_display || STATUS_MAP[bd.status]}
                              </span>
                            </div>
                            {bd.row_data && Object.keys(bd.row_data).length > 0 && (
                              <div className="mt-2 text-xs text-gray-600 bg-gray-50 p-2 rounded">
                                原始数据：{JSON.stringify(bd.row_data)}
                              </div>
                            )}
                            {bd.batch_import && onSelectBatch && (
                              <button
                                onClick={() => onSelectBatch(bd.batch_import.id)}
                                className="mt-2 text-xs text-blue-600 hover:underline"
                              >
                                查看批次详情 →
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-blue-700 text-center py-2">暂无批次明细</div>
                    )}
                  </div>

                  <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-orange-900">差异记录</h4>
                      <span className="text-xs text-orange-700">共 {ledgerData.variances.length} 条</span>
                    </div>
                    {ledgerData.variances.length > 0 ? (
                      <div className="space-y-3">
                        {ledgerData.variances.map((v) => (
                          <div key={v.id} className="bg-white rounded p-3 text-sm border border-orange-100">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="px-2 py-0.5 text-xs font-medium bg-orange-100 text-orange-700 rounded">
                                {VARIANCE_TYPE_MAP[v.variance_type] || v.variance_type}
                              </span>
                              <span className="text-gray-600">字段：{v.field_name}</span>
                              {v.resolved ? (
                                <span className="px-2 py-0.5 text-xs font-medium bg-green-100 text-green-700 rounded">
                                  已解决
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded">
                                  待处置
                                </span>
                              )}
                            </div>
                            <p className="text-gray-700 mb-2">{v.description}</p>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-red-50 p-2 rounded">
                                <span className="text-red-600 font-medium">原值：</span>
                                <span>{v.old_value || '-'}</span>
                              </div>
                              <div className="bg-green-50 p-2 rounded">
                                <span className="text-green-600 font-medium">新值：</span>
                                <span>{v.new_value || '-'}</span>
                              </div>
                            </div>
                            {v.resolved && (
                              <div className="mt-2 text-xs bg-gray-50 rounded p-2 space-y-1">
                                <div className="flex flex-wrap gap-3">
                                  <span>
                                    处置方式：<span className={`px-1.5 py-0.5 rounded ${DISPOSITION_COLOR[v.resolution]}`}>
                                      {DISPOSITION_MAP[v.resolution]}
                                    </span>
                                  </span>
                                  <span>处置人：<span className="text-gray-900 font-medium">{v.disposed_by_name || v.resolved_by_name}</span></span>
                                  <span>处置时间：<span className="text-gray-900">{v.disposed_at || v.resolved_at}</span></span>
                                  <span>批次行号：<span className="text-gray-900 font-mono">#{v.batch_detail_summary?.line_no ?? '-'}</span></span>
                                </div>
                                {v.related_warnings_summary && (
                                  <div className="flex flex-wrap gap-3 pt-1 border-t border-gray-200">
                                    <span>处置前预警单：<span className="text-gray-900">{v.related_warnings_summary.original_warning_no || '-'}</span></span>
                                    <span>处置后预警单：<span className="text-gray-900 font-medium">{v.related_warnings_summary.new_warning_no || v.related_warnings_summary.original_warning_no || '-'}</span></span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-orange-700 text-center py-2">暂无差异记录</div>
                    )}
                  </div>

                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-yellow-900">重复拦截记录</h4>
                      <span className="text-xs text-yellow-700">共 {ledgerData.duplicates.length} 条</span>
                    </div>
                    {ledgerData.duplicates.length > 0 ? (
                      <div className="space-y-3">
                        {ledgerData.duplicates.map((d) => (
                          <div key={d.id} className="bg-white rounded p-3 text-sm border border-yellow-100">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="px-2 py-0.5 text-xs font-medium bg-yellow-100 text-yellow-700 rounded">
                                {d.duplicate_rule_display || d.duplicate_rule}
                              </span>
                              {d.disposition ? (
                                <span className={`px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[d.disposition]}`}>
                                  {DISPOSITION_MAP[d.disposition]}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded">
                                  待处置
                                </span>
                              )}
                            </div>
                            <p className="text-gray-700 mb-2">
                              <span className="font-medium">重复字段：</span>{d.duplicate_field}
                            </p>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-blue-50 p-2 rounded">
                                <div className="text-blue-600 font-medium mb-1">现有预警单</div>
                                <div className="text-gray-900">{d.existing_risk_warning?.warning_no || '-'}</div>
                                <div className="text-gray-600">{d.existing_risk_warning?.customer_name || '-'}</div>
                              </div>
                              <div className="bg-orange-50 p-2 rounded">
                                <div className="text-orange-600 font-medium mb-1">待导入数据</div>
                                <div className="text-gray-900">{d.incoming_customer_name || '-'}</div>
                                <div className="text-gray-600">{d.incoming_warning_type || '-'}</div>
                              </div>
                            </div>
                            {d.disposition && (
                              <div className="mt-2 text-xs bg-gray-50 rounded p-2 space-y-1">
                                <div className="flex flex-wrap gap-3">
                                  <span>
                                    处置方式：<span className={`px-1.5 py-0.5 rounded ${DISPOSITION_COLOR[d.disposition]}`}>
                                      {DISPOSITION_MAP[d.disposition]}
                                    </span>
                                  </span>
                                  <span>处置人：<span className="text-gray-900 font-medium">{d.disposed_by_name || d.processed_by_name}</span></span>
                                  <span>处置时间：<span className="text-gray-900">{d.disposed_at || d.processed_at}</span></span>
                                  <span>批次行号：<span className="text-gray-900 font-mono">#{d.batch_detail_summary?.line_no ?? '-'}</span></span>
                                </div>
                                {d.related_warnings_summary && (
                                  <div className="flex flex-wrap gap-3 pt-1 border-t border-gray-200">
                                    <span>处置前预警单：<span className="text-gray-900">{d.related_warnings_summary.original_warning_no || '-'}</span></span>
                                    <span>处置后预警单：<span className="text-gray-900 font-medium">{d.related_warnings_summary.new_warning_no || d.related_warnings_summary.original_warning_no || '-'}</span></span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-yellow-700 text-center py-2">暂无重复拦截记录</div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {canEdit && !editing && (
            <button className="btn" onClick={() => {
              setEditForm({ evidence: warning.evidence, exception_reason: warning.exception_reason })
              setEditing(true)
            }}>
              编辑补正
            </button>
          )}
          {canResubmit && (
            <button className="btn btn-primary" onClick={handleResubmit}>
              重新提交
            </button>
          )}
          {canDispatch && (
            <button className="btn btn-primary" onClick={() => setShowDispatch(true)}>
              派发
            </button>
          )}
          {canProcess && warning.current_queue === 'risk_control' && (
            <button className="btn btn-success" onClick={() => handleProcess('approve')}>
              审核通过
            </button>
          )}
          {canProcess && warning.current_queue === 'funds_manager' && role === 'auditor' && (
            <button className="btn btn-success" onClick={() => handleProcess('verify')}>
              核验通过
            </button>
          )}
          {canReturn && (
            <button className="btn btn-danger" onClick={() => setShowReturn(true)}>
              退回补正
            </button>
          )}
          {canReview && (
            <>
              <button className="btn btn-danger" onClick={() => handleReview('return')}>
                复核退回
              </button>
              <button className="btn btn-success" onClick={() => {
                if (confirm('确认复核通过并归档？')) handleReview('approve')
              }}>
                复核归档
              </button>
            </>
          )}
          <button className="btn" onClick={onClose}>关闭</button>
        </div>
      </div>

      {showDispatch && (
        <div className="modal-overlay" onClick={() => setShowDispatch(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>派发预警单</h3>
              <button className="modal-close" onClick={() => setShowDispatch(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>派发到队列</label>
                <select value={dispatchQueue} onChange={e => setDispatchQueue(e.target.value)}>
                  <option value="customer_ops">客户运营补齐材料</option>
                  <option value="risk_control">风控审核办理</option>
                  <option value="funds_manager">资金经理收口</option>
                </select>
              </div>
              <div className="form-group">
                <label>派发备注</label>
                <textarea value={dispatchComment} onChange={e => setDispatchComment(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowDispatch(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleDispatch}>确认派发</button>
            </div>
          </div>
        </div>
      )}

      {showReturn && (
        <div className="modal-overlay" onClick={() => setShowReturn(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>退回补正</h3>
              <button className="modal-close" onClick={() => setShowReturn(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>退回原因</label>
                <textarea
                  value={returnReason}
                  onChange={e => setReturnReason(e.target.value)}
                  placeholder="请说明退回原因..."
                />
              </div>
              <div className="form-group">
                <label>补充说明</label>
                <textarea value={returnComment} onChange={e => setReturnComment(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowReturn(false)}>取消</button>
              <button className="btn btn-danger" onClick={handleReturn}>确认退回</button>
            </div>
          </div>
        </div>
      )}

      {showAuditNote && (
        <div className="modal-overlay" onClick={() => setShowAuditNote(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>添加审计备注</h3>
              <button className="modal-close" onClick={() => setShowAuditNote(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>备注内容</label>
                <textarea
                  value={auditNote}
                  onChange={e => setAuditNote(e.target.value)}
                  placeholder="请输入备注内容..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowAuditNote(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleAuditNote}>添加</button>
            </div>
          </div>
        </div>
      )}

      {showException && (
        <div className="modal-overlay" onClick={() => setShowException(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>添加异常原因</h3>
              <button className="modal-close" onClick={() => setShowException(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>异常类型</label>
                <select value={exceptionType} onChange={e => setExceptionType(e.target.value)}>
                  <option value="material_missing">缺材料</option>
                  <option value="overdue">超时逾期</option>
                  <option value="returned">退回补正</option>
                  <option value="status_conflict">状态冲突</option>
                </select>
              </div>
              <div className="form-group">
                <label>异常描述</label>
                <textarea
                  value={exceptionDesc}
                  onChange={e => setExceptionDesc(e.target.value)}
                  placeholder="请详细描述异常情况..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowException(false)}>取消</button>
              <button className="btn btn-warning" onClick={handleAddException}>添加</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default WarningDetail

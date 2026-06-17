import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import Layout from '../components/Layout'
import { orderApi } from '../utils/api'
import { useAuth } from '../context/AuthContext'

const statusLabels = {
  draft: '草稿',
  pending_submit: '待提交',
  submitted: '已提交',
  in_purchase: '购药中',
  purchase_completed: '购药完成',
  in_reminder: '用药提醒中',
  reminder_completed: '用药提醒完成',
  in_followup: '回访登记中',
  followup_completed: '回访完成',
  returned: '已退回',
  reviewing: '复核中',
  archived: '已归档',
  overdue: '已逾期',
}

const warningLabels = {
  normal: '正常',
  near_due: '临期',
  overdue: '逾期',
}

const stageLabels = {
  registration: '登记阶段',
  purchase: '购药阶段',
  reminder: '用药提醒阶段',
  followup: '回访登记阶段',
  review: '复核阶段',
  archived: '已归档',
}

export default function OrderDetailPage({ id }) {
  const { user, hasRole } = useAuth()
  const [order, setOrder] = useState(null)
  const [auditRemarks, setAuditRemarks] = useState([])
  const [processingRecords, setProcessingRecords] = useState([])
  const [attachments, setAttachments] = useState([])
  const [exceptions, setExceptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('info')
  const [remark, setRemark] = useState('')
  const [showRemarkModal, setShowRemarkModal] = useState(false)
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const [purchaseInfo, setPurchaseInfo] = useState('')
  const [showPurchaseModal, setShowPurchaseModal] = useState(false)
  const [reminderInfo, setReminderInfo] = useState('')
  const [showReminderModal, setShowReminderModal] = useState(false)
  const [followupInfo, setFollowupInfo] = useState('')
  const [showFollowupModal, setShowFollowupModal] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState('')
  const [forbidden, setForbidden] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editForm, setEditForm] = useState({
    diagnosis: '',
    medications: '',
    member_phone: '',
    due_date: '',
  })

  const storeRoleList = ['registration_clerk', 'store_clerk', 'pharmacist']

  const canAccess = (order) => {
    if (!order || !user) return false
    if (user.role === 'review_manager') return true
    if (user.role === 'area_manager' || user.role === 'audit_supervisor') {
      return order.area_id === user.area_id
    }
    if (storeRoleList.includes(user.role)) {
      return order.store_id === user.store_id
    }
    return true
  }

  const loadDetail = async () => {
    setLoading(true)
    setForbidden(false)
    try {
      const [orderData, auditData, recordsData, attachmentsData, exceptionsData] = await Promise.all([
        orderApi.getDetail(id),
        orderApi.getAuditRemarks(id),
        orderApi.getProcessingRecords(id),
        orderApi.getAttachments(id),
        orderApi.getExceptions(id),
      ])
      setOrder(orderData)
      setAuditRemarks(auditData)
      setProcessingRecords(recordsData)
      setAttachments(attachmentsData)
      setExceptions(exceptionsData)
      setPurchaseInfo(orderData.purchase_info || '')
      setReminderInfo(orderData.reminder_info || '')
      setFollowupInfo(orderData.followup_info || '')
    } catch (err) {
      console.error('加载详情失败:', err)
      if (err.response?.status === 403) {
        setForbidden(true)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDetail()
  }, [id])

  const handleSubmit = async () => {
    if (!remark) {
      setError('请输入备注')
      return
    }
    setActionLoading(true)
    try {
      await orderApi.submit(id, { remark, version: order.version })
      setShowRemarkModal(false)
      setRemark('')
      setError('')
      loadDetail()
    } catch (err) {
      if (err.response?.status === 409) {
        setError('并发冲突：数据已被修改，请刷新后重试')
      } else {
        setError(err.response?.data?.error || '提交失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleStartPurchase = async () => {
    setActionLoading(true)
    try {
      await orderApi.startPurchase(id, { remark: '开始购药办理', version: order.version })
      loadDetail()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCompletePurchase = async () => {
    if (!purchaseInfo) {
      alert('请填写购药信息')
      return
    }
    setActionLoading(true)
    try {
      await orderApi.completePurchase(id, { purchase_info: purchaseInfo, version: order.version })
      setShowPurchaseModal(false)
      loadDetail()
    } catch (err) {
      if (err.response?.status === 409) {
        alert('并发冲突：数据已被修改，请刷新后重试')
      } else {
        alert(err.response?.data?.error || '操作失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleStartReminder = async () => {
    setActionLoading(true)
    try {
      await orderApi.startReminder(id, { remark: '开始用药提醒', version: order.version })
      loadDetail()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCompleteReminder = async () => {
    if (!reminderInfo) {
      alert('请填写用药提醒信息')
      return
    }
    setActionLoading(true)
    try {
      await orderApi.completeReminder(id, { reminder_info: reminderInfo, version: order.version })
      setShowReminderModal(false)
      loadDetail()
    } catch (err) {
      if (err.response?.status === 409) {
        alert('并发冲突：数据已被修改，请刷新后重试')
      } else {
        alert(err.response?.data?.error || '操作失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleStartFollowup = async () => {
    setActionLoading(true)
    try {
      await orderApi.startFollowup(id, { remark: '开始回访登记', version: order.version })
      loadDetail()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCompleteFollowup = async () => {
    if (!followupInfo) {
      alert('请填写回访信息')
      return
    }
    setActionLoading(true)
    try {
      await orderApi.completeFollowup(id, { followup_info: followupInfo, version: order.version })
      setShowFollowupModal(false)
      loadDetail()
    } catch (err) {
      if (err.response?.status === 409) {
        alert('并发冲突：数据已被修改，请刷新后重试')
      } else {
        alert(err.response?.data?.error || '操作失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleReturn = async () => {
    if (!returnReason) {
      alert('请输入退回原因')
      return
    }
    setActionLoading(true)
    try {
      await orderApi.returnOrder(id, { remark: returnReason, version: order.version })
      setShowReturnModal(false)
      setReturnReason('')
      loadDetail()
    } catch (err) {
      if (err.response?.status === 409) {
        alert('并发冲突：数据已被修改，请刷新后重试')
      } else {
        alert(err.response?.data?.error || '操作失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleReview = async () => {
    setActionLoading(true)
    try {
      await orderApi.review(id, { remark: '开始复核', version: order.version })
      loadDetail()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleArchive = async () => {
    if (!confirm('确认归档此会员用药单吗？归档后不可修改。')) return
    setActionLoading(true)
    try {
      await orderApi.archive(id, { remark: '复核完成，归档', version: order.version })
      loadDetail()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleAddRemark = async () => {
    if (!remark) {
      alert('请输入备注内容')
      return
    }
    try {
      await orderApi.addRemark(id, { action: '添加备注', remark, version: order.version })
      setShowRemarkModal(false)
      setRemark('')
      loadDetail()
    } catch (err) {
      alert(err.response?.data?.error || '添加失败')
    }
  }

  const handleEditSave = async () => {
    setActionLoading(true)
    try {
      await orderApi.updateOrder(id, {
        diagnosis: editForm.diagnosis,
        medications: editForm.medications,
        member_phone: editForm.member_phone,
        due_date: editForm.due_date,
        version: order.version,
      })
      setShowEditModal(false)
      setError('')
      loadDetail()
    } catch (err) {
      if (err.response?.status === 403) {
        setError('您无权修改该门店/区域的单据')
      } else if (err.response?.status === 409) {
        setError('并发冲突，请刷新后重试')
      } else {
        setError(err.response?.data?.error || '保存失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const getStageStatus = (stage) => {
    if (!order) return 'pending'
    const stageOrder = ['registration', 'purchase', 'reminder', 'followup', 'review', 'archived']
    const currentIndex = stageOrder.indexOf(order.current_stage)
    const stageIndex = stageOrder.indexOf(stage)

    if (stageIndex < currentIndex) return 'done'
    if (stageIndex === currentIndex) return 'current'
    return 'pending'
  }

  const hasAccess = canAccess(order)

  const canEdit = hasAccess && hasRole('registration_clerk') && 
    (order?.status === 'pending_submit' || order?.status === 'returned' || order?.status === 'draft')
  const canSubmit = hasAccess && hasRole('registration_clerk') && 
    (order?.status === 'pending_submit' || order?.status === 'returned')
  const canStartPurchase = hasAccess && hasRole(['audit_supervisor', 'store_clerk']) && order?.status === 'submitted'
  const canCompletePurchase = hasAccess && hasRole(['audit_supervisor', 'store_clerk']) && order?.status === 'in_purchase'
  const canStartReminder = hasAccess && hasRole(['pharmacist', 'audit_supervisor']) && order?.status === 'purchase_completed'
  const canCompleteReminder = hasAccess && hasRole(['pharmacist', 'audit_supervisor']) && order?.status === 'in_reminder'
  const canStartFollowup = hasAccess && hasRole(['audit_supervisor', 'store_clerk']) && order?.status === 'reminder_completed'
  const canCompleteFollowup = hasAccess && hasRole(['audit_supervisor', 'store_clerk']) && order?.status === 'in_followup'
  const canReturn = hasAccess && hasRole(['audit_supervisor', 'review_manager']) && 
    ['submitted', 'in_purchase', 'purchase_completed', 'in_reminder', 'reminder_completed', 'in_followup', 'followup_completed', 'reviewing'].includes(order?.status)
  const canReview = hasAccess && hasRole('review_manager') && order?.status === 'followup_completed'
  const canArchive = hasAccess && hasRole('review_manager') && order?.status === 'reviewing'

  if (loading) {
    return (
      <Layout>
        <div className="loading">加载中...</div>
      </Layout>
    )
  }

  if (forbidden) {
    return (
      <Layout>
        <div className="empty-state" style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#fafafa' }}>
          <div style={{ fontSize: '72px', marginBottom: '16px' }}>🔒</div>
          <div style={{ fontSize: '18px', fontWeight: '500', color: '#333', marginBottom: '8px' }}>
            您无权查看该门店/区域的单据
          </div>
          <div style={{ color: '#999', marginBottom: '24px' }}>
            该单据属于其他门店或区域，请联系管理员获取权限
          </div>
          <button className="btn btn-primary" onClick={() => route('/orders')}>
            ← 返回列表
          </button>
        </div>
      </Layout>
    )
  }

  if (!order) {
    return (
      <Layout>
        <div className="empty-state">会员用药单不存在</div>
      </Layout>
    )
  }

  return (
    <Layout>
      <div className="breadcrumb">
        <a onClick={() => route('/orders')}>会员用药单列表</a>
        <span className="separator">/</span>
        <span>用药单详情</span>
      </div>

      <div className="page-header">
        <h2>
          {order.order_no}
          <span className={`status-tag status-${order.status}`} style={{ marginLeft: '12px' }}>
            {statusLabels[order.status]}
          </span>
          <span className={`warning-tag warning-${order.warning_level}`} style={{ marginLeft: '8px' }}>
            {warningLabels[order.warning_level]}
          </span>
          {!hasAccess && (
            <span className="status-tag status-returned" style={{ marginLeft: '8px' }}>
              🔒 只读
            </span>
          )}
        </h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-default" onClick={loadDetail}>
            刷新
          </button>
          {hasAccess && (
            <button className="btn btn-default" onClick={() => setShowRemarkModal(true)}>
              添加备注
            </button>
          )}
        </div>
      </div>

      <div className="detail-page">
        <div className="detail-main">
          <div className="detail-card">
            <div className="stage-tabs">
              {[
                { key: 'info', label: '基本信息' },
                { key: 'purchase', label: '会员购药' },
                { key: 'reminder', label: '用药提醒' },
                { key: 'followup', label: '回访登记' },
                { key: 'audit', label: '审计记录' },
                { key: 'exceptions', label: '异常记录' },
              ].map((tab) => (
                <div
                  key={tab.key}
                  className={`stage-tab ${activeTab === tab.key ? 'active' : ''} ${getStageStatus(tab.key) === 'done' ? 'done' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </div>
              ))}
            </div>

            <div className="stage-tab-content">
              {activeTab === 'info' && (
                <div>
                  <div className="detail-row">
                    <span className="label">会员编号</span>
                    <span className="value">{order.member_id}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">会员姓名</span>
                    <span className="value">{order.member_name}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">联系电话</span>
                    <span className="value">{order.member_phone}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">所属门店</span>
                    <span className="value">{order.store_name}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">诊断</span>
                    <span className="value">{order.diagnosis}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">用药信息</span>
                    <span className="value" style={{ whiteSpace: 'pre-wrap' }}>{order.medications}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">当前阶段</span>
                    <span className="value">{stageLabels[order.current_stage]}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">到期日期</span>
                    <span className="value">{order.due_date}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">预警级别</span>
                    <span className="value">
                      <span className={`warning-tag warning-${order.warning_level}`}>
                        {warningLabels[order.warning_level]}
                      </span>
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="label">创建人</span>
                    <span className="value">{order.created_by_name}</span>
                  </div>
                  {order.assigned_to_name && (
                    <div className="detail-row">
                      <span className="label">当前办理人</span>
                      <span className="value">{order.assigned_to_name}</span>
                    </div>
                  )}
                  <div className="detail-row">
                    <span className="label">创建时间</span>
                    <span className="value">{new Date(order.created_at).toLocaleString('zh-CN')}</span>
                  </div>
                  <div className="version-info">版本号: v{order.version}</div>
                </div>
              )}

              {activeTab === 'purchase' && (
                <div>
                  <div className="detail-row">
                    <span className="label">购药状态</span>
                    <span className="value">
                      {['in_purchase', 'purchase_completed'].includes(order.status)
                        ? statusLabels[order.status]
                        : '未开始'}
                    </span>
                  </div>
                  {order.purchase_info && (
                    <div className="detail-row">
                      <span className="label">购药信息</span>
                      <span className="value" style={{ whiteSpace: 'pre-wrap' }}>{order.purchase_info}</span>
                    </div>
                  )}
                  {order.status === 'in_purchase' && (
                    <div className="detail-row">
                      <span className="label">办理人</span>
                      <span className="value">{order.assigned_to_name}</span>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'reminder' && (
                <div>
                  <div className="detail-row">
                    <span className="label">提醒状态</span>
                    <span className="value">
                      {['in_reminder', 'reminder_completed'].includes(order.status)
                        ? statusLabels[order.status]
                        : '未开始'}
                    </span>
                  </div>
                  {order.reminder_info && (
                    <div className="detail-row">
                      <span className="label">提醒记录</span>
                      <span className="value" style={{ whiteSpace: 'pre-wrap' }}>{order.reminder_info}</span>
                    </div>
                  )}
                  {order.status === 'in_reminder' && (
                    <div className="detail-row">
                      <span className="label">办理人</span>
                      <span className="value">{order.assigned_to_name}</span>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'followup' && (
                <div>
                  <div className="detail-row">
                    <span className="label">回访状态</span>
                    <span className="value">
                      {['in_followup', 'followup_completed'].includes(order.status)
                        ? statusLabels[order.status]
                        : '未开始'}
                    </span>
                  </div>
                  {order.followup_info && (
                    <div className="detail-row">
                      <span className="label">回访记录</span>
                      <span className="value" style={{ whiteSpace: 'pre-wrap' }}>{order.followup_info}</span>
                    </div>
                  )}
                  {order.status === 'in_followup' && (
                    <div className="detail-row">
                      <span className="label">办理人</span>
                      <span className="value">{order.assigned_to_name}</span>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'audit' && (
                <div>
                  <ul className="audit-list">
                    {auditRemarks.length === 0 ? (
                      <div className="empty-state">暂无审计记录</div>
                    ) : (
                      auditRemarks.map((item) => (
                        <li key={item.id} className="audit-item">
                          <div className="audit-dot"></div>
                          <div className="audit-content">
                            <div className="audit-action">
                              {item.action}
                              {item.from_status && item.to_status && item.from_status !== item.to_status && (
                                <span style={{ fontSize: '12px', color: '#999', marginLeft: '8px' }}>
                                  {statusLabels[item.from_status] || item.from_status} → {statusLabels[item.to_status] || item.to_status}
                                </span>
                              )}
                            </div>
                            <div className="audit-meta">
                              {item.operator_name} · {new Date(item.created_at).toLocaleString('zh-CN')}
                            </div>
                            {item.remark && <div className="audit-remark">{item.remark}</div>}
                          </div>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              )}

              {activeTab === 'exceptions' && (
                <div>
                  {exceptions.length === 0 ? (
                    <div className="empty-state">暂无异常记录</div>
                  ) : (
                    exceptions.map((item) => (
                      <div key={item.id} className="audit-item" style={{ paddingBottom: '16px' }}>
                        <div className="audit-dot" style={{ backgroundColor: '#ff4d4f' }}></div>
                        <div className="audit-content">
                          <div className="audit-action" style={{ color: '#ff4d4f' }}>
                            {item.exception_type === 'returned' ? '退回异常' : item.exception_type}
                            {item.resolved && <span className="status-tag status-purchase_completed" style={{ marginLeft: '8px' }}>已解决</span>}
                          </div>
                          <div className="audit-meta">
                            {item.reported_by_name} · {new Date(item.created_at).toLocaleString('zh-CN')}
                          </div>
                          <div className="audit-remark">{item.description}</div>
                          {item.resolution && (
                            <div className="audit-remark" style={{ background: '#f6ffed', marginTop: '8px' }}>
                              解决方式：{item.resolution}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="detail-card">
            <h3>处理流程</h3>
            <div className="timeline">
              {[
                { stage: 'registration', title: '会员用药登记', desc: '登记员创建并提交用药单' },
                { stage: 'purchase', title: '会员购药', desc: '门店办理购药事宜' },
                { stage: 'reminder', title: '用药提醒', desc: '执业药师进行用药指导提醒' },
                { stage: 'followup', title: '回访登记', desc: '回访用药效果并登记' },
                { stage: 'review', title: '复核归档', desc: '复核负责人审核归档' },
              ].map((item, index) => {
                const status = getStageStatus(item.stage)
                return (
                  <div key={item.stage} className={`timeline-item ${status}`}>
                    <div className="timeline-title">{item.title}</div>
                    <div className="timeline-desc">{item.desc}</div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="sidebar">
          <div className="action-panel">
            <h3>操作</h3>
            <div className="action-buttons">
              {!hasAccess ? (
                <div style={{ color: '#999', fontSize: '13px', textAlign: 'center', padding: '16px 0' }}>
                  <div style={{ fontSize: '32px', marginBottom: '8px' }}>🔒</div>
                  <div>您无权操作此单据</div>
                  <div style={{ fontSize: '12px', marginTop: '4px' }}>该单据不属于您的门店/区域</div>
                </div>
              ) : (
                <>
                  {canEdit && (
                    <button className="btn btn-default" onClick={() => {
                      setEditForm({
                        diagnosis: order.diagnosis || '',
                        medications: order.medications || '',
                        member_phone: order.member_phone || '',
                        due_date: order.due_date || '',
                      })
                      setError('')
                      setShowEditModal(true)
                    }} disabled={actionLoading}>
                      补正修改
                    </button>
                  )}
                  {!canEdit && hasAccess && order && ['pending_submit', 'returned', 'draft'].includes(order.status) && (
                    <button className="btn btn-default" disabled title="需要登记员角色才可补正修改" style={{ opacity: 0.5, cursor: 'not-allowed' }}>
                      补正修改
                    </button>
                  )}
                  {canSubmit && (
                    <button className="btn btn-primary" onClick={() => { setRemark(''); setShowRemarkModal(true) }} disabled={actionLoading}>
                      {order.status === 'returned' ? '重新提交' : '提交'}
                    </button>
                  )}
                  {canStartPurchase && (
                    <button className="btn btn-primary" onClick={handleStartPurchase} disabled={actionLoading}>
                      开始购药
                    </button>
                  )}
                  {canCompletePurchase && (
                    <button className="btn btn-success" onClick={() => setShowPurchaseModal(true)} disabled={actionLoading}>
                      完成购药
                    </button>
                  )}
                  {canStartReminder && (
                    <button className="btn btn-primary" onClick={handleStartReminder} disabled={actionLoading}>
                      开始用药提醒
                    </button>
                  )}
                  {canCompleteReminder && (
                    <button className="btn btn-success" onClick={() => setShowReminderModal(true)} disabled={actionLoading}>
                      完成用药提醒
                    </button>
                  )}
                  {canStartFollowup && (
                    <button className="btn btn-primary" onClick={handleStartFollowup} disabled={actionLoading}>
                      开始回访登记
                    </button>
                  )}
                  {canCompleteFollowup && (
                    <button className="btn btn-success" onClick={() => setShowFollowupModal(true)} disabled={actionLoading}>
                      完成回访登记
                    </button>
                  )}
                  {canReturn && (
                    <button className="btn btn-warning" onClick={() => setShowReturnModal(true)} disabled={actionLoading}>
                      退回
                    </button>
                  )}
                  {canReview && (
                    <button className="btn btn-primary" onClick={handleReview} disabled={actionLoading}>
                      开始复核
                    </button>
                  )}
                  {canArchive && (
                    <button className="btn btn-success" onClick={handleArchive} disabled={actionLoading}>
                      归档
                    </button>
                  )}
                  {!canSubmit && !canStartPurchase && !canCompletePurchase && !canStartReminder &&
                   !canCompleteReminder && !canStartFollowup && !canCompleteFollowup &&
                   !canReturn && !canReview && !canArchive && (
                    <div style={{ color: '#999', fontSize: '13px', textAlign: 'center' }}>
                      您当前角色无可用操作
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="info-panel">
            <h3>责任信息</h3>
            <div className="info-item">
              <span className="label">创建人</span>
              <span className="value">{order.created_by_name}</span>
            </div>
            {order.assigned_to_name && (
              <div className="info-item">
                <span className="label">当前责任人</span>
                <span className="value">{order.assigned_to_name}</span>
              </div>
            )}
            <div className="info-item">
              <span className="label">到期日期</span>
              <span className="value" style={{ color: order.warning_level === 'overdue' ? '#ff4d4f' : order.warning_level === 'near_due' ? '#faad14' : '#333' }}>
                {order.due_date}
              </span>
            </div>
            <div className="info-item">
              <span className="label">预警状态</span>
              <span className="value">
                <span className={`warning-tag warning-${order.warning_level}`}>
                  {warningLabels[order.warning_level]}
                </span>
              </span>
            </div>
          </div>

          <div className="info-panel">
            <h3>附件</h3>
            {attachments.length === 0 ? (
              <div style={{ color: '#999', fontSize: '13px' }}>暂无附件</div>
            ) : (
              attachments.map((att) => (
                <div key={att.id} className="info-item">
                  <span className="label">📎 {att.file_name}</span>
                  <span className="value">{(att.file_size / 1024).toFixed(1)}KB</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showRemarkModal && (
        <div className="modal-overlay" onClick={() => setShowRemarkModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{order.status === 'returned' ? '重新提交' : '提交'}备注</h3>
              <button className="modal-close" onClick={() => setShowRemarkModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>备注说明</label>
                <textarea
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="请输入备注说明"
                  rows={4}
                />
              </div>
              {error && <div className="error-message">{error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => { setShowRemarkModal(false); setError('') }}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleSubmit} disabled={actionLoading}>
                {actionLoading ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReturnModal && (
        <div className="modal-overlay" onClick={() => setShowReturnModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>退回会员用药单</h3>
              <button className="modal-close" onClick={() => setShowReturnModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>退回原因</label>
                <textarea
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="请输入退回原因"
                  rows={4}
                />
              </div>
              <div style={{ fontSize: '13px', color: '#666', background: '#fffbe6', padding: '12px', borderRadius: '4px' }}>
                ⚠️ 退回后单据将返回给登记员，登记员可以修改后重新提交。退回记录将保留在审计日志中。
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowReturnModal(false)}>
                取消
              </button>
              <button className="btn btn-warning" onClick={handleReturn} disabled={actionLoading}>
                {actionLoading ? '退回中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPurchaseModal && (
        <div className="modal-overlay" onClick={() => setShowPurchaseModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>完成购药</h3>
              <button className="modal-close" onClick={() => setShowPurchaseModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>购药信息</label>
                <textarea
                  value={purchaseInfo}
                  onChange={(e) => setPurchaseInfo(e.target.value)}
                  placeholder="请填写购药详情，如：购买药品清单、购药时间、取药人等"
                  rows={5}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowPurchaseModal(false)}>
                取消
              </button>
              <button className="btn btn-success" onClick={handleCompletePurchase} disabled={actionLoading}>
                {actionLoading ? '处理中...' : '确认完成'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReminderModal && (
        <div className="modal-overlay" onClick={() => setShowReminderModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>完成用药提醒</h3>
              <button className="modal-close" onClick={() => setShowReminderModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>用药提醒记录</label>
                <textarea
                  value={reminderInfo}
                  onChange={(e) => setReminderInfo(e.target.value)}
                  placeholder="请填写用药提醒详情，如：提醒时间、会员反馈、注意事项等"
                  rows={5}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowReminderModal(false)}>
                取消
              </button>
              <button className="btn btn-success" onClick={handleCompleteReminder} disabled={actionLoading}>
                {actionLoading ? '处理中...' : '确认完成'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showFollowupModal && (
        <div className="modal-overlay" onClick={() => setShowFollowupModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>完成回访登记</h3>
              <button className="modal-close" onClick={() => setShowFollowupModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>回访登记记录</label>
                <textarea
                  value={followupInfo}
                  onChange={(e) => setFollowupInfo(e.target.value)}
                  placeholder="请填写回访详情，如：回访时间、用药效果、有无不良反应、后续建议等"
                  rows={5}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowFollowupModal(false)}>
                取消
              </button>
              <button className="btn btn-success" onClick={handleCompleteFollowup} disabled={actionLoading}>
                {actionLoading ? '处理中...' : '确认完成'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>补正修改</h3>
              <button className="modal-close" onClick={() => setShowEditModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>诊断</label>
                <input
                  type="text"
                  value={editForm.diagnosis}
                  onChange={(e) => setEditForm({ ...editForm, diagnosis: e.target.value })}
                  placeholder="请输入诊断"
                />
              </div>
              <div className="form-group">
                <label>用药信息</label>
                <textarea
                  value={editForm.medications}
                  onChange={(e) => setEditForm({ ...editForm, medications: e.target.value })}
                  placeholder="请输入用药信息"
                  rows={4}
                />
              </div>
              <div className="form-group">
                <label>联系电话</label>
                <input
                  type="tel"
                  value={editForm.member_phone}
                  onChange={(e) => setEditForm({ ...editForm, member_phone: e.target.value })}
                  placeholder="请输入联系电话"
                />
              </div>
              <div className="form-group">
                <label>到期日期</label>
                <input
                  type="date"
                  value={editForm.due_date}
                  onChange={(e) => setEditForm({ ...editForm, due_date: e.target.value })}
                />
              </div>
              {error && <div className="error-message">{error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => { setShowEditModal(false); setError('') }}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleEditSave} disabled={actionLoading}>
                {actionLoading ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}

'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getUser, ROLES, STATUS_MAP, SCENARIO_MAP, ACTION_MAP } from '@/lib/auth'
import api from '@/lib/api'

const STATUS_BADGE_MAP = {
  pending_signoff: 'badge-warning',
  exception_return: 'badge-danger',
  signoff_completed: 'badge-success',
}

const SCENARIO_BADGE_MAP = {
  smooth: 'badge-success',
  missing_evidence: 'badge-warning',
  overdue: 'badge-danger',
  return_correction: 'badge-info',
  status_conflict: 'badge-secondary',
}

const MOCK_ORDER = {
  id: 'AF-2026-0001',
  order_no: 'AF-2026-0001',
  patent_no: 'ZL202310123456.7',
  patent_name: '一种基于人工智能的图像识别方法',
  applicant: '北京智慧科技有限公司',
  fee_year: 4,
  fee_amount: 1200,
  due_date: '2026-06-28',
  status: 'pending_signoff',
  scenario: 'smooth',
  created_by: '张登记',
  created_at: '2026-06-20 09:15',
  has_evidence: true,
  voucher_no: '',
  remark: '标准缴费流程，已核对金额。',
}

const MOCK_ATTACHMENTS = [
  { id: 1, name: '缴费通知书.pdf', type: 'application/pdf', size: '245KB', uploaded_by: '张登记', uploaded_at: '2026-06-20 09:16', url: '#' },
  { id: 2, name: '专利证书扫描件.jpg', type: 'image/jpeg', size: '1.2MB', uploaded_by: '张登记', uploaded_at: '2026-06-20 09:17', url: '#' },
]

const MOCK_TRACE = [
  { id: 1, time: '2026-06-20 09:15', operator: '张登记', action: 'create', comment: '创建缴费单', audit_note: '系统记录' },
  { id: 2, time: '2026-06-20 09:18', operator: '张登记', action: 'import', comment: '导入附件材料', audit_note: '上传2个附件' },
]

const MOCK_FAIL_REASONS = [
  { id: 1, reason: '凭证编号格式错误', detail: '缴费凭证号位数不足15位', reported_at: '2026-06-19 14:30', reporter: '系统校验' },
]

const MOCK_CORRECTIONS = [
  { id: 1, correction_content: '已补正缴费凭证号，补充完整信息', deadline: '2026-06-22', submitted_by: '张登记', submitted_at: '2026-06-21 10:00', attachments: [{ id: 3, name: '补正说明.docx', size: '56KB' }] },
]

const MOCK_REVIEWS = [
  { id: 1, result: 'pending', review_opinion: '', reviewer: '', reviewed_at: '', archived: false },
]

export default function OrderDetailPage() {
  const params = useParams()
  const router = useRouter()
  const orderId = params?.id

  const [user, setUserState] = useState(null)
  const [order, setOrder] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [trace, setTrace] = useState([])
  const [failReasons, setFailReasons] = useState([])
  const [corrections, setCorrections] = useState([])
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)

  const [showSignoffModal, setShowSignoffModal] = useState(false)
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [showCorrectModal, setShowCorrectModal] = useState(false)
  const [showReviewModal, setShowReviewModal] = useState(false)

  const [signoffComment, setSignoffComment] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [returnDeadline, setReturnDeadline] = useState('')
  const [correctContent, setCorrectContent] = useState('')
  const [correctDeadline, setCorrectDeadline] = useState('')
  const [correctFiles, setCorrectFiles] = useState([])
  const [reviewOpinion, setReviewOpinion] = useState('')
  const [reviewResult, setReviewResult] = useState('pass')
  const [submitting, setSubmitting] = useState(false)

  const fetchAllData = async () => {
    setLoading(true)
    try {
      const res = await api.get(`/api/orders/${orderId}`)
      const data = res.data || {}
      if (data.order) {
        setOrder({
          ...MOCK_ORDER,
          ...data.order,
          created_by: data.created_by_name || data.order.created_by || MOCK_ORDER.created_by,
          created_at: data.order.created_at || MOCK_ORDER.created_at,
        })
        setTrace(data.traces || MOCK_TRACE)
        setAttachments(data.attachments || MOCK_ATTACHMENTS)
        setCorrections(data.corrections || MOCK_CORRECTIONS)
        setReviews(data.reviews || MOCK_REVIEWS)
        setFailReasons(data.failures || MOCK_FAIL_REASONS)
      } else {
        setOrder(MOCK_ORDER)
        setTrace(MOCK_TRACE)
        setAttachments(MOCK_ATTACHMENTS)
        setCorrections(MOCK_CORRECTIONS)
        setReviews(MOCK_REVIEWS)
        setFailReasons(MOCK_FAIL_REASONS)
      }
    } catch {
      setOrder(MOCK_ORDER)
      setTrace(MOCK_TRACE)
      setAttachments(MOCK_ATTACHMENTS)
      setCorrections(MOCK_CORRECTIONS)
      setReviews(MOCK_REVIEWS)
      setFailReasons(MOCK_FAIL_REASONS)
    }
    setLoading(false)
  }

  useEffect(() => {
    const u = getUser()
    setUserState(u)
    fetchAllData()
  }, [orderId])

  const role = user?.role || ''

  const addTrace = async (action, comment) => {
    const newTrace = {
      id: Date.now(),
      time: new Date().toLocaleString('zh-CN'),
      operator: user?.real_name || user?.name || '当前用户',
      action,
      comment,
      audit_note: ACTION_MAP[action] || action,
    }
    setTrace((prev) => [newTrace, ...prev])
  }

  const handleSignoff = async () => {
    if (!signoffComment.trim()) {
      alert('请填写处理意见')
      return
    }
    setSubmitting(true)
    try {
      await api.post(`/api/orders/${orderId}/signoff`, {
        opinion: signoffComment,
        audit_note: '主管办理签收',
      })
      setOrder((prev) => ({ ...prev, status: 'signoff_completed' }))
      addTrace('signoff', signoffComment)
      setShowSignoffModal(false)
      setSignoffComment('')
      fetchAllData()
    } catch {
      setOrder((prev) => ({ ...prev, status: 'signoff_completed' }))
      addTrace('signoff', signoffComment)
      setShowSignoffModal(false)
      setSignoffComment('')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReturn = async () => {
    if (!returnReason.trim() || !returnDeadline) {
      alert('请填写退回原因和补正截止日')
      return
    }
    setSubmitting(true)
    try {
      await api.post(`/api/orders/${orderId}/return`, {
        correction_reason: returnReason,
        correction_deadline: returnDeadline,
        opinion: returnReason,
      })
      setOrder((prev) => ({ ...prev, status: 'exception_return', scenario: 'return_correction' }))
      addTrace('return', `${returnReason}，截止日：${returnDeadline}`)
      setShowReturnModal(false)
      setReturnReason('')
      setReturnDeadline('')
      fetchAllData()
    } catch {
      setOrder((prev) => ({ ...prev, status: 'exception_return', scenario: 'return_correction' }))
      addTrace('return', `${returnReason}，截止日：${returnDeadline}`)
      setShowReturnModal(false)
      setReturnReason('')
      setReturnDeadline('')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCorrect = async () => {
    if (!correctContent.trim()) {
      alert('请填写补正内容')
      return
    }
    const pendingCorrection = corrections.find((c) => c.status === 'pending')
    if (!pendingCorrection) {
      alert('未找到待处理的补正记录')
      return
    }
    setSubmitting(true)
    try {
      await api.post(`/api/orders/${orderId}/correct`, {
        correction_id: pendingCorrection.id,
        correction_content: correctContent,
      })
      setOrder((prev) => ({ ...prev, status: 'pending_signoff' }))
      addTrace('correct', correctContent)
      setCorrections((prev) => [
        {
          id: Date.now(),
          correction_content: correctContent,
          deadline: correctDeadline || pendingCorrection.deadline,
          submitted_by: user?.real_name || user?.name,
          submitted_at: new Date().toLocaleString('zh-CN'),
          attachments: correctFiles.map((f, i) => ({ id: i + 100, name: f.name, size: '上传中' })),
        },
        ...prev,
      ])
      setShowCorrectModal(false)
      setCorrectContent('')
      setCorrectDeadline('')
      setCorrectFiles([])
      fetchAllData()
    } catch {
      setOrder((prev) => ({ ...prev, status: 'pending_signoff' }))
      addTrace('correct', correctContent)
      setCorrections((prev) => [
        {
          id: Date.now(),
          correction_content: correctContent,
          deadline: correctDeadline || pendingCorrection.deadline,
          submitted_by: user?.real_name || user?.name,
          submitted_at: new Date().toLocaleString('zh-CN'),
          attachments: correctFiles.map((f, i) => ({ id: i + 100, name: f.name, size: '上传中' })),
        },
        ...prev,
      ])
      setShowCorrectModal(false)
      setCorrectContent('')
      setCorrectDeadline('')
      setCorrectFiles([])
    } finally {
      setSubmitting(false)
    }
  }

  const handleReview = async () => {
    if (!reviewOpinion.trim()) {
      alert('请填写复核意见')
      return
    }
    setSubmitting(true)
    const action = reviewResult === 'pass' ? 'archive' : 'reject'
    try {
      await api.post(`/api/orders/${orderId}/review`, {
        review_opinion: reviewOpinion,
        review_result: reviewResult,
      })
      addTrace(action, reviewOpinion)
      setReviews((prev) => [
        {
          id: Date.now(),
          result: reviewResult,
          review_opinion: reviewOpinion,
          reviewer: user?.real_name || user?.name,
          reviewed_at: new Date().toLocaleString('zh-CN'),
          archived: reviewResult === 'pass',
        },
        ...prev,
      ])
      setShowReviewModal(false)
      setReviewOpinion('')
      setReviewResult('pass')
      fetchAllData()
    } catch {
      addTrace(action, reviewOpinion)
      setReviews((prev) => [
        {
          id: Date.now(),
          result: reviewResult,
          review_opinion: reviewOpinion,
          reviewer: user?.real_name || user?.name,
          reviewed_at: new Date().toLocaleString('zh-CN'),
          archived: reviewResult === 'pass',
        },
        ...prev,
      ])
      setShowReviewModal(false)
      setReviewOpinion('')
      setReviewResult('pass')
    } finally {
      setSubmitting(false)
    }
  }

  const renderActions = () => {
    if (!order) return null
    const status = order.status

    if (role === 'registrar') {
      if (status === 'exception_return') {
        return (
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              className="btn btn-primary"
              onClick={() => setShowCorrectModal(true)}
            >
              ✏️ 提交补正
            </button>
          </div>
        )
      }
    }

    if (role === 'supervisor') {
      if (status === 'pending_signoff') {
        return (
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              className="btn btn-primary"
              onClick={() => setShowSignoffModal(true)}
            >
              ✅ 办理签收
            </button>
            <button
              className="btn btn-danger"
              onClick={() => setShowReturnModal(true)}
            >
              ↩️ 退回补正
            </button>
          </div>
        )
      }
    }

    if (role === 'reviewer') {
      if (status === 'signoff_completed') {
        return (
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              className="btn btn-primary"
              onClick={() => setShowReviewModal(true)}
            >
              📋 复核归档
            </button>
          </div>
        )
      }
    }

    return (
      <div style={{
        padding: '14px 20px',
        background: '#f8fafc',
        borderRadius: '8px',
        border: '1px dashed #e2e8f0',
        color: '#64748b',
        fontSize: '13px',
      }}>
        ⚠️ 当前角色（{ROLES[role] || role}）在此状态下无操作权限
      </div>
    )
  }

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || [])
    setCorrectFiles((prev) => [...prev, ...files])
  }

  const removeFile = (index) => {
    setCorrectFiles((prev) => prev.filter((_, i) => i !== index))
  }

  if (loading || !order) {
    return (
      <div className="empty-state" style={{ height: '50vh' }}>
        <div className="empty-state-icon">⏳</div>
        <div className="empty-state-title">加载中...</div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-title">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
            <button
              className="btn btn-outline"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={() => router.back()}
            >
              ← 返回
            </button>
            <h2 className="page-title-text" style={{ display: 'inline' }}>
              年费缴纳单详情
              <span
                className="badge badge-primary"
                style={{ marginLeft: '10px', fontSize: '11px' }}
              >
                {order.order_no || order.id}
              </span>
              <span
                className={`badge ${STATUS_BADGE_MAP[order.status] || 'badge-secondary'}`}
                style={{ marginLeft: '8px', fontSize: '11px' }}
              >
                {STATUS_MAP[order.status] || order.status}
              </span>
              <span
                className={`badge ${SCENARIO_BADGE_MAP[order.scenario] || 'badge-secondary'}`}
                style={{ marginLeft: '8px', fontSize: '11px' }}
              >
                {SCENARIO_MAP[order.scenario] || order.scenario}
              </span>
            </h2>
          </div>
          <div style={{ fontSize: '13px', color: '#64748b', marginLeft: '76px' }}>
            创建人：{order.created_by} · 创建时间：{order.created_at}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="card">
            <div className="card-header">
              <div className="card-title">📄 基本信息</div>
            </div>
            <div className="card-body">
              <div className="detail-row">
                <div className="detail-row-label">缴纳单号</div>
                <div className="detail-row-value" style={{ fontFamily: 'monospace', color: '#2563eb' }}>
                  {order.order_no || order.id}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">专利号</div>
                <div className="detail-row-value" style={{ fontFamily: 'monospace' }}>
                  {order.patent_no}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">发明名称</div>
                <div className="detail-row-value">{order.patent_name}</div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">申请人</div>
                <div className="detail-row-value">{order.applicant}</div>
              </div>
              {order.remark && (
                <div className="detail-row">
                  <div className="detail-row-label">备注</div>
                  <div className="detail-row-value">{order.remark}</div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">💰 缴费信息</div>
            </div>
            <div className="card-body">
              <div className="detail-row">
                <div className="detail-row-label">缴费年度</div>
                <div className="detail-row-value">第 {order.fee_year} 年年费</div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">应缴金额</div>
                <div className="detail-row-value" style={{ color: '#dc2626', fontWeight: '600', fontSize: '18px' }}>
                  ¥ {(order.fee_amount || 0).toLocaleString()}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">缴费截止日</div>
                <div className="detail-row-value">
                  {order.due_date}
                  {(() => {
                    const days = Math.ceil((new Date(order.due_date) - new Date()) / (1000 * 60 * 60 * 24))
                    if (days < 0) {
                      return <span className="badge badge-danger" style={{ marginLeft: '8px' }}>已逾期 {Math.abs(days)} 天</span>
                    } else if (days <= 7) {
                      return <span className="badge badge-warning" style={{ marginLeft: '8px' }}>剩余 {days} 天</span>
                    } else {
                      return <span className="badge badge-success" style={{ marginLeft: '8px' }}>剩余 {days} 天</span>
                    }
                  })()}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">缴费凭证</div>
                <div className="detail-row-value">
                  {order.has_evidence ? (
                    <span className="badge badge-success">已上传</span>
                  ) : (
                    <span className="badge badge-warning">缺失</span>
                  )}
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-row-label">凭证号</div>
                <div className="detail-row-value" style={{ fontFamily: 'monospace' }}>
                  {order.voucher_no || <span style={{ color: '#94a3b8' }}>未回填</span>}
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">📎 附件列表</div>
            </div>
            <div className="card-body">
              {attachments.length === 0 ? (
                <div className="empty-state" style={{ padding: '20px' }}>
                  <div className="empty-state-title">暂无附件</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        background: '#f8fafc',
                        borderRadius: '8px',
                        border: '1px solid #f1f5f9',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: '40px', height: '40px',
                          borderRadius: '8px',
                          background: '#dbeafe',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '18px',
                        }}>
                          📄
                        </div>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: '500', color: '#0f172a' }}>
                            {att.name}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            {att.size} · {att.uploaded_by} · {att.uploaded_at}
                          </div>
                        </div>
                      </div>
                      <a href={att.url || '#'} className="btn btn-outline" style={{ padding: '6px 12px', fontSize: '12px' }}>
                        查看
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">🔄 处理轨迹</div>
            </div>
            <div className="card-body">
              {trace.length === 0 ? (
                <div className="empty-state" style={{ padding: '20px' }}>
                  <div className="empty-state-title">暂无处理记录</div>
                </div>
              ) : (
                <div style={{ position: 'relative', paddingLeft: '24px' }}>
                  {trace.map((t, idx) => (
                    <div
                      key={t.id}
                      style={{
                        position: 'relative',
                        paddingBottom: idx < trace.length - 1 ? '20px' : '0',
                      }}
                    >
                      <div style={{
                        position: 'absolute',
                        left: '-24px',
                        top: '4px',
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        background: idx === 0 ? '#2563eb' : '#cbd5e1',
                        border: '3px solid #fff',
                        boxShadow: '0 0 0 1px #e2e8f0',
                      }} />
                      {idx < trace.length - 1 && (
                        <div style={{
                          position: 'absolute',
                          left: '-18px',
                          top: '18px',
                          width: '2px',
                          height: 'calc(100% - 18px)',
                          background: '#e2e8f0',
                        }} />
                      )}
                      <div style={{
                        padding: '12px 16px',
                        background: '#f8fafc',
                        borderRadius: '8px',
                        border: '1px solid #f1f5f9',
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                              {ACTION_MAP[t.action] || t.action}
                            </span>
                            <span style={{ fontSize: '12px', fontWeight: '500', color: '#0f172a' }}>
                              {t.operator}
                            </span>
                          </div>
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>{t.time}</span>
                        </div>
                        {t.comment && (
                          <div style={{ fontSize: '13px', color: '#334155', marginBottom: '4px' }}>
                            意见：{t.comment}
                          </div>
                        )}
                        {t.audit_note && (
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            审计备注：{t.audit_note}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="card">
            <div className="card-header">
              <div className="card-title">⚡ 操作区</div>
            </div>
            <div className="card-body">
              {renderActions()}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">❌ 失败原因</div>
            </div>
            <div className="card-body">
              {failReasons.length === 0 ? (
                <div style={{ fontSize: '12px', color: '#94a3b8', textAlign: 'center', padding: '12px' }}>
                  无失败记录
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {failReasons.map((fr) => (
                    <div
                      key={fr.id}
                      style={{
                        padding: '12px',
                        background: '#fef2f2',
                        borderRadius: '8px',
                        border: '1px solid #fecaca',
                      }}
                    >
                      <div style={{ fontSize: '13px', fontWeight: '500', color: '#991b1b', marginBottom: '4px' }}>
                        ⚠️ {fr.reason}
                      </div>
                      <div style={{ fontSize: '12px', color: '#7f1d1d', marginBottom: '4px' }}>
                        {fr.detail}
                      </div>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                        {fr.reporter} · {fr.reported_at}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">✏️ 补正记录</div>
            </div>
            <div className="card-body">
              {corrections.length === 0 ? (
                <div style={{ fontSize: '12px', color: '#94a3b8', textAlign: 'center', padding: '12px' }}>
                  无补正记录
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {corrections.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: '12px',
                        background: '#f0fdf4',
                        borderRadius: '8px',
                        border: '1px solid #bbf7d0',
                      }}
                    >
                      <div style={{ fontSize: '12px', color: '#166534', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{c.submitted_by}</span>
                        <span>{c.submitted_at}</span>
                      </div>
                      <div style={{ fontSize: '13px', color: '#14532d', marginBottom: '4px' }}>
                        {c.correction_content}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '4px' }}>
                        截止日：{c.deadline}
                      </div>
                      {c.attachments && c.attachments.length > 0 && (
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          附件：{c.attachments.map((a) => a.name).join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">📋 复核归档</div>
            </div>
            <div className="card-body">
              {reviews.filter((r) => r.reviewer).length === 0 ? (
                <div style={{ fontSize: '12px', color: '#94a3b8', textAlign: 'center', padding: '12px' }}>
                  暂无复核记录
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {reviews.filter((r) => r.reviewer).map((r) => (
                    <div
                      key={r.id}
                      style={{
                        padding: '12px',
                        background: r.archived ? '#eff6ff' : '#fef3c7',
                        borderRadius: '8px',
                        border: `1px solid ${r.archived ? '#bfdbfe' : '#fde68a'}`,
                      }}
                    >
                      <div style={{ fontSize: '12px', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: '500', color: r.archived ? '#1e40af' : '#92400e' }}>
                          {r.archived ? '✅ 已归档' : '❌ 已驳回'}
                        </span>
                        <span style={{ color: '#64748b' }}>{r.reviewed_at}</span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', marginBottom: '4px' }}>
                        复核人：{r.reviewer}
                      </div>
                      <div style={{ fontSize: '12px', color: '#334155' }}>
                        意见：{r.review_opinion}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showSignoffModal && (
        <Modal title="办理签收" onClose={() => setShowSignoffModal(false)}>
          <div className="form-group">
            <label className="form-label">处理意见 *</label>
            <textarea
              className="form-textarea"
              rows={4}
              value={signoffComment}
              onChange={(e) => setSignoffComment(e.target.value)}
              placeholder="请输入签收处理意见，确认缴费信息无误..."
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                resize: 'vertical',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
            <button className="btn btn-outline" onClick={() => setShowSignoffModal(false)} disabled={submitting}>
              取消
            </button>
            <button className="btn btn-primary" onClick={handleSignoff} disabled={submitting}>
              {submitting ? '提交中...' : '确认签收'}
            </button>
          </div>
        </Modal>
      )}

      {showReturnModal && (
        <Modal title="退回补正" onClose={() => setShowReturnModal(false)}>
          <div className="form-group">
            <label className="form-label">退回原因 *</label>
            <textarea
              className="form-textarea"
              rows={4}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="请说明退回原因，需要补正的内容..."
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                resize: 'vertical',
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label">补正截止日 *</label>
            <input
              type="date"
              className="form-input"
              value={returnDeadline}
              onChange={(e) => setReturnDeadline(e.target.value)}
              min={new Date().toISOString().slice(0, 10)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
            <button className="btn btn-outline" onClick={() => setShowReturnModal(false)} disabled={submitting}>
              取消
            </button>
            <button className="btn btn-danger" onClick={handleReturn} disabled={submitting}>
              {submitting ? '提交中...' : '确认退回'}
            </button>
          </div>
        </Modal>
      )}

      {showCorrectModal && (
        <Modal title="提交补正" onClose={() => setShowCorrectModal(false)}>
          <div className="form-group">
            <label className="form-label">补正内容 *</label>
            <textarea
              className="form-textarea"
              rows={4}
              value={correctContent}
              onChange={(e) => setCorrectContent(e.target.value)}
              placeholder="请描述补正的具体内容..."
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                resize: 'vertical',
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label">截止日期 *</label>
            <input
              type="date"
              className="form-input"
              value={correctDeadline}
              onChange={(e) => setCorrectDeadline(e.target.value)}
              min={new Date().toISOString().slice(0, 10)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">上传附件</label>
            <div style={{
              border: '2px dashed #e2e8f0',
              borderRadius: '8px',
              padding: '20px',
              textAlign: 'center',
              cursor: 'pointer',
              marginBottom: '10px',
            }}>
              <input
                type="file"
                multiple
                style={{ display: 'none' }}
                id="correct-file-input"
                onChange={handleFileSelect}
              />
              <label htmlFor="correct-file-input" style={{ cursor: 'pointer', display: 'block' }}>
                <div style={{ fontSize: '28px', marginBottom: '8px' }}>📤</div>
                <div style={{ fontSize: '13px', color: '#475569' }}>点击选择或拖拽文件到此处</div>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>支持 PDF、Word、图片等格式</div>
              </label>
            </div>
            {correctFiles.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {correctFiles.map((f, i) => (
                  <div key={i} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    background: '#f8fafc',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}>
                    <span>📄 {f.name}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      style={{ color: '#ef4444', cursor: 'pointer', fontSize: '12px' }}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
            <button className="btn btn-outline" onClick={() => setShowCorrectModal(false)} disabled={submitting}>
              取消
            </button>
            <button className="btn btn-primary" onClick={handleCorrect} disabled={submitting}>
              {submitting ? '提交中...' : '提交补正'}
            </button>
          </div>
        </Modal>
      )}

      {showReviewModal && (
        <Modal title="复核归档" onClose={() => setShowReviewModal(false)}>
          <div className="form-group">
            <label className="form-label">复核结果 *</label>
            <div style={{ display: 'flex', gap: '16px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  checked={reviewResult === 'pass'}
                  onChange={() => setReviewResult('pass')}
                />
                <span style={{ fontSize: '14px' }}>✅ 通过归档</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  checked={reviewResult === 'reject'}
                  onChange={() => setReviewResult('reject')}
                />
                <span style={{ fontSize: '14px' }}>❌ 驳回</span>
              </label>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">复核意见 *</label>
            <textarea
              className="form-textarea"
              rows={4}
              value={reviewOpinion}
              onChange={(e) => setReviewOpinion(e.target.value)}
              placeholder="请填写复核意见..."
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                resize: 'vertical',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
            <button className="btn btn-outline" onClick={() => setShowReviewModal(false)} disabled={submitting}>
              取消
            </button>
            <button
              className={`btn ${reviewResult === 'pass' ? 'btn-primary' : 'btn-danger'}`}
              onClick={handleReview}
              disabled={submitting}
            >
              {submitting ? '提交中...' : (reviewResult === 'pass' ? '确认归档' : '确认驳回')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Modal({ title, children, onClose }) {
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 25px 50px rgba(0,0,0,0.2)',
          overflow: 'hidden',
        }}
      >
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#0f172a', margin: 0 }}>
            {title}
          </h3>
          <button
            onClick={onClose}
            style={{
              width: '28px', height: '28px',
              borderRadius: '8px',
              background: '#f1f5f9',
              color: '#64748b',
              fontSize: '16px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>
        <div style={{ padding: '24px', maxHeight: '70vh', overflowY: 'auto' }}>
          {children}
        </div>
      </div>
    </div>
  )
}

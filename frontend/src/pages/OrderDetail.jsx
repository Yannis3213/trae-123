import { signal, effect } from '@preact/signals'
import { getOrder, dispatchOrder, reviewOrder, returnOrder, uploadAttachment } from '../api.js'
import { userRole, currentUser } from '../store.js'
import { StatusBadge, ExceptionBadge } from '../components/StatusBadge.jsx'
import { Timeline } from '../components/Timeline.jsx'

const order = signal(null)
const loading = signal(false)
const actionLoading = signal(false)
const actionError = signal('')
const showDispatchForm = signal(false)
const showReviewForm = signal(false)
const dispatchForm = signal({ assignee: '', responsibility: '' })
const reviewForm = signal({ action: 'confirm', remark: '', exception_type: 'material', description: '' })
const activeTab = signal('basic')
const uploading = signal(false)
const uploadError = signal('')

const statusLabels = {
  pending: { label: '待确认', color: '#3b82f6' },
  dispatching: { label: '调度中', color: '#8b5cf6' },
  reviewing: { label: '复核中', color: '#f59e0b' },
  confirmed: { label: '已确认', color: '#10b981' },
  exception: { label: '异常', color: '#ef4444' },
  returned: { label: '退回补正', color: '#f97316' },
}

export function OrderDetail({ orderId, onNavigate }) {
  const role = userRole.value

  effect(() => {
    fetchOrder()
  })

  async function fetchOrder() {
    if (!orderId) return
    loading.value = true
    try {
      order.value = await getOrder(orderId)
    } catch (e) {
      console.error('获取工单详情失败', e)
    } finally {
      loading.value = false
    }
  }

  async function handleDispatch(e) {
    e.preventDefault()
    actionError.value = ''
    actionLoading.value = true
    try {
      order.value = await dispatchOrder(orderId, {
        ...dispatchForm.value,
        operator_id: currentUser.value?.id,
      })
      showDispatchForm.value = false
      dispatchForm.value = { assignee: '', responsibility: '' }
    } catch (e) {
      actionError.value = e.error || '调度失败'
    } finally {
      actionLoading.value = false
    }
  }

  async function handleReview(e) {
    e.preventDefault()
    actionError.value = ''
    actionLoading.value = true
    try {
      order.value = await reviewOrder(orderId, {
        ...reviewForm.value,
        operator_id: currentUser.value?.id,
      })
      showReviewForm.value = false
      reviewForm.value = { action: 'confirm', remark: '', exception_type: 'material', description: '' }
    } catch (e) {
      actionError.value = e.error || '复核失败'
    } finally {
      actionLoading.value = false
    }
  }

  async function handleReturn() {
    actionError.value = ''
    actionLoading.value = true
    try {
      order.value = await returnOrder(orderId, {
        operator_id: currentUser.value?.id,
        remark: '退回补正',
      })
    } catch (e) {
      actionError.value = e.error || '退回失败'
    } finally {
      actionLoading.value = false
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return

    uploadError.value = ''
    uploading.value = true
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('operator_id', currentUser.value?.id || 'u1')
      await uploadAttachment(orderId, formData)
      await fetchOrder()
    } catch (e) {
      const errorType = e.error_type || 'status_conflict'
      const errorTypeLabels = {
        material: '材料问题',
        permission: '权限问题',
        timeout: '时限问题',
        status_conflict: '状态冲突',
      }
      uploadError.value = `[${errorTypeLabels[errorType] || errorType}] ${e.error || '上传失败'}`
    } finally {
      uploading.value = false
      e.target.value = ''
    }
  }

  function getStatusChain() {
    const records = order.value?.process_records || []
    const chain = []

    const transitionMap = {
      create: 'pending',
      submit: 'pending',
      dispatch: 'dispatching',
      review: 'reviewing',
      confirm: 'confirmed',
      mark_exception: 'exception',
      return: 'returned',
    }

    for (const r of records) {
      if (transitionMap[r.action]) {
        chain.push({
          status: transitionMap[r.action],
          time: r.created_at,
          operator: r.operator_name,
          remark: r.remark,
        })
      }
    }

    if (chain.length === 0) {
      chain.push({ status: 'pending', time: order.value?.created_at, operator: order.value?.operator_name || '系统', remark: '工单创建' })
    }

    return chain
  }

  if (loading.value) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>加载中...</div>
  }

  if (!order.value) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>工单不存在</div>
  }

  const o = order.value
  const statusChain = getStatusChain()
  const attachments = o.attachments || []
  const isReturned = statusChain.some(s => s.status === 'returned')

  const tabs = [
    { key: 'basic', label: '基本信息' },
    { key: 'attachments', label: `附件 (${attachments.length})` },
    { key: 'records', label: `处理记录 (${o.process_records?.length || 0})` },
    { key: 'audit', label: '状态链路' },
  ]

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        <button
          onClick={() => onNavigate('/')}
          style={{
            padding: '6px 12px',
            borderRadius: '6px',
            border: '1px solid #334155',
            backgroundColor: 'transparent',
            color: '#94a3b8',
            cursor: 'pointer',
            fontSize: '12px',
          }}
        >
          ← 返回列表
        </button>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>
          {o.order_no}
        </h2>
        <StatusBadge status={o.status} />
        {o.exception_type && <ExceptionBadge type={o.exception_type} />}
        {o.is_overdue && (
          <span style={{ padding: '2px 10px', borderRadius: '9999px', fontSize: '12px', fontWeight: 600, color: '#ef4444', backgroundColor: '#fee2e2' }}>
            逾期
          </span>
        )}
        {o.batch_id && (
          <a
            onClick={(e) => {
              e.preventDefault()
              onNavigate(`/import/${o.batch_id}`)
            }}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px dashed #f59e0b',
              color: '#f59e0b',
              fontSize: '11px',
              cursor: 'pointer',
              textDecoration: 'none',
              fontWeight: 500,
            }}
          >
              📦 查看批次
          </a>
        )}
      </div>

      {isReturned && (
        <div style={{ backgroundColor: '#fff7ed', border: '1px solid #fdba74', borderRadius: '10px', padding: '14px 20px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '18px' }}>⚠️</span>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#c2410c' }}>
              该工单已退回补正，进入二次派工状态链路
            </div>
            <div style={{ fontSize: '12px', color: '#9a3412' }}>
              状态：待确认 → 调度中 → 复核中 → 退回补正 → 二次派工 → 调度中 → 复核中 → 已确认/异常
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
        <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', padding: '20px', border: '1px solid #334155' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: '0 0 16px' }}>工单信息</h3>
          {[
            ['客户名称', o.customer_name],
            ['产品型号', o.product_model],
            ['故障描述', o.fault_desc],
            ['返修原因', o.repair_reason],
            ['责任判定', o.responsibility || '待判定'],
            ['指派师傅', o.assignee || '未指派'],
            ['截止时间', o.deadline?.slice(0, 10) || '未设置'],
            ['创建时间', o.created_at?.slice(0, 19).replace('T', ' ')],
          ].map(([label, value]) => (
            <div key={label} style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ width: '80px', fontSize: '12px', color: '#64748b', flexShrink: 0 }}>{label}</span>
              <span style={{ fontSize: '13px', color: '#e2e8f0' }}>{value}</span>
            </div>
          ))}
        </div>

        <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', padding: '20px', border: '1px solid #334155' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: '0 0 16px' }}>操作区域</h3>

          {actionError.value && (
            <div style={{ marginBottom: '12px', padding: '8px 12px', borderRadius: '6px', backgroundColor: '#fee2e2', color: '#ef4444', fontSize: '12px' }}>
              {actionError.value}
            </div>
          )}

          {role === 'service_staff' && o.status === 'pending' && (
            <p style={{ fontSize: '13px', color: '#94a3b8' }}>工单已提交，等待师傅调度处理</p>
          )}

          {role === 'dispatcher' && (o.status === 'pending' || o.status === 'dispatching' || o.status === 'returned') && (
            <div>
              {!showDispatchForm.value ? (
                <button
                  onClick={() => (showDispatchForm.value = true)}
                  style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#3b82f6', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                >
                  {o.status === 'returned' ? '二次派工' : '指派师傅'}
                </button>
              ) : (
                <form onSubmit={handleDispatch}>
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>指派师傅</label>
                    <input
                      type="text"
                      value={dispatchForm.value.assignee}
                      onInput={(e) => (dispatchForm.value = { ...dispatchForm.value, assignee: e.target.value })}
                      placeholder="输入师傅姓名"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>责任判定</label>
                    <input
                      type="text"
                      value={dispatchForm.value.responsibility}
                      onInput={(e) => (dispatchForm.value = { ...dispatchForm.value, responsibility: e.target.value })}
                      placeholder="判定责任（填入后直接进入待复核）"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => (showDispatchForm.value = false)} style={{ padding: '6px 14px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: '12px' }}>取消</button>
                    <button type="submit" disabled={actionLoading.value} style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#3b82f6', color: '#fff', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>
                      {actionLoading.value ? '提交中...' : '确认指派'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {role === 'manager' && (o.status === 'reviewing' || o.status === 'exception') && (
            <div>
              {!showReviewForm.value ? (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      reviewForm.value = { ...reviewForm.value, action: 'confirm' }
                      showReviewForm.value = true
                    }}
                    style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    确认办结
                  </button>
                  <button
                    onClick={() => {
                      reviewForm.value = { ...reviewForm.value, action: 'mark_exception' }
                      showReviewForm.value = true
                    }}
                    style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#ef4444', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    标记异常
                  </button>
                  <button
                    onClick={handleReturn}
                    disabled={actionLoading.value}
                    style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #f97316', backgroundColor: 'transparent', color: '#f97316', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    {actionLoading.value ? '处理中...' : '退回补正'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleReview}>
                  {reviewForm.value.action === 'confirm' ? (
                    <div style={{ marginBottom: '10px' }}>
                      <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>备注</label>
                      <input
                        type="text"
                        value={reviewForm.value.remark}
                        onInput={(e) => (reviewForm.value = { ...reviewForm.value, remark: e.target.value })}
                        placeholder="确认办结备注"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                  ) : (
                    <>
                      <div style={{ marginBottom: '10px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>异常类型</label>
                        <select
                          value={reviewForm.value.exception_type}
                          onChange={(e) => (reviewForm.value = { ...reviewForm.value, exception_type: e.target.value })}
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }}
                        >
                          <option value="material">材料问题</option>
                          <option value="permission">权限问题</option>
                          <option value="timeout">时限问题</option>
                          <option value="status_conflict">状态冲突</option>
                        </select>
                      </div>
                      <div style={{ marginBottom: '10px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>异常描述</label>
                        <input
                          type="text"
                          value={reviewForm.value.description}
                          onInput={(e) => (reviewForm.value = { ...reviewForm.value, description: e.target.value })}
                          placeholder="描述异常原因"
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                    </>
                  )}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => (showReviewForm.value = false)} style={{ padding: '6px 14px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: '12px' }}>取消</button>
                    <button type="submit" disabled={actionLoading.value} style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: reviewForm.value.action === 'confirm' ? '#10b981' : '#ef4444', color: '#fff', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>
                      {actionLoading.value ? '处理中...' : reviewForm.value.action === 'confirm' ? '确认办结' : '标记异常'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {role === 'manager' && o.status === 'confirmed' && (
            <p style={{ fontSize: '13px', color: '#10b981', fontWeight: 600 }}>✓ 工单已办结</p>
          )}

          {o.exception_reasons && o.exception_reasons.length > 0 && (
            <div style={{ marginTop: '16px', padding: '12px', borderRadius: '8px', backgroundColor: '#0f172a', border: '1px solid #334155' }}>
              <h4 style={{ fontSize: '12px', fontWeight: 600, color: '#ef4444', margin: '0 0 8px' }}>异常原因</h4>
              {o.exception_reasons.map((ex) => (
                <div key={ex.id} style={{ marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ExceptionBadge type={ex.exception_type} />
                  <span style={{ fontSize: '12px', color: '#cbd5e1' }}>{ex.description}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', border: '1px solid #334155', overflow: 'hidden' }}>
        <div style={{ display: 'flex', borderBottom: '1px solid #334155' }}>
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => (activeTab.value = tab.key)}
              style={{
                padding: '12px 24px',
                border: 'none',
                backgroundColor: activeTab.value === tab.key ? '#0f172a' : 'transparent',
                color: activeTab.value === tab.key ? '#f59e0b' : '#94a3b8',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                borderBottom: activeTab.value === tab.key ? '2px solid #f59e0b' : '2px solid transparent',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ padding: '20px' }}>
          {activeTab.value === 'basic' && (
            <div>
              <Timeline records={o.process_records} />
            </div>
          )}

          {activeTab.value === 'attachments' && (
            <div>
              <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    disabled={uploading.value}
                    style={{ display: 'none' }}
                    id="file-upload"
                  />
                  <label
                    htmlFor="file-upload"
                    style={{
                      display: 'inline-block',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      border: '1px dashed #f59e0b',
                      backgroundColor: 'transparent',
                      color: '#f59e0b',
                      fontSize: '12px',
                      fontWeight: 500,
                      cursor: uploading.value ? 'not-allowed' : 'pointer',
                      opacity: uploading.value ? 0.5 : 1,
                    }}
                  >
                    📎 {uploading.value ? '上传中...' : '点击上传附件'}
                  </label>
                  <button
                    onClick={fetchOrder}
                    style={{
                      marginLeft: '8px',
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #334155',
                      backgroundColor: 'transparent',
                      color: '#94a3b8',
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    🔄 刷新
                  </button>
                </div>
              </div>
              {uploadError.value && (
                <div style={{ marginBottom: '12px', padding: '10px 12px', borderRadius: '6px', backgroundColor: '#fee2e2', color: '#ef4444', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 700 }}>⚠️</span>
                  <span>{uploadError.value}</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '12px' }}>
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    style={{
                      padding: '14px',
                      borderRadius: '8px',
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                    }}
                  >
                    <span style={{ fontSize: '28px', flexShrink: 0 }}>📄</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{att.filename}</div>
                      <div style={{ fontSize: '11px', color: '#f59e0b', marginTop: '4px', fontWeight: 500 }}>
                        👤 {att.uploaded_by_name || att.uploaded_by}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                        {att.created_at?.slice(0, 19).replace('T', ' ')}
                      </div>
                    </div>
                  </div>
                ))}
                {attachments.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', padding: '40px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                    暂无附件，点击上方按钮上传
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab.value === 'records' && (
            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
              {o.process_records?.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: '12px',
                    marginBottom: '8px',
                    borderRadius: '8px',
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 600 }}>
                      {r.action === 'create' ? '创建工单' :
                       r.action === 'submit' ? '提交工单' :
                       r.action === 'dispatch' ? '指派师傅' :
                       r.action === 'review' ? '复核工单' :
                       r.action === 'confirm' ? '确认办结' :
                       r.action === 'mark_exception' ? '标记异常' :
                       r.action === 'return' ? '退回补正' :
                       r.action === 'upload_attachment' ? '上传附件' : r.action}
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                      {r.created_at?.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>
                    操作人：{r.operator_name} ({r.role === 'service_staff' ? '客服专员' : r.role === 'dispatcher' ? '师傅调度' : '服务经理'})
                  </div>
                  {r.remark && (
                    <div style={{ fontSize: '12px', color: '#cbd5e1' }}>
                      备注：{r.remark}
                    </div>
                  )}
                </div>
              ))}
              {(!o.process_records || o.process_records.length === 0) && (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  暂无处理记录
                </div>
              )}
            </div>
          )}

          {activeTab.value === 'audit' && (
            <div>
              <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0', margin: '0 0 16px' }}>状态流转链路</h4>
              <div style={{ position: 'relative' }}>
              {statusChain.map((s, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', position: 'relative' }}>
                  {idx < statusChain.length - 1 && (
                    <div
                      style={{
                        position: 'absolute',
                        left: '14px',
                        top: '32px',
                        width: '2px',
                        height: 'calc(100% - 24px)',
                        backgroundColor: s.status === 'returned' ? '#f97316' : '#334155',
                      }}
                    />
                  )}
                  <div
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '50%',
                      backgroundColor: statusLabels[s.status]?.color || '#3b82f6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fff',
                      fontSize: '12px',
                      fontWeight: 600,
                      flexShrink: 0,
                      zIndex: 1,
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div style={{ marginLeft: '12px', paddingBottom: idx < statusChain.length - 1 ? '24px' : 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 600, color: statusLabels[s.status]?.color || '#e2e8f0' }}>
                        {statusLabels[s.status]?.label || s.status}
                      </span>
                      {s.status === 'returned' && (
                        <span style={{ fontSize: '11px', color: '#f97316', backgroundColor: '#fff7ed', padding: '2px 8px', borderRadius: '4px' }}>
                          进入二次派工
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '2px' }}>
                      操作人：{s.operator}
                    </div>
                    {s.remark && (
                      <div style={{ fontSize: '12px', color: '#cbd5e1' }}>
                        {s.remark}
                      </div>
                    )}
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                      {s.time?.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                </div>
              ))}
              </div>

              {isReturned && (
                <div style={{ marginTop: '20px', padding: '12px', borderRadius: '8px', backgroundColor: '#fff7ed', border: '1px dashed #fdba74' }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#c2410c', marginBottom: '4px' }}>
                    二次派工说明
                  </div>
                  <div style={{ fontSize: '12px', color: '#9a3412' }}>
                    该工单已退回补正后，将进入二次派工流程：待确认 → 调度中 → 复核中 → 退回补正 → 二次派工 → 调度中 → 复核中 → 已确认/异常
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

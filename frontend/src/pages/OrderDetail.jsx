import { signal, effect } from '@preact/signals'
import { getOrder, dispatchOrder, reviewOrder, returnOrder } from '../api.js'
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

  if (loading.value) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>加载中...</div>
  }

  if (!order.value) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>工单不存在</div>
  }

  const o = order.value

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
      </div>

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

          {role === 'dispatcher' && (o.status === 'pending' || o.status === 'dispatching') && (
            <div>
              {!showDispatchForm.value ? (
                <button
                  onClick={() => (showDispatchForm.value = true)}
                  style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#3b82f6', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                >
                  指派师傅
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

      <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', padding: '20px', border: '1px solid #334155' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: '0 0 16px' }}>处理记录</h3>
        <Timeline records={o.process_records} />
      </div>
    </div>
  )
}

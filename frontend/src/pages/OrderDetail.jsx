import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import api from '../utils/api.js'

const statusColors = {
  pending_import: 'tag-default',
  pending_verify: 'tag-warning',
  pending_audit: 'tag-primary',
  pending_process: 'tag-orange',
  processing: 'tag-info',
  pending_followup: 'tag-purple',
  completed: 'tag-success',
  rejected: 'tag-danger',
  conflict: 'tag-danger',
}

const statusLabelMap = {
  pending_import: '待导入', pending_verify: '待核验', pending_audit: '待审计',
  pending_process: '待处理', processing: '处理中', pending_followup: '待回访',
  completed: '已完成', rejected: '已驳回', conflict: '状态冲突'
}

export default function OrderDetail({ id }) {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const userRole = currentUser.role || ''
  const requiresAudit = userRole === 'finance' || userRole === 'auditor'

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('basic')
  const [statusOptions, setStatusOptions] = useState([])
  const [conflict, setConflict] = useState(null)
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [targetStatus, setTargetStatus] = useState('')
  const [statusRemark, setStatusRemark] = useState('')
  const [statusAuditRemark, setStatusAuditRemark] = useState('')
  const [statusError, setStatusError] = useState('')
  const [statusResult, setStatusResult] = useState(null)
  const [statusLoading, setStatusLoading] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [editError, setEditError] = useState('')
  const [editLoading, setEditLoading] = useState(false)

  useEffect(() => {
    loadDetail()
    loadConflict()
  }, [id])

  useEffect(() => {
    if (data?.order?.status) {
      loadOptions()
    }
  }, [data?.order?.status])

  const loadDetail = async () => {
    setLoading(true)
    try {
      const res = await api.getOrder(id)
      setData(res)
      setEditForm({
        responsible: res.order.responsible || '',
        deadline: res.order.deadline ? res.order.deadline.replace(' ', 'T').slice(0, 16) : '',
        processOpinion: res.order.processOpinion || '',
        auditRemark: res.order.auditRemark || '',
        amount: res.order.amount,
        storedAmount: res.order.storedAmount,
        consumedAmount: res.order.consumedAmount,
      })
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadOptions = async () => {
    try {
      const opts = await api.getStatusOptions(data?.order?.status || '')
      setStatusOptions(opts)
    } catch (e) {}
  }

  const loadConflict = async () => {
    try {
      const res = await api.checkConflict(id)
      setConflict(res)
    } catch (e) {}
  }

  const handleUpdateStatus = async (force) => {
    setStatusLoading(true)
    setStatusError('')
    setStatusResult(null)
    try {
      const res = await api.updateOrderStatus(id, { targetStatus, remark: statusRemark, auditRemark: statusAuditRemark, force })
      setStatusResult(res)
      loadDetail()
    } catch (e) {
      if (e.data) {
        if (e.data.preserved) {
          const note = prompt('状态冲突！保留原值。\n是否强制变更？请填写冲突处理说明：', e.data.needCorrectBy || '')
          if (note !== null) {
            try {
              const res2 = await api.updateOrderStatus(id, { targetStatus, remark: statusRemark, auditRemark: statusAuditRemark, force: true, conflictNote: note })
              setStatusResult(res2)
              loadDetail()
            } catch (e2) {
              setStatusError(e2.message)
            }
          } else {
            setStatusError(e.message)
          }
        } else if (e.data.missing) {
          const missingText = (e.data.missing || []).join('、')
          const correctRoleText = e.data.correctRole ? '\n\n需要角色：' + e.data.correctRole + ' 补正' : ''
          alert('需要先补全信息:\n\n缺少字段: ' + missingText + correctRoleText + '\n\n' + (e.data.hint || ''))
        } else if (e.data.needRole) {
          alert('角色权限不足：' + e.message + '\n\n需要角色: ' + e.data.needRole)
        } else {
          setStatusError(e.message)
        }
      } else {
        setStatusError(e.message)
      }
    } finally {
      setStatusLoading(false)
    }
  }

  const handleSaveEdit = async () => {
    setEditLoading(true)
    setEditError('')
    try {
      const payload = {
        ...editForm,
        deadline: editForm.deadline ? editForm.deadline.replace('T', ' ') + ':00' : ''
      }
      await api.updateOrder(id, payload)
      setEditMode(false)
      loadDetail()
    } catch (e) {
      setEditError(e.message + (e.data?.data?.hint ? '\n' + e.data.data.hint : ''))
    } finally {
      setEditLoading(false)
    }
  }

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 100, color: '#8c8c8c' }}>加载中...</div>
  }

  if (!data) {
    return <div class="empty">服务单不存在或已被删除</div>
  }

  const order = data.order
  const es = data.evidenceSummary
  const tabs = [
    { key: 'basic', label: '📝 处理轨迹', count: data.tracks.length },
    { key: 'stored', label: '💰 储值凭证', count: data.storedRecords.length },
    { key: 'consume', label: '💳 消费核销', count: data.consumeRecords.length },
    { key: 'followup', label: '📞 售后回访', count: data.followupRecords.length },
    { key: 'attach', label: '📎 附件', count: data.attachments.length },
    { key: 'failures', label: '⚠️ 导入失败', count: data.failures.length },
  ]

  return (
    <div>
      <div class="breadcrumb" style={{ cursor: 'pointer', width: 'fit-content' }} onClick={() => window.history.back()}>
        <span>← 返回列表</span>
        <span class="breadcrumb-sep">/</span>
        <span>服务单详情</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">{order.orderNo}</span>
      </div>

      <div class="card mb-4">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 22, fontWeight: 700 }}>{order.orderNo}</span>
              <span class={'tag ' + statusColors[order.status]} style={{ fontSize: 14, padding: '4px 12px' }}>{order.statusLabel}</span>
              {order.isOverdue && <span class="tag tag-danger">已逾期</span>}
              <span class={'tag ' + (order.source === 'batch_import' ? 'tag-orange' : 'tag-default')}>{order.sourceLabel}</span>
              {order.importBatchNo && (
                <span class="tag tag-info" style={{ cursor: 'pointer' }} onClick={() => window.location.hash = '/import/batches/' + order.importBatchNo}>
                  📥 {order.importBatchNo}
                </span>
              )}
            </div>
            <div class="text-sm text-secondary">创建于 {order.createdAt} · 最后更新 {order.updatedAt} · 创建人：{order.createdBy || '系统'}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button class="btn" onClick={() => setEditMode(!editMode)}>{editMode ? '取消编辑' : '✏️ 编辑信息'}</button>
            <button class="btn btn-primary" onClick={() => {
              setStatusResult(null); setTargetStatus(''); setStatusRemark(''); setStatusAuditRemark(''); setStatusError(''); setShowStatusModal(true)
            }}>🚀 推进状态</button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12, marginBottom: 20, padding: 16, background: '#fafafa', borderRadius: 8, border: '1px solid #f0f0f0' }}>
          {[
            { label: '储值凭证', count: es.storedCount, icon: '💰', color: 'success', tab: 'stored' },
            { label: '消费核销', count: es.consumeCount, icon: '💳', color: 'warning', tab: 'consume' },
            { label: '售后回访', count: es.followupCount, icon: '📞', color: 'purple', tab: 'followup' },
            { label: '相关附件', count: es.attachmentCount, icon: '📎', color: 'info', tab: 'attach' },
            { label: '处理轨迹', count: es.trackCount, icon: '📝', color: 'primary', tab: 'basic' },
            { label: '失败原因', count: es.failureCount, icon: '⚠️', color: 'danger', tab: 'failures' },
          ].map((ev) => (
            <div key={ev.tab} onClick={() => setActiveTab(ev.tab)} style={{
              padding: 12, borderRadius: 8, background: '#fff', textAlign: 'center',
              border: '2px solid ' + (activeTab === ev.tab ? '#1890ff' : '#f0f0f0'),
              cursor: 'pointer', transition: 'all 0.2s'
            }}>
              <div style={{ fontSize: 20 }}>{ev.icon}</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{ev.count}</div>
              <div style={{ fontSize: 12, color: '#8c8c8c' }}>{ev.label}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: '#595959', paddingBottom: 8, borderBottom: '1px solid #f0f0f0' }}>🦷 服务单信息</div>
            {editMode ? (
              <div>
                {editError && <div class="alert alert-danger" style={{ whiteSpace: 'pre-wrap' }}>{editError}</div>}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <FormEdit label="门店" disabled value={order.clinic} />
                  <FormEdit label="服务类型" disabled value={order.serviceType} />
                  <FormEdit label="总金额(元)" type="number" value={editForm.amount} onChange={(v) => setEditForm({ ...editForm, amount: Number(v) })} />
                  <FormEdit label="储值金额(元)" type="number" value={editForm.storedAmount} onChange={(v) => setEditForm({ ...editForm, storedAmount: Number(v) })} />
                  <FormEdit label="消费金额(元)" type="number" value={editForm.consumedAmount} onChange={(v) => setEditForm({ ...editForm, consumedAmount: Number(v) })} />
                  <FormEdit label="责任人 *" value={editForm.responsible} onChange={(v) => setEditForm({ ...editForm, responsible: v })} placeholder="导诊护士-王芳" />
                  <FormEdit label="截止时间 *" type="datetime-local" value={editForm.deadline} onChange={(v) => setEditForm({ ...editForm, deadline: v })} />
                </div>
                <div style={{ marginTop: 12 }}>
                  <FormEdit label="处理意见 *" type="textarea" value={editForm.processOpinion} onChange={(v) => setEditForm({ ...editForm, processOpinion: v })} />
                </div>
                <div style={{ marginTop: 12 }}>
                  <FormEdit
                    label={requiresAudit ? <span>审计备注 <span style={{ color: '#ff4d4f' }}>*</span></span> : '审计备注'}
                    type="textarea"
                    value={editForm.auditRemark}
                    onChange={(v) => setEditForm({ ...editForm, auditRemark: v })}
                    borderColor={requiresAudit ? '#ff4d4f' : undefined}
                  />
                  {requiresAudit && <div style={{ fontSize: 11, color: '#ff4d4f', marginTop: 2 }}>财务/审计角色必填</div>}
                </div>
                <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button class="btn" onClick={() => setEditMode(false)} disabled={editLoading}>取消</button>
                  <button class="btn btn-primary" onClick={handleSaveEdit} disabled={editLoading}>
                    {editLoading ? '保存中...' : '💾 保存修改'}
                  </button>
                </div>
              </div>
            ) : (
              <table style={{ width: '100%' }}>
                <tbody>
                  <InfoRow label="门店" value={order.clinic} />
                  <InfoRow label="服务类型" value={<span class="tag tag-primary">{order.serviceType}</span>} />
                  <InfoRow label="总金额" value={<strong class="text-primary" style={{ fontSize: 16 }}>¥{order.amount.toFixed(2)}</strong>} />
                  <InfoRow label="储值 / 消费" value={
                    <span>
                      <span class="text-success">储值 ¥{order.storedAmount.toFixed(2)}</span>
                      <span style={{ margin: '0 8px', color: '#d9d9d9' }}>|</span>
                      <span class="text-warning">消费 ¥{order.consumedAmount.toFixed(2)}</span>
                    </span>
                  } />
                  <InfoRow label="责任人" value={order.responsible || <span class="text-danger">未设置（需门店经理分配）</span>} highlight={!order.responsible} />
                  <InfoRow label="截止时间" value={
                    order.deadline ? <span class={order.isOverdue ? 'text-danger' : ''}>{order.deadline}</span> : <span class="text-danger">未设置</span>
                  } highlight={order.isOverdue || !order.deadline} />
                  <InfoRow label="处理意见" value={order.processOpinion || <span class="text-danger">未填写</span>} highlight={!order.processOpinion} />
                  <InfoRow label="审计备注" value={order.auditRemark || <span class="text-tertiary">无</span>} />
                  <InfoRow label="原状态" value={order.previousStatus ? <span class="tag tag-default">{statusLabelMap[order.previousStatus]}</span> : <span class="text-tertiary">无</span>} />
                  <InfoRow label="变更人" value={order.statusChangedBy || <span class="text-tertiary">-</span>} />
                  <InfoRow label="变更时间" value={order.statusChangedAt || <span class="text-tertiary">-</span>} />
                  <InfoRow label="补正角色" value={order.correctRole ? <span class="tag tag-danger">{order.correctRole}</span> : <span class="text-tertiary">-</span>} highlight={!!order.correctRole} />
                  <InfoRow label="导入备注" value={order.importNote || <span class="text-tertiary">无</span>} />
                </tbody>
              </table>
            )}
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: '#595959', paddingBottom: 8, borderBottom: '1px solid #f0f0f0' }}>👤 会员信息</div>
            <table style={{ width: '100%' }}>
              <tbody>
                <InfoRow label="会员编号" value={<strong class="text-primary">{order.memberNo}</strong>} />
                <InfoRow label="会员姓名" value={<span class="font-bold">{order.memberName}</span>} />
                <InfoRow label="所属门店" value={order.clinic} />
              </tbody>
            </table>
            <div style={{ marginTop: 20, padding: 16, borderRadius: 8, background: order.status === 'conflict' ? '#fff2f0' : '#e6f7ff', border: '1px solid #91d5ff' }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>{order.status === 'conflict' ? '⚔️ 状态冲突规则' : '📋 核验规则'}</div>
              <div style={{ fontSize: 12, lineHeight: 1.8 }}>
                {conflict?.rules?.map((r) => {
                  const vm = { responsible: order.responsible, deadline: order.deadline, processOpinion: order.processOpinion, auditRemark: order.auditRemark }
                  const isRequiredForMe = r.required || (r.field === 'auditRemark' && requiresAudit)
                  const ok = isRequiredForMe ? !!vm[r.field] : true
                  return (
                    <div key={r.field} style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
                      <span style={{ color: isRequiredForMe ? (ok ? '#52c41a' : '#ff4d4f') : '#8c8c8c', fontWeight: 600 }}>
                        {isRequiredForMe ? (ok ? '✓' : '✗') : '○'}
                      </span>
                      <span><strong>{r.label}</strong> <span class="text-primary">[{r.role}]</span>
                        {r.field === 'auditRemark' && requiresAudit && <span class="text-danger" style={{ fontSize: 11 }}> (当前角色必填)</span>}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="tabs" style={{ marginBottom: 20 }}>
          {tabs.map((t) => (
            <div key={t.key} class={'tab ' + (activeTab === t.key ? 'active' : '')} onClick={() => setActiveTab(t.key)}>
              {t.label} ({t.count})
            </div>
          ))}
        </div>

        {activeTab === 'basic' && (
          <div class="timeline">
            {data.tracks.length === 0 ? <div class="empty">暂无处理轨迹</div> : data.tracks.map((t) => (
              <div class="timeline-item" key={t.id}>
                <div class="timeline-dot"></div>
                <div class="timeline-content">
                  <div class="timeline-action">{t.action}</div>
                  <div class="timeline-meta">
                    {t.operator}
                    {t.operatorRoleLabel && <span class="tag tag-default" style={{ marginLeft: 8 }}>{t.operatorRoleLabel}</span>}
                    <span style={{ marginLeft: 12 }}>{t.createdAt}</span>
                    {t.toStatus && (
                      <span style={{ marginLeft: 12 }}>
                        {t.fromStatusLabel && <span>{t.fromStatusLabel} → </span>}
                        <span class={'tag ' + (statusColors[t.toStatus] || 'tag-default')}>{t.toStatusLabel}</span>
                      </span>
                    )}
                  </div>
                  {t.remark && <div class="timeline-remark">{t.remark}</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'stored' && (
          <SimpleTable
            empty={data.storedRecords.length === 0 ? '暂无储值凭证记录' : ''}
            headers={['操作时间', '金额', '支付方式', '操作人', '凭证']}
            rows={data.storedRecords.map((r) => [
              r.createdAt,
              '<strong class="text-success">¥' + r.amount.toFixed(2) + '</strong>',
              r.payMethod || '-',
              r.operator || '-',
              r.evidenceUrl ? '<span class="tag tag-success">✅ 已上传</span>' : '<span class="text-secondary">未上传</span>'
            ])}
          />
        )}

        {activeTab === 'consume' && (
          <SimpleTable
            empty={data.consumeRecords.length === 0 ? '暂无消费核销记录' : ''}
            headers={['操作时间', '金额', '服务内容', '医生', '操作人', '凭证']}
            rows={data.consumeRecords.map((r) => [
              r.createdAt,
              '<strong class="text-warning">¥' + r.amount.toFixed(2) + '</strong>',
              r.serviceContent || '-',
              r.doctor || '-',
              r.operator || '-',
              r.evidenceUrl ? '<span class="tag tag-success">✅ 已上传</span>' : '<span class="text-secondary">未上传</span>'
            ])}
          />
        )}

        {activeTab === 'followup' && (
          <SimpleTable
            empty={data.followupRecords.length === 0 ? '暂无售后回访记录' : ''}
            headers={['回访时间', '回访方式', '回访内容', '回访结果', '下次回访', '操作人', '凭证']}
            rows={data.followupRecords.map((r) => [
              r.createdAt,
              r.followupType || '-',
              r.content ? (r.content.length > 30 ? r.content.slice(0, 30) + '...' : r.content) : '-',
              r.result ? '<span class="tag tag-info">' + r.result + '</span>' : '-',
              r.nextFollowup || '-',
              r.operator || '-',
              r.evidenceUrl ? '<span class="tag tag-success">✅ 已上传</span>' : '<span class="text-secondary">未上传</span>'
            ])}
          />
        )}

        {activeTab === 'attach' && (
          <div>
            {data.attachments.length === 0 ? <div class="empty">暂无附件</div> : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                {data.attachments.map((a) => (
                  <div key={a.id} style={{ padding: 16, border: '1px solid #f0f0f0', borderRadius: 8, background: '#fafafa' }}>
                    <div style={{ fontSize: 32, textAlign: 'center', marginBottom: 8 }}>📄</div>
                    <div class="text-sm font-medium" style={{ marginBottom: 4 }}>{a.fileName}</div>
                    <div class="text-xs text-secondary">{a.fileType && <span class="tag tag-info">{a.fileType}</span>}</div>
                    <div class="text-xs text-tertiary" style={{ marginTop: 8 }}>{a.uploadedBy} · {a.createdAt}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'failures' && (
          <div>
            {data.failures.length === 0 ? <div class="empty">无导入失败记录</div> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {data.failures.map((f) => (
                  <div key={f.id} style={{ padding: 16, border: '1px solid #ffccc7', background: '#fff2f0', borderRadius: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                      <div>
                        <span class="tag tag-danger">导入失败</span>
                        <span class="text-sm" style={{ marginLeft: 8 }}>第 {f.rowIndex} 行</span>
                        {f.orderNo && <span class="text-sm" style={{ marginLeft: 8 }}>订单: {f.orderNo}</span>}
                        {f.memberNo && <span class="text-sm" style={{ marginLeft: 8 }}>会员: {f.memberNo}</span>}
                      </div>
                      <span class="text-xs text-tertiary">{f.createdAt}</span>
                    </div>
                    <div class="text-danger font-medium" style={{ marginBottom: 8 }}>⚠️ {f.errorReason}</div>
                    {f.rawData && (
                      <div style={{ padding: 8, background: '#fff', borderRadius: 4, fontFamily: 'monospace', fontSize: 12, border: '1px solid #f0f0f0', overflowX: 'auto' }}>
                        原始数据: {f.rawData}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showStatusModal && (
        <div class="modal-mask" onClick={() => { if (!statusLoading) setShowStatusModal(false) }}>
          <div class="modal" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              🚀 推进状态
              <button class="modal-close" onClick={() => setShowStatusModal(false)}>×</button>
            </div>
            <div class="modal-body">
              {statusResult ? (
                <div>
                  <div class="alert alert-success">{statusResult.message}</div>
                  {statusResult.previous && (
                    <div style={{ padding: 12, background: '#fafafa', borderRadius: 8, marginTop: 12 }}>
                      状态变更: <span class="tag tag-default">{statusLabelMap[statusResult.previous]}</span> → <span class="tag tag-success">{statusLabelMap[statusResult.current]}</span>
                    </div>
                  )}
                  <div style={{ marginTop: 16, textAlign: 'right' }}>
                    <button class="btn btn-primary" onClick={() => setShowStatusModal(false)}>关闭</button>
                  </div>
                </div>
              ) : (
                <div>
                  <div class="conflict-box">
                    <div class="conflict-box-title">⚠️ 推进前核验</div>
                    <div style={{ fontSize: 13, lineHeight: 2 }}>
                      <div>当前状态: <span class={'tag ' + statusColors[order.status]}>{order.statusLabel}</span></div>
                      {conflict?.rules?.filter((r) => r.required || (r.field === 'auditRemark' && requiresAudit)).map((r) => {
                        const vm = { responsible: order.responsible, deadline: order.deadline, processOpinion: order.processOpinion, auditRemark: order.auditRemark }
                        const isRequiredForMe = r.required || (r.field === 'auditRemark' && requiresAudit)
                        const ok = isRequiredForMe ? !!vm[r.field] : true
                        return (
                          <div key={r.field} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ color: ok ? '#52c41a' : '#ff4d4f', fontWeight: 600 }}>{ok ? '✓' : '✗'}</span>
                            <span>{r.label}: {ok ? '已核验' : '未核验'} <span class="text-tertiary">(需要：{r.role})</span>
                              {r.field === 'auditRemark' && requiresAudit && <span class="text-danger" style={{ fontSize: 11 }}> (当前角色必填)</span>}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  {statusError && <div class="alert alert-danger" style={{ whiteSpace: 'pre-wrap' }}>{statusError}</div>}
                  <div style={{ marginTop: 16 }}>
                    <div class="form-item mb-3">
                      <label>目标状态 <span class="text-danger">*</span></label>
                      <select class="form-input" value={targetStatus} onChange={(e) => setTargetStatus(e.target.value)}>
                        <option value="">请选择目标状态</option>
                        {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div class="form-item mb-3">
                      <label>推进备注</label>
                      <textarea class="form-input" rows={3} placeholder="请填写推进原因或说明..." value={statusRemark} onInput={(e) => setStatusRemark(e.target.value)} />
                    </div>
                    <div class="form-item mb-3">
                      <label>审计备注 {requiresAudit && <span class="text-danger">*</span>}</label>
                      <textarea class="form-input" rows={2} placeholder={requiresAudit ? '财务/审计角色必填，请填写审计意见' : '可选，填写审计意见...'}
                        value={statusAuditRemark} onInput={(e) => setStatusAuditRemark(e.target.value)} />
                      {requiresAudit && <div style={{ fontSize: 11, color: '#ff4d4f', marginTop: 2 }}>当前角色必须填写审计备注</div>}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {!statusResult && (
              <div class="modal-footer">
                <button class="btn" onClick={() => setShowStatusModal(false)} disabled={statusLoading}>取消</button>
                <button class="btn btn-primary" onClick={() => handleUpdateStatus(false)} disabled={!targetStatus || statusLoading}>
                  {statusLoading ? '处理中...' : '确认推进'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function InfoRow({ label, value, highlight }) {
  return (
    <tr style={{ borderBottom: '1px solid #fafafa' }}>
      <td style={{ padding: '10px 0', width: 100, color: highlight ? '#ff4d4f' : '#8c8c8c', fontSize: 13, verticalAlign: 'top' }}>{label}</td>
      <td style={{ padding: '10px 0' }}>{value}</td>
    </tr>
  )
}

function FormEdit({ label, type = 'text', value, onChange, disabled, placeholder, borderColor }) {
  const style = { width: '100%', padding: '6px 12px', border: '1px solid ' + (borderColor || '#d9d9d9'), borderRadius: 4, fontSize: 14, background: disabled ? '#f5f5f5' : '#fff', outline: 'none' }
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 500, color: '#595959' }}>{label}</label>
      {type === 'textarea' ? (
        <textarea style={{ ...style, minHeight: 60 }} rows={2} value={value || ''} disabled={disabled} placeholder={placeholder}
          onInput={(e) => onChange && onChange(e.target.value)} />
      ) : (
        <input type={type} style={style} value={value != null ? value : ''} disabled={disabled} placeholder={placeholder}
          onInput={(e) => onChange && onChange(e.target.value)} />
      )}
    </div>
  )
}

function SimpleTable({ headers, rows, empty }) {
  if (empty) return <div class="empty">{empty}</div>
  return (
    <table style={{ fontSize: 13 }}>
      <thead>
        <tr style={{ background: '#fafafa' }}>
          {headers.map((h, i) => <th key={i} style={{ padding: '10px 12px', textAlign: 'left' }}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri} style={{ borderBottom: '1px solid #f0f0f0' }}>
            {row.map((cell, ci) => <td key={ci} style={{ padding: '10px 12px' }} dangerouslySetInnerHTML={{ __html: cell }} />)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  getBatchOrder,
  listAuditTrail,
  createProcessingRecord,
  createSampleArchive,
} from '../api/client'
import './BatchOrderDetail.css'

const STATUS_MAP = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
}

export default function BatchOrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [order, setOrder] = useState(null)
  const [records, setRecords] = useState([])
  const [samples, setSamples] = useState([])
  const [auditTrail, setAuditTrail] = useState([])
  const [loading, setLoading] = useState(true)
  const [showRecordForm, setShowRecordForm] = useState(false)
  const [showSampleForm, setShowSampleForm] = useState(false)
  const [recordForm, setRecordForm] = useState({})
  const [sampleForm, setSampleForm] = useState({})
  const [formError, setFormError] = useState('')

  function loadData() {
    setLoading(true)
    Promise.all([
      getBatchOrder(id),
      listAuditTrail(id),
    ])
      .then(([detail, audit]) => {
        setOrder(detail.order)
        setRecords(detail.processing_records || [])
        setSamples(detail.sample_archives || [])
        setAuditTrail(audit || [])
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadData()
  }, [id])

  async function handleAddRecord() {
    setFormError('')
    if (!recordForm.action) {
      setFormError('请输入操作名称')
      return
    }
    try {
      await createProcessingRecord({
        order_id: Number(id),
        action: recordForm.action,
        opinion: recordForm.opinion || '',
        remark: recordForm.remark || '',
      })
      setShowRecordForm(false)
      setRecordForm({})
      loadData()
    } catch (err) {
      setFormError(err.message)
    }
  }

  async function handleAddSample() {
    setFormError('')
    if (!sampleForm.sample_name) {
      setFormError('请输入样品名称')
      return
    }
    try {
      await createSampleArchive({
        order_id: Number(id),
        sample_no: sampleForm.sample_no || '',
        sample_name: sampleForm.sample_name,
        archive_location: sampleForm.archive_location || '',
        remark: sampleForm.remark || '',
      })
      setShowSampleForm(false)
      setSampleForm({})
      loadData()
    } catch (err) {
      setFormError(err.message)
    }
  }

  function parseStructuredMeta(text) {
    if (!text) return {}
    const result = {}
    const p = {
      responsible: text.match(/责任人[：:]\s*([^；；;\n]+)/),
      deadline: text.match(/截止[：:]\s*([^；；;\n]+)/),
      processing_opinion: text.match(/处理意见[：:]\s*([^；；;\n]+)/),
      audit_remark: text.match(/审核备注[：:]\s*([^；；;\n]+)/),
    }
    if (p.responsible && p.responsible[1]) result.responsible = p.responsible[1].trim()
    if (p.deadline && p.deadline[1]) result.deadline = p.deadline[1].trim()
    if (p.processing_opinion && p.processing_opinion[1]) result.processing_opinion = p.processing_opinion[1].trim()
    if (p.audit_remark && p.audit_remark[1]) result.audit_remark = p.audit_remark[1].trim()
    return result
  }

  if (loading) return <div className="loading">加载中...</div>
  if (!order) return <div className="empty-state">未找到该加工单</div>

  return (
    <div className="batch-detail">
      <button className="btn btn-secondary back-btn" onClick={() => navigate(-1)}>← 返回</button>
      <h2>加工单详情 - {order.order_no}</h2>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="detail-grid">
          <div className="detail-item">
            <span className="detail-label">单据编号</span>
            <span className="detail-value">{order.order_no}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">原料批次号</span>
            <span className="detail-value">{order.batch_no}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">原料名称</span>
            <span className="detail-value">{order.material_name}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">数量</span>
            <span className="detail-value">{order.quantity}{order.unit ? ` ${order.unit}` : ''}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">责任人</span>
            <span className="detail-value">{order.responsible_person}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">截止日期</span>
            <span className="detail-value">{order.deadline || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">状态</span>
            <span className={`status-badge status-${order.status}`}>
              {STATUS_MAP[order.status] || order.status}
            </span>
          </div>
          {order.material_spec && (
            <div className="detail-item">
              <span className="detail-label">材料规格</span>
              <span className="detail-value">{order.material_spec}</span>
            </div>
          )}
          {order.audit_remark && (
            <div className="detail-item">
              <span className="detail-label">审核备注</span>
              <span className="detail-value">{order.audit_remark}</span>
            </div>
          )}
        </div>
      </div>

      <div className="detail-section">
        <div className="section-header">
          <h3>加工记录</h3>
          <button className="btn btn-sm btn-primary" onClick={() => { setShowRecordForm(true); setFormError(''); setRecordForm({}); }}>
            新增加工记录
          </button>
        </div>
        <div className="card">
          {records.length === 0 ? (
            <div className="empty-state">暂无加工记录</div>
          ) : (
            <div className="timeline">
              {records.map((r) => {
                const isException = r.action && r.action.includes('异常')
                const isBatch = r.action && r.action.includes('批量')
                const meta = parseStructuredMeta(r.remark)
                const hasStructured = meta.responsible || meta.deadline || meta.processing_opinion || meta.audit_remark
                return (
                  <div key={r.id} className={`timeline-item ${isException ? 'tl-exception' : ''} ${isBatch ? 'tl-batch' : ''}`}>
                    <div className="tl-time">{r.created_at}</div>
                    <div className="tl-content">
                      <div className="tl-action">
                        {isException && <span className="tl-badge tl-badge-danger">异常</span>}
                        {isBatch && !isException && <span className="tl-badge tl-badge-info">批量</span>}
                        <strong>{r.action}</strong> - {r.operator_name}
                      </div>
                      {r.opinion && !hasStructured && <div className="tl-opinion">意见：{r.opinion}</div>}
                      {r.opinion && hasStructured && <div className="tl-opinion">{r.opinion}</div>}
                      {hasStructured ? (
                        <div className="tl-meta">
                          {meta.responsible && <div className="tl-meta-row"><span className="tl-meta-label">责任人</span><span>{meta.responsible}</span></div>}
                          {meta.deadline && <div className="tl-meta-row"><span className="tl-meta-label">截止日期</span><span>{meta.deadline}</span></div>}
                          {meta.processing_opinion && <div className="tl-meta-row"><span className="tl-meta-label">处理意见</span><span>{meta.processing_opinion}</span></div>}
                          {meta.audit_remark && <div className="tl-meta-row"><span className="tl-meta-label">审核备注</span><span>{meta.audit_remark}</span></div>}
                        </div>
                      ) : (
                        r.remark && <div className="tl-remark">备注：{r.remark}</div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <div className="detail-section">
        <div className="section-header">
          <h3>留样记录</h3>
          <button className="btn btn-sm btn-primary" onClick={() => { setShowSampleForm(true); setFormError(''); setSampleForm({}); }}>
            新增留样
          </button>
        </div>
        <div className="card">
          {samples.length === 0 ? (
            <div className="empty-state">暂无留样记录</div>
          ) : (
            samples.map((s) => (
              <div key={s.id} className="sample-item">
                <strong>{s.sample_name}</strong>
                {s.sample_no && <span style={{ color: '#888', marginLeft: 8 }}>编号：{s.sample_no}</span>}
                {s.archive_location && <span style={{ color: '#888', marginLeft: 8 }}>位置：{s.archive_location}</span>}
                {s.remark && <div style={{ color: '#666', fontSize: 13, marginTop: 4 }}>备注：{s.remark}</div>}
                <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>{s.archived_at}</div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="detail-section">
        <h3>审计追踪</h3>
        <div className="card">
          {auditTrail.length === 0 ? (
            <div className="empty-state">暂无审计记录</div>
          ) : (
            <ul className="audit-list">
              {auditTrail.map((a) => {
                const isException = a.action && a.action.startsWith('batch_exception_')
                const isBatch = a.action && a.action.startsWith('batch_')
                const meta = parseStructuredMeta(a.detail)
                const displayAction = isException
                  ? a.action.replace('batch_exception_', '批量异常-')
                  : isBatch
                  ? a.action.replace('batch_', '批量-')
                  : a.action
                return (
                  <li key={a.id} className={`audit-item ${isException ? 'audit-item-exception' : ''} ${isBatch ? 'audit-item-batch' : ''}`}>
                    <div className="audit-row">
                      <div className="audit-status">
                        {isException && <span className="audit-badge audit-badge-danger">异常</span>}
                        {isBatch && !isException && <span className="audit-badge audit-badge-info">批量</span>}
                        <span className="from">{a.from_status ? (STATUS_MAP[a.from_status] || a.from_status) : '-'}</span>
                        {a.from_status && a.to_status && <span className="arrow">→</span>}
                        <span className="to">{STATUS_MAP[a.to_status] || a.to_status}</span>
                      </div>
                      <div className="audit-detail">
                        <span className="audit-action">{displayAction}</span>
                        <span className="audit-operator">{a.operator_name}</span>
                        {a.operator_role && <span className="audit-role">（{a.operator_role}）</span>}
                        <span className="audit-time">{a.created_at}</span>
                      </div>
                    </div>
                    {a.detail && <div className="audit-detail-text">{a.detail}</div>}
                    {meta.responsible && (
                      <div className="audit-meta-row">
                        <span className="audit-meta-label">责任人</span>
                        <span className="audit-meta-value">{meta.responsible}</span>
                      </div>
                    )}
                    {meta.deadline && (
                      <div className="audit-meta-row">
                        <span className="audit-meta-label">截止日期</span>
                        <span className="audit-meta-value">{meta.deadline}</span>
                      </div>
                    )}
                    {meta.processing_opinion && (
                      <div className="audit-meta-row">
                        <span className="audit-meta-label">处理意见</span>
                        <span className="audit-meta-value">{meta.processing_opinion}</span>
                      </div>
                    )}
                    {meta.audit_remark && (
                      <div className="audit-meta-row">
                        <span className="audit-meta-label">审核备注</span>
                        <span className="audit-meta-value">{meta.audit_remark}</span>
                      </div>
                    )}
                    {a.exception_reason && (
                      <div className="audit-exception">
                        <strong>异常原因：</strong>{a.exception_reason}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {showRecordForm && (
        <div className="modal-overlay" onClick={() => setShowRecordForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>新增加工记录</h3>
            {formError && <div className="error-msg">{formError}</div>}
            <div className="form-group">
              <label>操作 *</label>
              <input value={recordForm.action || ''} onChange={(e) => setRecordForm({ ...recordForm, action: e.target.value })} placeholder="如：投料、搅拌、分装" />
            </div>
            <div className="form-group">
              <label>意见</label>
              <textarea value={recordForm.opinion || ''} onChange={(e) => setRecordForm({ ...recordForm, opinion: e.target.value })} />
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea value={recordForm.remark || ''} onChange={(e) => setRecordForm({ ...recordForm, remark: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowRecordForm(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleAddRecord}>提交</button>
            </div>
          </div>
        </div>
      )}

      {showSampleForm && (
        <div className="modal-overlay" onClick={() => setShowSampleForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>新增留样</h3>
            {formError && <div className="error-msg">{formError}</div>}
            <div className="form-group">
              <label>样品编号</label>
              <input value={sampleForm.sample_no || ''} onChange={(e) => setSampleForm({ ...sampleForm, sample_no: e.target.value })} />
            </div>
            <div className="form-group">
              <label>样品名称 *</label>
              <input value={sampleForm.sample_name || ''} onChange={(e) => setSampleForm({ ...sampleForm, sample_name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>存档位置</label>
              <input value={sampleForm.archive_location || ''} onChange={(e) => setSampleForm({ ...sampleForm, archive_location: e.target.value })} />
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea value={sampleForm.remark || ''} onChange={(e) => setSampleForm({ ...sampleForm, remark: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowSampleForm(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleAddSample}>提交</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

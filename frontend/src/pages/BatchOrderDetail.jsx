import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getBatchOrder, listProcessingRecords, listSampleArchives, listAuditTrail } from '../api/client'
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

  useEffect(() => {
    setLoading(true)
    Promise.all([
      getBatchOrder(id),
      listProcessingRecords(id),
      listSampleArchives(id),
      listAuditTrail(id),
    ])
      .then(([o, r, s, a]) => {
        setOrder(o)
        setRecords(r || [])
        setSamples(s || [])
        setAuditTrail(a || [])
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [id])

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
            <span className="detail-value">{order.material_batch_no}</span>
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
        <h3>加工记录</h3>
        <div className="card">
          {records.length === 0 ? (
            <div className="empty-state">暂无加工记录</div>
          ) : (
            <div className="timeline">
              {records.map((r) => (
                <div key={r.id} className="timeline-item">
                  <div className="tl-time">{r.created_at}</div>
                  <div className="tl-content">{r.content || r.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="detail-section">
        <h3>留样记录</h3>
        <div className="card">
          {samples.length === 0 ? (
            <div className="empty-state">暂无留样记录</div>
          ) : (
            samples.map((s) => (
              <div key={s.id} className="sample-item">
                <strong>{s.sample_name || s.name}</strong>
                {s.sample_spec && <span style={{ color: '#888', marginLeft: 8 }}>{s.sample_spec}</span>}
                <span style={{ color: '#999', marginLeft: 8, fontSize: 12 }}>{s.created_at}</span>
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
              {auditTrail.map((a) => (
                <li key={a.id} className="audit-item">
                  <div className="audit-status">
                    <span className="from">{STATUS_MAP[a.old_status] || a.old_status || '-'}</span>
                    <span className="arrow">→</span>
                    <span className="to">{STATUS_MAP[a.new_status] || a.new_status}</span>
                  </div>
                  <span className="audit-operator">{a.operator || a.username}</span>
                  <span className="audit-time">{a.created_at}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import api from '../utils/api.js'

export default function ImportBatchDetail({ user, batchNo }) {
  const [batch, setBatch] = useState(null)
  const [orders, setOrders] = useState([])
  const [failures, setFailures] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('orders')
  const [page, setPage] = useState(1)
  const [failPage, setFailPage] = useState(1)
  const [failTotal, setFailTotal] = useState(0)
  const pageSize = 20

  useEffect(() => {
    loadData()
    loadFailures()
  }, [batchNo])

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await api.getBatch(batchNo)
      setBatch(res.batch)
      setOrders(res.orders || [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadFailures = async () => {
    try {
      const res = await api.getBatchFailures(batchNo, { page: failPage, pageSize })
      setFailures(res.list || [])
      setFailTotal(res.total || 0)
    } catch (e) {}
  }

  useEffect(() => {
    loadFailures()
  }, [failPage, batchNo])

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 100, color: '#8c8c8c' }}>加载中...</div>
  }

  if (!batch) {
    return <div class="empty">批次不存在</div>
  }

  return (
    <div>
      <div class="breadcrumb" style={{ cursor: 'pointer', width: 'fit-content' }} onClick={() => window.location.hash = '/import'}>
        <span>← 返回导入中心</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">批次 {batchNo}</span>
      </div>

      <div class="page-title">📁 导入批次详情</div>

      {/* 批次概览 */}
      <div class="card mb-4">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{batch.batchNo}</div>
            <div class="text-sm text-secondary">
              导入人：{batch.importedBy} · 导入时间：{batch.createdAt}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {batch.failCount > 0 && (
              <button
                class="btn btn-danger"
                onClick={() => window.location.hash = `/import/failures?batchNo=${batchNo}`}
              >
                ⚠️ 失败查询入口 ({batch.failCount})
              </button>
            )}
            <button
              class="btn btn-primary"
              onClick={() => window.location.hash = `/orders?keyword=${batchNo}`}
            >
              📋 去队列核验 ({orders.length})
            </button>
          </div>
        </div>

        <div class="grid grid-cols-4 gap-4">
          <div style={{ padding: 16, background: '#e6f7ff', borderRadius: 8, textAlign: 'center' }}>
            <div class="text-sm text-secondary mb-1">总计</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#1890ff' }}>{batch.totalCount}</div>
          </div>
          <div style={{ padding: 16, background: '#f6ffed', borderRadius: 8, textAlign: 'center' }}>
            <div class="text-sm text-secondary mb-1">成功</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}>{batch.successCount}</div>
          </div>
          <div style={{ padding: 16, background: '#fff2f0', borderRadius: 8, textAlign: 'center' }}>
            <div class="text-sm text-secondary mb-1">失败</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#ff4d4f' }}>{batch.failCount}</div>
          </div>
          <div style={{ padding: 16, background: '#fffbe6', borderRadius: 8, textAlign: 'center' }}>
            <div class="text-sm text-secondary mb-1">成功率</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#faad14' }}>
              {batch.totalCount > 0 ? ((batch.successCount / batch.totalCount) * 100).toFixed(1) : 0}%
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div class="card">
        <div class="tabs" style={{ marginBottom: 20 }}>
          <div
            class={`tab ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            ✅ 成功订单 ({orders.length})
          </div>
          <div
            class={`tab ${activeTab === 'failures' ? 'active' : ''}`}
            onClick={() => setActiveTab('failures')}
          >
            ⚠️ 失败原因 ({batch.failCount})
          </div>
        </div>

        {/* 成功订单 */}
        {activeTab === 'orders' && (
          <div>
            {orders.length === 0 ? (
              <div class="empty">无成功订单</div>
            ) : (
              <div>
                <div class="alert alert-info mb-4">
                  <span>💡</span>
                  <div>
                    请前往<strong>服务单队列</strong>核验：责任人、截止时间、处理意见。
                    核验完成后可推进状态。
                  </div>
                </div>
                <table style={{ fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#fafafa' }}>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>订单号</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>会员</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>服务类型</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>金额</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>责任人</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>截止时间</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>状态</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>审计备注</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>补正角色</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice((page - 1) * pageSize, page * pageSize).map((o) => (
                      <tr key={o.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 500 }}>{o.orderNo}</td>
                        <td style={{ padding: '10px 12px' }}>{o.memberNo} · {o.memberName}</td>
                        <td style={{ padding: '10px 12px' }}>{o.serviceType}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', color: '#1890ff', fontWeight: 600 }}>
                          ¥{o.amount.toFixed(2)}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          {o.responsible || <span class="text-danger">未设置</span>}
                        </td>
                        <td style={{ padding: '10px 12px' }}>{o.deadline || <span class="text-danger">-</span>}</td>
                        <td style={{ padding: '10px 12px' }}>
                          <span class={`tag ${
                            { pending_import: 'tag-default', pending_verify: 'tag-warning', pending_audit: 'tag-primary',
                              pending_process: 'tag-orange', processing: 'tag-info', pending_followup: 'tag-purple',
                              completed: 'tag-success', rejected: 'tag-danger', conflict: 'tag-danger'
                            }[o.status] || 'tag-default'
                          }`}>
                            {o.statusLabel}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          {o.auditRemark ? (o.auditRemark.length > 20 ? o.auditRemark.slice(0, 20) + '...' : o.auditRemark) : <span class="text-tertiary">-</span>}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          {o.correctRole ? <span class="tag tag-danger">{o.correctRole}</span> : <span class="text-tertiary">-</span>}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <button class="link-btn" onClick={() => window.location.hash = `/orders/${o.id}`}>详情/核验</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div class="pagination">
                  <div class="pagination-info">共 {orders.length} 条</div>
                  <div class="pagination-actions">
                    <button class="pagination-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button>
                    <span style={{ padding: '0 12px' }}>第 {page} 页</span>
                    <button class="pagination-btn" disabled={page * pageSize >= orders.length} onClick={() => setPage(page + 1)}>下一页</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 失败原因 */}
        {activeTab === 'failures' && (
          <div>
            {failures.length === 0 ? (
              <div class="empty">无失败记录</div>
            ) : (
              <div>
                <div class="alert alert-danger mb-4">
                  <span>⚠️</span>
                  <div>
                    共 <strong>{batch.failCount}</strong> 条失败记录。
                    请根据失败原因修正原始数据后重新导入，或手工创建服务单。
                  </div>
                </div>
                <table style={{ fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#fafafa' }}>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>行号</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>订单号</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>会员编号</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>失败原因</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>原始数据</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left' }}>时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {failures.map((f) => (
                      <tr key={f.id} style={{ borderBottom: '1px solid #fff2f0', background: '#fffbfb' }}>
                        <td style={{ padding: '10px 12px' }}>
                          <span class="tag tag-danger">第 {f.rowIndex} 行</span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>{f.orderNo || '-'}</td>
                        <td style={{ padding: '10px 12px' }}>{f.memberNo || '-'}</td>
                        <td style={{ padding: '10px 12px', color: '#ff4d4f', fontWeight: 500 }}>
                          {f.errorReason}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div
                            style={{
                              padding: 6,
                              background: '#fafafa',
                              borderRadius: 4,
                              fontFamily: 'monospace',
                              fontSize: 11,
                              maxWidth: 300,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={f.rawData}
                          >
                            {f.rawData || '-'}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', color: '#8c8c8c' }}>{f.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div class="pagination">
                  <div class="pagination-info">共 {failTotal} 条</div>
                  <div class="pagination-actions">
                    <button class="pagination-btn" disabled={failPage === 1} onClick={() => setFailPage(failPage - 1)}>上一页</button>
                    <span style={{ padding: '0 12px' }}>第 {failPage} 页</span>
                    <button
                      class="pagination-btn"
                      disabled={failPage * pageSize >= failTotal}
                      onClick={() => setFailPage(failPage + 1)}
                    >下一页</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

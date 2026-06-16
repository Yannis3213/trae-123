import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import api from '../utils/api.js'

export default function FailuresList() {
  const [list, setList] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('import')
  const [advanceFailures, setAdvanceFailures] = useState([])
  const [advanceTotal, setAdvanceTotal] = useState(0)
  const [advancePage, setAdvancePage] = useState(1)
  const [advanceLoading, setAdvanceLoading] = useState(false)

  const [filters, setFilters] = useState({
    batchNo: '',
    keyword: '',
  })

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '')
    const batchParam = params.get('batchNo')
    if (batchParam) {
      setFilters((f) => ({ ...f, batchNo: batchParam }))
    }
  }, [])

  useEffect(() => {
    loadList()
  }, [page, pageSize, filters])

  const loadList = async () => {
    setLoading(true)
    try {
      const params = { page, pageSize, ...filters }
      Object.keys(params).forEach((k) => {
        if (!params[k]) delete params[k]
      })
      const res = await api.listAllFailures(params)
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadAdvanceFailures = async () => {
    setAdvanceLoading(true)
    try {
      const res = await api.listBatchAdvanceFailures({ page: advancePage, pageSize })
      setAdvanceFailures(res.list || [])
      setAdvanceTotal(res.total || 0)
    } catch (e) {
      console.error(e)
    } finally {
      setAdvanceLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'advance') loadAdvanceFailures()
  }, [advancePage, activeTab])

  return (
    <div>
      <div class="breadcrumb">
        <span>🏠 首页</span>
        <span class="breadcrumb-sep">/</span>
        <span>批量导入中心</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">导入失败查询</span>
      </div>

      <div class="page-title">{activeTab === 'import' ? '⚠️ 导入失败查询' : '🚫 批量推进失败查询'}</div>

      <div class="tabs mb-4" style={{ display: 'flex', gap: 0 }}>
        <div class={`tab ${activeTab === 'import' ? 'active' : ''}`} onClick={() => setActiveTab('import')}>
          ⚠️ 导入失败
        </div>
        <div class={`tab ${activeTab === 'advance' ? 'active' : ''}`} onClick={() => setActiveTab('advance')}>
          🚫 批量推进失败
        </div>
      </div>

      {activeTab === 'import' && (
      <>
      <div class="card mb-4">
        <div class="grid grid-cols-3 gap-4" style={{ alignItems: 'flex-end' }}>
          <div class="form-item">
            <label>批次号</label>
            <input
              class="form-input"
              placeholder="输入批次号搜索"
              value={filters.batchNo}
              onInput={(e) => setFilters((f) => ({ ...f, batchNo: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
            />
          </div>
          <div class="form-item">
            <label>关键词搜索</label>
            <input
              class="form-input"
              placeholder="订单号 / 会员编号 / 失败原因"
              value={filters.keyword}
              onInput={(e) => setFilters((f) => ({ ...f, keyword: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              class="btn"
              onClick={() => {
                setFilters({ batchNo: '', keyword: '' })
                setPage(1)
              }}
            >重置</button>
            <button class="btn btn-primary" onClick={() => setPage(1)}>🔍 查询</button>
          </div>
        </div>
      </div>

      {filters.batchNo && (
        <div class="alert alert-info mb-4">
          <span>📌</span>
          <div>
            筛选批次：<strong>{filters.batchNo}</strong>
            <button
              class="link-btn"
              style={{ marginLeft: 16 }}
              onClick={() => window.location.hash = `/import/batches/${filters.batchNo}`}
            >查看批次详情 →</button>
          </div>
        </div>
      )}

      <div class="table-wrapper">
        {loading ? (
          <div class="empty">加载中...</div>
        ) : list.length === 0 ? (
          <div class="empty">暂无失败记录</div>
        ) : (
          <div>
            <table style={{ fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#fafafa' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>批次号</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>行号</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>订单号</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>会员编号</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>失败原因</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>导入人</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>导入时间</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {list.map((f) => (
                  <tr key={f.id} style={{ borderBottom: '1px solid #fff2f0', background: '#fffbfb' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <span class="text-primary font-medium cursor-pointer"
                        onClick={() => window.location.hash = `/import/batches/${f.batchNo}`}
                      >
                        {f.batchNo}
                      </span>
                      {f.batchSuccess !== undefined && (
                        <div class="text-xs text-secondary mt-1">
                          批次：成{f.batchSuccess} / 败{f.batchFail}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span class="tag tag-danger">第{f.rowIndex}行</span>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {f.orderNo || <span class="text-tertiary">-</span>}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {f.memberNo || <span class="text-tertiary">-</span>}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#ff4d4f' }}>
                      <div style={{ fontWeight: 500 }}>{f.errorReason}</div>
                      {f.rawData && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: 6,
                            background: '#fff',
                            borderRadius: 4,
                            border: '1px solid #f0f0f0',
                            fontFamily: 'monospace',
                            fontSize: 11,
                            color: '#8c8c8c',
                            maxWidth: 320,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={f.rawData}
                        >
                          {f.rawData}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px' }}>{f.importedBy || '-'}</td>
                    <td style={{ padding: '12px 16px', color: '#8c8c8c' }}>{f.createdAt}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <button
                        class="link-btn"
                        onClick={() => window.location.hash = `/import/batches/${f.batchNo}`}
                      >批次详情</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div class="pagination">
              <div class="pagination-info">共 <strong>{total}</strong> 条失败记录 · 第 {page} / {Math.ceil(total / pageSize) || 1} 页</div>
              <div class="pagination-actions">
                <select
                  class="form-input"
                  style={{ width: 100, padding: '4px 8px', fontSize: 13 }}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                  }}
                >
                  <option value="20">20条/页</option>
                  <option value="50">50条/页</option>
                  <option value="100">100条/页</option>
                </select>
                <button class="pagination-btn" disabled={page === 1} onClick={() => setPage(1)}>首页</button>
                <button class="pagination-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button>
                {Array.from({ length: Math.min(5, Math.ceil(total / pageSize)) }).map((_, i) => {
                  let p = page - 2 + i
                  if (p < 1) p = i + 1
                  if (p > Math.ceil(total / pageSize)) return null
                  return (
                    <button key={p}
                      class={`pagination-btn ${p === page ? 'active' : ''}`}
                      onClick={() => setPage(p)}
                    >{p}</button>
                  )
                })}
                <button
                  class="pagination-btn"
                  disabled={page >= Math.ceil(total / pageSize)}
                  onClick={() => setPage(page + 1)}
                >下一页</button>
              </div>
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {activeTab === 'advance' && (
        <div>
          <div class="alert alert-info mb-4">
            <span>💡</span>
            <div>此处展示批量推进状态时的失败留痕，包括信息不完整、状态冲突、角色权限不足等逐条失败明细。</div>
          </div>

          <div class="grid grid-cols-4 gap-3 mb-4">
            <div class="stat-card" style={{ background: '#fff2f0' }}>
              <div class="stat-label" style={{ color: '#cf1322' }}>状态冲突</div>
              <div class="stat-value" style={{ color: '#cf1322' }}>
                {advanceFailures.filter(f => f.preserved).length}
              </div>
            </div>
            <div class="stat-card" style={{ background: '#fff7e6' }}>
              <div class="stat-label" style={{ color: '#d46b08' }}>跨门店/角色限制</div>
              <div class="stat-value" style={{ color: '#d46b08' }}>
                {advanceFailures.filter(f => !f.preserved && (f.errorReason.includes('门店限制') || f.errorReason.includes('无权'))).length}
              </div>
            </div>
            <div class="stat-card" style={{ background: '#e6f7ff' }}>
              <div class="stat-label" style={{ color: '#096dd9' }}>信息不完整</div>
              <div class="stat-value" style={{ color: '#096dd9' }}>
                {advanceFailures.filter(f => !f.preserved && f.missingFields).length}
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">合计失败</div>
              <div class="stat-value">{advanceFailures.length}</div>
            </div>
          </div>

          <div class="table-wrapper">
            {advanceLoading ? <div class="empty">加载中...</div> : advanceFailures.length === 0 ? <div class="empty">暂无批量推进失败记录</div> : (
              <table style={{ fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#fafafa' }}>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>订单号</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>操作人</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>原状态</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>目标状态</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>失败归因</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>缺少字段</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>补正角色</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>审计备注</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {advanceFailures.map((f) => {
                    const isConflict = f.preserved
                    const isLimit = !isConflict && (f.errorReason.includes('门店限制') || f.errorReason.includes('无权'))
                    const isMissing = !isConflict && !!f.missingFields
                    let reasonTag = null
                    if (isConflict) reasonTag = <span class="tag tag-warning">状态冲突保留原值</span>
                    else if (isLimit) reasonTag = <span class="tag tag-default">权限限制</span>
                    else if (isMissing) reasonTag = <span class="tag tag-danger">信息不完整</span>
                    return (
                      <tr key={f.id} style={{ borderBottom: '1px solid #fff2f0', background: isConflict ? '#fffbe6' : '#fffbfb' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <span class="text-primary cursor-pointer" onClick={() => window.location.hash = `/orders/${f.serviceOrderId}`}>
                            {f.orderNo}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div>{f.operator}</div>
                          <div class="text-xs text-secondary">{f.operatorRole}</div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span class="tag tag-default">{f.previousStatus || '-'}</span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span class="tag tag-warning">{f.targetLabel || f.targetStatus}</span>
                        </td>
                        <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                          <div style={{ marginBottom: 4 }}>{reasonTag}</div>
                          <div style={{ color: isConflict ? '#d46b08' : (isMissing ? '#ff4d4f' : '#595959'), fontSize: 12 }}>
                            {f.errorReason}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {f.missingFields ? (
                            f.missingFields.split(',').map(m => (
                              <span key={m} class="tag tag-danger" style={{ marginRight: 4, marginBottom: 2 }}>{m}</span>
                            ))
                          ) : <span class="text-tertiary">-</span>}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {f.correctRole ? <span class="tag tag-danger">{f.correctRole}</span> : <span class="text-tertiary">-</span>}
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 12 }}>
                          {f.auditRemark ? (
                            <div title={f.auditRemark} style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {f.auditRemark}
                            </div>
                          ) : <span class="text-tertiary">-</span>}
                        </td>
                        <td style={{ padding: '12px 16px', color: '#8c8c8c' }}>{f.createdAt}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            {advanceTotal > pageSize && (
              <div class="pagination">
                <div class="pagination-info">共 {advanceTotal} 条</div>
                <div class="pagination-actions">
                  <button class="pagination-btn" disabled={advancePage === 1} onClick={() => setAdvancePage(advancePage - 1)}>上一页</button>
                  <span style={{ padding: '0 12px' }}>第 {advancePage} 页</span>
                  <button class="pagination-btn" disabled={advancePage * pageSize >= advanceTotal} onClick={() => setAdvancePage(advancePage + 1)}>下一页</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

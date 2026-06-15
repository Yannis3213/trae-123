import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import api from '../utils/api.js'

export default function FailuresList() {
  const [list, setList] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)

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

  return (
    <div>
      <div class="breadcrumb">
        <span>🏠 首页</span>
        <span class="breadcrumb-sep">/</span>
        <span>批量导入中心</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">导入失败查询</span>
      </div>

      <div class="page-title">⚠️ 导入失败查询</div>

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
    </div>
  )
}

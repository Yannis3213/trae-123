import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import api from '../utils/api.js'

export default function Members() {
  const [list, setList] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ keyword: '', clinic: '全部' })

  useEffect(() => {
    loadList()
  }, [page, pageSize, filters])

  const loadList = async () => {
    setLoading(true)
    try {
      const params = { page, pageSize, ...filters }
      if (params.clinic === '全部') delete params.clinic
      const res = await api.listMembers(params)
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
        <span class="breadcrumb-current">会员列表</span>
      </div>

      <div class="page-title">👥 会员列表</div>

      <div class="card mb-4">
        <div class="grid grid-cols-3 gap-4" style={{ alignItems: 'flex-end' }}>
          <div class="form-item">
            <label>关键词搜索</label>
            <input
              class="form-input"
              placeholder="会员编号 / 姓名 / 手机号"
              value={filters.keyword}
              onInput={(e) => setFilters((f) => ({ ...f, keyword: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
            />
          </div>
          <div class="form-item">
            <label>门店</label>
            <select
              class="form-input"
              value={filters.clinic}
              onChange={(e) => {
                setFilters((f) => ({ ...f, clinic: e.target.value }))
                setPage(1)
              }}
            >
              <option value="全部">全部门店</option>
              <option value="朝阳门诊">朝阳门诊</option>
              <option value="海淀门诊">海淀门诊</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              class="btn"
              onClick={() => {
                setFilters({ keyword: '', clinic: '全部' })
                setPage(1)
              }}
            >重置</button>
            <button class="btn btn-primary" onClick={() => setPage(1)}>🔍 查询</button>
          </div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="grid grid-cols-4 gap-4">
          <div class="stat-card">
            <div class="stat-card-label">会员总数</div>
            <div class="stat-card-value primary">{total}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">总储值余额</div>
            <div class="stat-card-value success">
              ¥{list.reduce((s, m) => s + (m.balance || 0), 0).toLocaleString()}
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">平均余额</div>
            <div class="stat-card-value warning">
              ¥{total > 0 ? (list.reduce((s, m) => s + (m.balance || 0), 0) / total).toFixed(2) : '0.00'}
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">高价值会员(余额>5000)</div>
            <div class="stat-card-value purple">
              {list.filter((m) => (m.balance || 0) > 5000).length}
            </div>
          </div>
        </div>
      </div>

      <div class="table-wrapper">
        {loading ? (
          <div class="empty">加载中...</div>
        ) : list.length === 0 ? (
          <div class="empty">暂无会员数据</div>
        ) : (
          <div>
            <table style={{ fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#fafafa' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>会员编号</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>姓名</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>性别</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>年龄</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>手机号</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>所属门店</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>储值余额</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>注册时间</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#1890ff' }}>{m.memberNo}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div
                          style={{
                            width: 32, height: 32, borderRadius: '50%',
                            background: m.gender === '女' ? 'linear-gradient(135deg, #ff758c, #ff7eb3)' : 'linear-gradient(135deg, #1890ff, #722ed1)',
                            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 13, fontWeight: 600,
                          }}
                        >{m.name?.[0] || 'M'}</div>
                        {m.name}
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {m.gender ? (
                        <span class={`tag ${m.gender === '男' ? 'tag-primary' : 'tag-purple'}`}>{m.gender}</span>
                      ) : '-'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>{m.age || '-'}</td>
                    <td style={{ padding: '12px 16px' }}>{m.phone || '-'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span class="tag tag-info">{m.clinic}</span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <span class={`font-bold ${m.balance > 5000 ? 'text-success' : m.balance > 0 ? 'text-primary' : 'text-secondary'}`}>
                        ¥{(m.balance || 0).toLocaleString()}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#8c8c8c' }}>{m.createdAt}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <button
                        class="link-btn"
                        onClick={() => window.location.hash = `/orders?memberNo=${m.memberNo}`}
                      >查看服务单</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div class="pagination">
              <div class="pagination-info">共 <strong>{total}</strong> 条</div>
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
                <span style={{ padding: '0 12px' }}>第 {page} / {Math.ceil(total / pageSize) || 1} 页</span>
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

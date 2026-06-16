import { h } from 'preact'
import { useEffect, useState, useMemo } from 'preact/hooks'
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

const reasonTypeMap = {
  status_conflict: '状态冲突',
  clinic_restrict: '跨门店拒绝',
  role_restrict: '角色权限不足',
  missing_fields: '信息不完整',
  not_found: '记录不存在',
}
const correctRoleMap = {
  admin: '管理员', clinic_manager: '门店经理', finance: '财务',
  auditor: '审计员', nurse: '护士', doctor: '医生',
}

const reasonTypeTagColors = {
  status_conflict: 'tag-warning',
  clinic_restrict: 'tag-orange',
  role_restrict: 'tag-purple',
  missing_fields: 'tag-danger',
  not_found: 'tag-default',
  other: 'tag-info',
}

export default function OrdersQueue({ user }) {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const userRole = currentUser.role || ''
  const requiresAudit = userRole === 'finance' || userRole === 'auditor'

  const [list, setList] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState({})
  const [statusStats, setStatusStats] = useState([])

  const [filters, setFilters] = useState({
    keyword: '',
    status: '',
    clinic: '全部',
    serviceType: '',
    source: '',
    responsible: '',
    hasConflict: '',
    sortBy: 'updated_at',
    sortOrder: 'desc',
  })

  const [selected, setSelected] = useState(new Set())
  const [showBatchModal, setShowBatchModal] = useState(false)
  const [batchTarget, setBatchTarget] = useState('')
  const [batchRemark, setBatchRemark] = useState('')
  const [batchAuditRemark, setBatchAuditRemark] = useState('')
  const [batchLoading, setBatchLoading] = useState(false)
  const [batchResult, setBatchResult] = useState(null)
  const [batchFilter, setBatchFilter] = useState({ reasonType: '', correctRole: '' })
  const [statusOptions, setStatusOptions] = useState([])

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createForm, setCreateForm] = useState({})
  const [createError, setCreateError] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '')
    const statusParam = params.get('status')
    if (statusParam) {
      setFilters((f) => ({ ...f, status: statusParam }))
    }
    const conflict = params.get('hasConflict')
    if (conflict === 'true') {
      setFilters((f) => ({ ...f, hasConflict: 'true' }))
    }
  }, [])

  useEffect(() => {
    loadList()
    loadStatusOptions()
  }, [page, pageSize, filters])

  const loadStatusOptions = async () => {
    try {
      const opts = await api.getStatusOptions()
      setStatusOptions(opts)
    } catch (e) {}
  }

  const loadList = async () => {
    setLoading(true)
    try {
      const params = {
        page,
        pageSize,
        ...filters,
      }
      Object.keys(params).forEach((k) => {
        if (!params[k] || params[k] === '全部') delete params[k]
      })
      const res = await api.listOrders(params)
      setList(res.list || [])
      setTotal(res.total || 0)
      setSummary(res.summary || {})
      setStatusStats(res.statusStats || [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const toggleSelect = (id) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  const toggleSelectAll = () => {
    if (selected.size === list.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(list.map((o) => o.id)))
    }
  }

  const handleBatch = async () => {
    if (!batchTarget) return
    setBatchLoading(true)
    setBatchResult(null)
    setBatchFilter({ reasonType: '', correctRole: '' })
    try {
      const res = await api.batchUpdateStatus({
        ids: Array.from(selected),
        targetStatus: batchTarget,
        remark: batchRemark,
        auditRemark: batchAuditRemark,
      })
      setBatchResult(res)
      if (res.successCount > 0) {
        setSelected(new Set())
        loadList()
      }
    } catch (e) {
      alert('批量推进失败：' + e.message)
    } finally {
      setBatchLoading(false)
    }
  }

  const filteredStats = useMemo(() => {
    const all = [{ key: '', label: '全部', count: summary.total || total }]
    return [...all, ...statusStats.map((s) => ({ key: s.status, label: s.label, count: s.count }))]
  }, [statusStats, summary, total])

  const handleCreate = async () => {
    setCreateError('')
    try {
      await api.createOrder(createForm)
      setShowCreateModal(false)
      setCreateForm({})
      loadList()
      alert('创建成功')
    } catch (e) {
      setCreateError(e.message)
    }
  }

  const filteredFailures = useMemo(() => {
    const failures = (batchResult?.failures || []).map(f => {
      if (!f.reasonType) {
        const inferred = f.preserved ? 'status_conflict' :
          f.error?.includes('门店') ? 'clinic_restrict' :
          f.error?.includes('无权') ? 'role_restrict' :
          f.missing?.length ? 'missing_fields' : 'other'
        return { ...f, reasonType: inferred }
      }
      return f
    })
    return failures.filter(f => {
      if (batchFilter.reasonType && f.reasonType !== batchFilter.reasonType) return false
      if (batchFilter.correctRole && f.correctRole !== batchFilter.correctRole) return false
      return true
    })
  }, [batchResult, batchFilter])

  return (
    <div>
      <div class="breadcrumb">
        <span>🏠 首页</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">会员服务单队列</span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div class="page-title" style={{ margin: 0 }}>📋 会员服务单队列</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button class="btn" onClick={() => setShowCreateModal(true)}>
            ➕ 新建服务单
          </button>
          <button
            class="btn btn-primary"
            disabled={selected.size === 0}
            onClick={() => {
              setBatchResult(null)
              setBatchAuditRemark('')
              setBatchFilter({ reasonType: '', correctRole: '' })
              setShowBatchModal(true)
            }}
          >
            🚀 批量推进{selected.size > 0 && <span class="badge" style={{ marginLeft: 4 }}>{selected.size}</span>}
          </button>
        </div>
      </div>

      {/* 统计卡片 */}
      <div class="card mb-4">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div class="font-bold">状态统计（点击筛选）</div>
          <div class="text-sm text-secondary">
            共 <strong class="text-primary">{summary.total || 0}</strong> 笔 ·
            批量导入 <strong>{summary.batchCount || 0}</strong> ·
            状态冲突 <strong class={summary.conflictCount > 0 ? 'text-danger' : ''}>{summary.conflictCount || 0}</strong> ·
            已逾期 <strong class={summary.overdueCount > 0 ? 'text-warning' : ''}>{summary.overdueCount || 0}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {filteredStats.map((s) => (
            <div
              key={s.key || 'all'}
              onClick={() => {
                setFilters((f) => ({ ...f, status: s.key }))
                setPage(1)
              }}
              style={{
                padding: '10px 16px',
                borderRadius: 8,
                background: filters.status === s.key ? '#1890ff' : '#fafafa',
                color: filters.status === s.key ? '#fff' : '#262626',
                cursor: 'pointer',
                border: filters.status === s.key ? '1px solid #1890ff' : '1px solid #f0f0f0',
                minWidth: 100,
              }}
            >
              <div style={{ fontSize: 13, opacity: 0.9 }}>{s.label}</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{s.count}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 筛选条件 */}
      <div class="card mb-4">
        <div class="grid grid-cols-5 gap-3" style={{ alignItems: 'flex-end' }}>
          <div class="form-item">
            <label>关键词搜索</label>
            <input
              class="form-input"
              placeholder="订单号/会员/责任人"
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
          <div class="form-item">
            <label>服务类型</label>
            <select
              class="form-input"
              value={filters.serviceType}
              onChange={(e) => {
                setFilters((f) => ({ ...f, serviceType: e.target.value }))
                setPage(1)
              }}
            >
              <option value="">全部类型</option>
              <option>储值充值</option>
              <option>洁牙服务</option>
              <option>补牙治疗</option>
              <option>正畸服务</option>
              <option>种植牙</option>
              <option>美白服务</option>
              <option>根管治疗</option>
              <option>儿童齿科</option>
            </select>
          </div>
          <div class="form-item">
            <label>来源</label>
            <select
              class="form-input"
              value={filters.source}
              onChange={(e) => {
                setFilters((f) => ({ ...f, source: e.target.value }))
                setPage(1)
              }}
            >
              <option value="">全部</option>
              <option value="batch_import">批量导入</option>
              <option value="manual">手工录入</option>
            </select>
          </div>
          <div class="form-item">
            <label>冲突/逾期</label>
            <select
              class="form-input"
              value={filters.hasConflict}
              onChange={(e) => {
                setFilters((f) => ({ ...f, hasConflict: e.target.value }))
                setPage(1)
              }}
            >
              <option value="">全部</option>
              <option value="true">仅状态冲突</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
          <button
            class="btn"
            onClick={() => {
              setFilters({
                keyword: '', status: '', clinic: '全部', serviceType: '',
                source: '', responsible: '', hasConflict: '',
                sortBy: 'updated_at', sortOrder: 'desc',
              })
              setPage(1)
            }}
          >重置</button>
          <button class="btn btn-primary" onClick={() => setPage(1)}>🔍 查询</button>
        </div>
      </div>

      {/* 已选中提示 */}
      {selected.size > 0 && (
        <div class="alert alert-info mb-4">
          <span>✅</span>
          <div>
            已选择 <strong>{selected.size}</strong> 条服务单
            <button
              class="link-btn"
              style={{ marginLeft: 16 }}
              onClick={() => setSelected(new Set())}
            >清除选择</button>
          </div>
        </div>
      )}

      {/* 列表 */}
      <div class="table-wrapper">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ minWidth: 1400 }}>
            <thead>
              <tr>
                <th style={{ width: 40, padding: '12px 8px' }}>
                  <input
                    type="checkbox"
                    checked={selected.size === list.length && list.length > 0}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>订单号</th>
                <th>会员信息</th>
                <th>门店</th>
                <th>服务类型</th>
                <th style={{ textAlign: 'right' }}>金额</th>
                <th>状态</th>
                <th>责任人</th>
                <th>截止时间</th>
                <th>核验标记</th>
                <th>审计备注</th>
                <th>补正角色</th>
                <th>来源</th>
                <th style={{ width: 160 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colspan="14" class="empty">加载中...</td></tr>
              ) : list.length === 0 ? (
                <tr><td colspan="14" class="empty">暂无数据</td></tr>
              ) : list.map((order) => (
                <tr key={order.id} style={{
                  background: order.isOverdue ? '#fff7e6' : (order.status === 'conflict' ? '#fff2f0' : ''),
                }}>
                  <td style={{ padding: '12px 8px' }}>
                    <input
                      type="checkbox"
                      checked={selected.has(order.id)}
                      onChange={() => toggleSelect(order.id)}
                    />
                  </td>
                  <td>
                    <div class="font-medium text-primary">{order.orderNo}</div>
                    <div class="text-sm text-tertiary">{order.createdAt}</div>
                  </td>
                  <td>
                    <div class="font-medium">{order.memberName}</div>
                    <div class="text-sm text-secondary">{order.memberNo}</div>
                  </td>
                  <td>{order.clinic}</td>
                  <td>
                    <span class={`tag ${order.serviceType === '储值充值' ? 'tag-success' : order.serviceType === '种植牙' ? 'tag-purple' : order.serviceType === '正畸服务' ? 'tag-primary' : 'tag-default'}`}>
                      {order.serviceType}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div class="font-bold text-primary">¥{order.amount.toFixed(2)}</div>
                    <div class="text-sm text-tertiary">
                      储¥{order.storedAmount.toFixed(0)} / 消¥{order.consumedAmount.toFixed(0)}
                    </div>
                  </td>
                  <td>
                    <span class={`tag ${statusColors[order.status] || 'tag-default'}`}>
                      {order.statusLabel}
                    </span>
                    {order.isOverdue && <span class="tag tag-danger" style={{ marginLeft: 4 }}>逾期</span>}
                  </td>
                  <td>
                    <div>{order.responsible || <span class="text-danger">未设置</span>}</div>
                  </td>
                  <td>
                    <div class={order.isOverdue ? 'text-danger' : ''}>{order.deadline || <span class="text-tertiary">-</span>}</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {order.processOpinion && <span title="处理意见" class="tag tag-primary">💬</span>}
                      {order.auditRemark && <span title="审计备注" class="tag tag-purple">🔍</span>}
                      {order.attachmentCount > 0 && <span title={`附件${order.attachmentCount}个`} class="tag tag-info">📎{order.attachmentCount}</span>}
                      {order.trackCount > 0 && <span title={`轨迹${order.trackCount}条`} class="tag tag-warning">📝{order.trackCount}</span>}
                      {order.failCount > 0 && <span title={`失败${order.failCount}条`} class="tag tag-danger">⚠️</span>}
                    </div>
                  </td>
                  <td>
                    {order.auditRemark
                      ? (order.auditRemark.length > 20
                        ? <span title={order.auditRemark}>{order.auditRemark.slice(0, 20)}...</span>
                        : order.auditRemark)
                      : <span class="text-tertiary">-</span>}
                  </td>
                  <td>
                    {order.correctRole
                      ? <span class="tag tag-danger">{order.correctRole}</span>
                      : <span class="text-tertiary">-</span>}
                  </td>
                  <td>
                    <span class={`tag ${order.source === 'batch_import' ? 'tag-orange' : 'tag-default'}`}>
                      {order.sourceLabel}
                    </span>
                    {order.importBatchNo && (
                      <div class="text-sm text-tertiary" style={{ cursor: 'pointer' }}
                        onClick={() => window.location.hash = `/import/batches/${order.importBatchNo}`}
                      >
                        {order.importBatchNo}
                      </div>
                    )}
                  </td>
                  <td>
                    <button class="link-btn" onClick={() => window.location.hash = `/orders/${order.id}`}>详情</button>
                    <button
                      class="link-btn"
                      onClick={() => {
                        setSelected(new Set([order.id]))
                        setBatchResult(null)
                        setBatchAuditRemark('')
                        setBatchFilter({ reasonType: '', correctRole: '' })
                        setShowBatchModal(true)
                      }}
                    >推进</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <div class="pagination-info">
            共 <strong>{total}</strong> 条 · 第 {page} / {Math.ceil(total / pageSize) || 1} 页
          </div>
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
              <option value="10">10条/页</option>
              <option value="20">20条/页</option>
              <option value="50">50条/页</option>
              <option value="100">100条/页</option>
            </select>
            <button
              class="pagination-btn"
              disabled={page === 1}
              onClick={() => setPage(1)}
            >首页</button>
            <button
              class="pagination-btn"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >上一页</button>
            {Array.from({ length: Math.min(5, Math.ceil(total / pageSize)) }).map((_, i) => {
              let p = page - 2 + i
              if (p < 1) p = i + 1
              if (p > Math.ceil(total / pageSize)) return null
              return (
                <button
                  key={p}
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

      {/* 批量推进弹窗 */}
      {showBatchModal && (
        <div class="modal-mask" onClick={() => {
          if (!batchLoading) setShowBatchModal(false)
        }}>
          <div class="modal" style={{ width: 640 }} onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              🚀 批量推进状态（{selected.size} 条）
              <button class="modal-close" onClick={() => setShowBatchModal(false)}>×</button>
            </div>
            <div class="modal-body">
              {batchResult ? (
                <div>
                  <div class={`alert ${batchResult.failCount === 0 ? 'alert-success' : batchResult.successCount === 0 ? 'alert-danger' : 'alert-warning'}`}>
                    <span>📢</span>
                    <div>
                      {batchResult.message}
                    </div>
                  </div>
                  {batchResult.failures && batchResult.failures.length > 0 && (
                    <div>
                      <div class="grid grid-cols-3 gap-3 mb-3" style={{ alignItems: 'flex-end' }}>
                        <div class="form-item" style={{ marginBottom: 0 }}>
                          <label style={{ fontSize: 12 }}>失败归因</label>
                          <select
                            class="form-input"
                            style={{ fontSize: 12 }}
                            value={batchFilter.reasonType}
                            onChange={(e) => setBatchFilter((f) => ({ ...f, reasonType: e.target.value }))}
                          >
                            <option value="">全部归因</option>
                            {Object.keys(reasonTypeMap).map((k) => (
                              <option key={k} value={k}>{reasonTypeMap[k]}</option>
                            ))}
                          </select>
                        </div>
                        <div class="form-item" style={{ marginBottom: 0 }}>
                          <label style={{ fontSize: 12 }}>补正角色</label>
                          <select
                            class="form-input"
                            style={{ fontSize: 12 }}
                            value={batchFilter.correctRole}
                            onChange={(e) => setBatchFilter((f) => ({ ...f, correctRole: e.target.value }))}
                          >
                            <option value="">全部角色</option>
                            {Object.keys(correctRoleMap).map((k) => (
                              <option key={k} value={k}>{correctRoleMap[k]}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <button
                            class="btn"
                            style={{ fontSize: 12 }}
                            onClick={() => setBatchFilter({ reasonType: '', correctRole: '' })}
                          >重置</button>
                        </div>
                      </div>
                      <div class="font-bold mb-2 text-danger">⚠️ 失败明细（共 {filteredFailures.length} / {batchResult.failCount} 条筛选结果）</div>
                      <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid #f0f0f0', borderRadius: 8 }}>
                        <table style={{ fontSize: 12 }}>
                          <thead>
                            <tr style={{ background: '#fafafa' }}>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>订单ID</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>错误原因</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>原状态</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>补正角色</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>审计备注</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredFailures.map((f, i) => (
                              <tr key={i} style={{ borderBottom: '1px solid #f0f0f0' }}>
                                <td style={{ padding: '8px 12px' }}>#{f.id}</td>
                                <td style={{ padding: '8px 12px' }}>
                                  <div style={{ marginBottom: 4 }}>
                                    <span class={`tag ${reasonTypeTagColors[f.reasonType] || 'tag-default'}`}>
                                      {reasonTypeMap[f.reasonType] || '其他'}
                                    </span>
                                  </div>
                                  {f.preserved ? (
                                    <span class="tag tag-warning">
                                      {f.currentLabel} → 保留原值 · {f.error}
                                    </span>
                                  ) : f.missing ? (
                                    <div>
                                      <span class="tag tag-danger">缺少字段：{f.missing?.join('、')}</span>
                                      <div class="text-sm text-danger mt-1">{f.error}</div>
                                    </div>
                                  ) : (
                                    <span class="text-danger">{f.error}</span>
                                  )}
                                </td>
                                <td style={{ padding: '8px 12px', fontSize: 12 }}>
                                  {f.previousStatus ? <span class="tag tag-default">{f.currentLabel || f.previousStatus}</span> : '-'}
                                </td>
                                <td style={{ padding: '8px 12px', color: '#1890ff', fontSize: 12 }}>
                                  {f.correctRole || f.needBy || f.needCorrectBy || '请联系上级'}
                                </td>
                                <td style={{ padding: '8px 12px', fontSize: 12 }}>
                                  {f.auditRemark || '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop: 16, textAlign: 'right' }}>
                    <button
                      class="btn btn-primary"
                      onClick={() => {
                        setShowBatchModal(false)
                        setBatchResult(null)
                        setBatchAuditRemark('')
                        setBatchFilter({ reasonType: '', correctRole: '' })
                      }}
                    >关闭</button>
                  </div>
                </div>
              ) : (
                <div>
                  <div class="conflict-box">
                    <div class="conflict-box-title">
                      ⚠️ 队列刷新前核验规则
                    </div>
                    <ul style={{ fontSize: 13, lineHeight: 1.8, margin: 0, paddingLeft: 20 }}>
                      <li>必须核验：<strong>责任人</strong>（门店经理分配）、<strong>截止时间</strong>（责任人设定）、<strong>处理意见</strong>（处理人填写）</li>
                      <li>角色必填：<strong>审计备注</strong>（财务/审计角色推进时必填）</li>
                      <li>状态冲突：保留原值，并提示需要谁补正</li>
                      <li>已完成订单：仅系统管理员可修改</li>
                    </ul>
                  </div>

                  <div class="form-item mb-4">
                    <label>目标状态 <span class="text-danger">*</span></label>
                    <select
                      class="form-input"
                      value={batchTarget}
                      onChange={(e) => setBatchTarget(e.target.value)}
                    >
                      <option value="">请选择要推进到的状态</option>
                      {statusOptions.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                  <div class="form-item mb-4">
                    <label>推进备注</label>
                    <textarea
                      class="form-input"
                      rows={3}
                      placeholder="请填写批量推进的原因或说明..."
                      value={batchRemark}
                      onInput={(e) => setBatchRemark(e.target.value)}
                    />
                  </div>
                  <div class="form-item mb-4">
                    <label>审计备注 {requiresAudit && <span class="text-danger">*</span>}</label>
                    <textarea
                      class="form-input"
                      rows={2}
                      placeholder={requiresAudit ? "财务/审计角色必填" : "可选，填写审计意见..."}
                      value={batchAuditRemark}
                      onInput={(e) => setBatchAuditRemark(e.target.value)}
                    />
                    {requiresAudit && <div style={{fontSize:11,color:'#ff4d4f',marginTop:2}}>当前角色必须填写审计备注</div>}
                  </div>
                </div>
              )}
            </div>
            {!batchResult && (
              <div class="modal-footer">
                <button class="btn" onClick={() => setShowBatchModal(false)} disabled={batchLoading}>取消</button>
                <button
                  class="btn btn-primary"
                  onClick={handleBatch}
                  disabled={!batchTarget || batchLoading}
                >
                  {batchLoading ? '处理中...' : `确认推进 ${selected.size} 条`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 新建服务单弹窗 */}
      {showCreateModal && (
        <div class="modal-mask" onClick={() => setShowCreateModal(false)}>
          <div class="modal" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              ➕ 新建会员服务单
              <button class="modal-close" onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <div class="modal-body">
              {createError && <div class="alert alert-danger">{createError}</div>}
              <div class="form-row">
                <div class="form-item" style={{ flex: 1 }}>
                  <label>会员编号 <span class="text-danger">*</span></label>
                  <input
                    class="form-input"
                    placeholder="例：M001"
                    value={createForm.memberNo || ''}
                    onInput={(e) => setCreateForm({ ...createForm, memberNo: e.target.value })}
                  />
                </div>
                <div class="form-item" style={{ flex: 1 }}>
                  <label>会员姓名</label>
                  <input
                    class="form-input"
                    placeholder="可留空，自动从会员库读取"
                    value={createForm.memberName || ''}
                    onInput={(e) => setCreateForm({ ...createForm, memberName: e.target.value })}
                  />
                </div>
              </div>
              <div class="form-row">
                <div class="form-item" style={{ flex: 1 }}>
                  <label>门店 <span class="text-danger">*</span></label>
                  <select
                    class="form-input"
                    value={createForm.clinic || '朝阳门诊'}
                    onChange={(e) => setCreateForm({ ...createForm, clinic: e.target.value })}
                  >
                    <option>朝阳门诊</option>
                    <option>海淀门诊</option>
                  </select>
                </div>
                <div class="form-item" style={{ flex: 1 }}>
                  <label>服务类型 <span class="text-danger">*</span></label>
                  <select
                    class="form-input"
                    value={createForm.serviceType || '洁牙服务'}
                    onChange={(e) => setCreateForm({ ...createForm, serviceType: e.target.value })}
                  >
                    <option>储值充值</option><option>洁牙服务</option><option>补牙治疗</option>
                    <option>正畸服务</option><option>种植牙</option><option>美白服务</option>
                    <option>根管治疗</option><option>儿童齿科</option>
                  </select>
                </div>
              </div>
              <div class="form-row">
                <div class="form-item" style={{ flex: 1 }}>
                  <label>金额 <span class="text-danger">*</span></label>
                  <input
                    type="number"
                    class="form-input"
                    placeholder="0.00"
                    value={createForm.amount || ''}
                    onInput={(e) => setCreateForm({ ...createForm, amount: Number(e.target.value) })}
                  />
                </div>
                <div class="form-item" style={{ flex: 1 }}>
                  <label>责任人</label>
                  <input
                    class="form-input"
                    placeholder="例：导诊护士-王芳"
                    value={createForm.responsible || ''}
                    onInput={(e) => setCreateForm({ ...createForm, responsible: e.target.value })}
                  />
                </div>
              </div>
              <div class="form-row">
                <div class="form-item" style={{ flex: 1 }}>
                  <label>截止时间</label>
                  <input
                    type="datetime-local"
                    class="form-input"
                    value={createForm.deadline || ''}
                    onInput={(e) => setCreateForm({ ...createForm, deadline: e.target.value.replace('T', ' ') + ':00' })}
                  />
                </div>
              </div>
              <div class="form-item">
                <label>处理意见</label>
                <textarea
                  class="form-input"
                  rows={2}
                  value={createForm.processOpinion || ''}
                  onInput={(e) => setCreateForm({ ...createForm, processOpinion: e.target.value })}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowCreateModal(false)}>取消</button>
              <button class="btn btn-primary" onClick={handleCreate}>确认创建</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

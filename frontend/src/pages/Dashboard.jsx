import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import api from '../utils/api.js'

export default function Dashboard({ user }) {
  const [stats, setStats] = useState(null)
  const [clinicStats, setClinicStats] = useState([])
  const [serviceStats, setServiceStats] = useState([])
  const [loading, setLoading] = useState(true)
  const [recentFailures, setRecentFailures] = useState([])

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [s, c, sv, f] = await Promise.all([
        api.dashboardStats(),
        api.clinicStats(),
        api.serviceTypeStats(),
        api.listAllFailures({ page: 1, pageSize: 5 }),
      ])
      setStats(s)
      setClinicStats(c)
      setServiceStats(sv)
      setRecentFailures(f.list || [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 100, color: '#8c8c8c' }}>加载中...</div>
  }

  const go = (p) => { window.location.hash = p }

  return (
    <div>
      <div class="breadcrumb">
        <span>🏠 首页</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">数据总览</span>
      </div>

      {/* 告警 */}
      {stats?.alerts?.filter((a) => a.count > 0).map((alert, i) => (
        <div
          key={i}
          class={`alert ${alert.level === 'danger' ? 'alert-danger' : alert.level === 'warning' ? 'alert-warning' : 'alert-info'}`}
          style={{ cursor: 'pointer' }}
          onClick={() => go(alert.action)}
        >
          <span style={{ fontSize: 18 }}>
            {alert.type === 'overdue' ? '⏰' : alert.type === 'conflict' ? '⚔️' : '📥'}
          </span>
          <div style={{ flex: 1 }}>
            <strong>{alert.count}</strong> {alert.message}
          </div>
          <span style={{ textDecoration: 'underline' }}>去处理 →</span>
        </div>
      ))}

      {/* 核心指标卡片 */}
      <div class="grid grid-cols-5 gap-4 mb-6">
        <div class="stat-card" onClick={() => go('/orders')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-label">服务单总数</div>
          <div class="stat-card-value primary">{stats?.overview?.totalOrders || 0}</div>
          <div class="stat-card-footer">
            总金额 ¥{(stats?.overview?.totalAmount || 0).toLocaleString()}
          </div>
        </div>

        <div class="stat-card" onClick={() => go('/orders?status=pending_verify')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-label">待核验/待审计</div>
          <div class="stat-card-value warning">
            {(stats?.statusBreakdown?.find((s) => s.key === 'pending_verify')?.count || 0) +
             (stats?.statusBreakdown?.find((s) => s.key === 'pending_audit')?.count || 0)}
          </div>
          <div class="stat-card-footer">需要财务/护士核验</div>
        </div>

        <div class="stat-card" onClick={() => go('/orders?status=pending_followup')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-label">待回访/处理中</div>
          <div class="stat-card-value purple">
            {(stats?.statusBreakdown?.find((s) => s.key === 'pending_followup')?.count || 0) +
             (stats?.statusBreakdown?.find((s) => s.key === 'processing')?.count || 0)}
          </div>
          <div class="stat-card-footer">护士/经理跟进处理</div>
        </div>

        <div class="stat-card" onClick={() => go('/orders?hasConflict=true')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-label">状态冲突</div>
          <div class="stat-card-value danger">{stats?.overview?.conflict || 0}</div>
          <div class="stat-card-footer">需审计/管理员判定</div>
        </div>

        <div class="stat-card">
          <div class="stat-card-label">导入成功率</div>
          <div class="stat-card-value success">
            {stats?.importStats?.successRate ? stats.importStats.successRate.toFixed(1) : 0}%
          </div>
          <div class="stat-card-footer">
            成功 {stats?.importStats?.success || 0} / 失败 {stats?.importStats?.fail || 0}
          </div>
        </div>
      </div>

      {/* 金额对账和会员储值 */}
      <div class="grid grid-cols-2 gap-4 mb-6">
        <div class="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div class="font-bold text-lg">💰 储值/消费金额对账</div>
            <span class="tag tag-info">列表统计与明细一致</span>
          </div>
          <div class="grid grid-cols-3 gap-4 mb-4">
            <div style={{ padding: 16, background: '#f6ffed', borderRadius: 8 }}>
              <div class="text-sm text-secondary mb-1">会员储值总额</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#389e0d' }}>
                ¥{(stats?.overview?.storedAmount || 0).toLocaleString()}
              </div>
            </div>
            <div style={{ padding: 16, background: '#fffbe6', borderRadius: 8 }}>
              <div class="text-sm text-secondary mb-1">会员消费总额</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#d48806' }}>
                ¥{(stats?.overview?.consumedAmount || 0).toLocaleString()}
              </div>
            </div>
            <div style={{ padding: 16, background: '#e6f7ff', borderRadius: 8 }}>
              <div class="text-sm text-secondary mb-1">金额合计</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#096dd9' }}>
                ¥{((stats?.overview?.storedAmount || 0) + (stats?.overview?.consumedAmount || 0)).toLocaleString()}
              </div>
            </div>
          </div>
          <div class="progress-bar mb-2">
            <div
              class="progress-bar-fill success"
              style={{ width: `${(stats?.overview?.totalAmount ? (stats.overview.storedAmount / stats.overview.totalAmount * 100) : 0)}%` }}
            />
          </div>
          <div class="text-sm text-secondary">
            储值占比 {stats?.overview?.totalAmount ? ((stats.overview.storedAmount / stats.overview.totalAmount) * 100).toFixed(1) : 0}% ·
            消费占比 {stats?.overview?.totalAmount ? ((stats.overview.consumedAmount / stats.overview.totalAmount) * 100).toFixed(1) : 0}%
          </div>
        </div>

        <div class="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div class="font-bold text-lg">👥 会员储值概览</div>
            <button class="btn btn-sm btn-primary" onClick={() => go('/members')}>查看会员 →</button>
          </div>
          <div class="grid grid-cols-3 gap-4 mb-4">
            <div style={{ padding: 16, background: '#f9f0ff', borderRadius: 8 }}>
              <div class="text-sm text-secondary mb-1">会员总数</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#531dab' }}>{stats?.memberStats?.total || 0}</div>
            </div>
            <div style={{ padding: 16, background: '#fff7e6', borderRadius: 8 }}>
              <div class="text-sm text-secondary mb-1">有余额会员</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#d46b08' }}>{stats?.memberStats?.withBalance || 0}</div>
            </div>
            <div style={{ padding: 16, background: '#e6fffb', borderRadius: 8 }}>
              <div class="text-sm text-secondary mb-1">平均余额</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#08979c' }}>
                ¥{(stats?.memberStats?.avgBalance || 0).toLocaleString()}
              </div>
            </div>
          </div>
          <div class="text-sm text-secondary" style={{ padding: 12, background: '#fafafa', borderRadius: 8 }}>
            💡 会员储值总余额：<strong class="text-primary">¥{(stats?.memberStats?.totalBalance || 0).toLocaleString()}</strong>
          </div>
        </div>
      </div>

      {/* 状态分布 + 服务类型 */}
      <div class="grid grid-cols-2 gap-4 mb-6">
        <div class="card">
          <div class="font-bold text-lg mb-4">📊 服务单状态分布</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {stats?.statusBreakdown?.map((s) => {
              const pct = stats?.overview?.totalOrders ? (s.count / stats.overview.totalOrders * 100) : 0
              return (
                <div key={s.key} onClick={() => go(`/orders?status=${s.key}`)} style={{ cursor: 'pointer' }}>
                  <div class="flex justify-between items-center mb-1">
                    <span class="text-sm font-medium">{s.label}</span>
                    <span class="text-sm font-bold text-secondary">{s.count} ({pct.toFixed(1)}%)</span>
                  </div>
                  <div class="progress-bar">
                    <div
                      class={`progress-bar-fill ${s.key === 'completed' ? 'success' : s.key === 'conflict' || s.key === 'rejected' ? 'danger' : s.key.startsWith('pending') ? 'warning' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div class="card">
          <div class="font-bold text-lg mb-4">🏥 门店维度统计</div>
          <table style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#fafafa' }}>
                <th style={{ padding: '8px 12px', textAlign: 'left' }}>门店</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>总数</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>完成</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>冲突</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>完成率</th>
              </tr>
            </thead>
            <tbody>
              {clinicStats.map((c) => (
                <tr key={c.clinic} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 500 }}>{c.clinic}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>{c.total}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#52c41a' }}>{c.completed}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: c.conflict > 0 ? '#ff4d4f' : '#8c8c8c' }}>
                    {c.conflict > 0 ? <span class="tag tag-danger">{c.conflict}</span> : c.conflict}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                    <div class="progress-bar" style={{ width: 80, display: 'inline-block', marginRight: 8 }}>
                      <div class="progress-bar-fill success" style={{ width: `${c.completionRate || 0}%` }} />
                    </div>
                    {(c.completionRate || 0).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 服务类型 + 最近导入失败 */}
      <div class="grid grid-cols-2 gap-4">
        <div class="card">
          <div class="font-bold text-lg mb-4">🦷 服务类型分析</div>
          <table style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#fafafa' }}>
                <th style={{ padding: '8px 12px', textAlign: 'left' }}>服务类型</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>单数</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>总金额</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>储值/消费</th>
              </tr>
            </thead>
            <tbody>
              {serviceStats.map((s) => (
                <tr key={s.serviceType} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 500 }}>{s.serviceType}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>{s.count}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#1890ff', fontWeight: 600 }}>
                    ¥{s.totalAmount.toLocaleString()}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontSize: 12, color: '#8c8c8c' }}>
                    ¥{s.storedAmount.toFixed(0)} / ¥{s.consumed.toFixed(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div class="font-bold text-lg">⚠️ 最近导入失败</div>
            <button class="btn btn-sm" onClick={() => go('/import/failures')}>查看全部 →</button>
          </div>
          {recentFailures.length === 0 ? (
            <div class="empty">暂无失败记录</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recentFailures.map((f) => (
                <div
                  key={f.id}
                  style={{
                    padding: 12,
                    border: '1px solid #ffccc7',
                    background: '#fff2f0',
                    borderRadius: 8,
                    cursor: 'pointer',
                  }}
                  onClick={() => go(`/import/batches/${f.batchNo}`)}
                >
                  <div class="flex justify-between items-start mb-1">
                    <span class="tag tag-danger">失败</span>
                    <span class="text-sm text-tertiary">{f.createdAt}</span>
                  </div>
                  <div class="text-sm mb-1">
                    <strong>{f.memberNo || '-'}</strong> / {f.orderNo || `行${f.rowIndex}`}
                  </div>
                  <div class="text-sm text-danger">{f.errorReason}</div>
                  <div class="text-sm text-tertiary mt-1">批次: {f.batchNo}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

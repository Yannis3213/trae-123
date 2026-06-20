'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { getUser, ROLES, getUserRole, STATUS_MAP, SCENARIO_MAP } from '@/lib/auth'
import api from '@/lib/api'

const STATUS_TABS = [
  { key: 'all', label: '全部' },
  { key: 'pending_signoff', label: '待签收' },
  { key: 'exception_return', label: '异常回传' },
  { key: 'signoff_completed', label: '签收完成' },
]

const STATUS_BADGE_MAP = {
  pending_signoff: 'badge-warning',
  exception_return: 'badge-danger',
  signoff_completed: 'badge-success',
}

const SCENARIO_BADGE_MAP = {
  smooth: 'badge-success',
  missing_evidence: 'badge-warning',
  overdue: 'badge-danger',
  return_correction: 'badge-info',
  status_conflict: 'badge-secondary',
}

const MOCK_ORDERS = [
  {
    id: 'AF-2026-0001',
    order_no: 'AF-2026-0001',
    patent_no: 'ZL202310123456.7',
    patent_name: '一种基于人工智能的图像识别方法',
    applicant: '北京智慧科技有限公司',
    fee_year: 4,
    fee_amount: 1200,
    due_date: '2026-06-28',
    status: 'pending_signoff',
    scenario: 'smooth',
    created_by: '张登记',
    created_at: '2026-06-20 09:15',
    has_evidence: true,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0002',
    order_no: 'AF-2026-0002',
    patent_no: 'ZL202220987654.3',
    patent_name: '新型节能空调控制系统及装置',
    applicant: '深圳绿色能源科技集团',
    fee_year: 5,
    fee_amount: 1800,
    due_date: '2026-07-05',
    status: 'pending_signoff',
    scenario: 'missing_evidence',
    created_by: '张登记',
    created_at: '2026-06-19 14:22',
    has_evidence: false,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0003',
    order_no: 'AF-2026-0003',
    patent_no: 'ZL202130456789.1',
    patent_name: '智能穿戴设备外观设计',
    applicant: '上海创新设计工作室',
    fee_year: 6,
    fee_amount: 900,
    due_date: '2026-06-25',
    status: 'signoff_completed',
    scenario: 'smooth',
    created_by: '张登记',
    created_at: '2026-06-18 11:08',
    has_evidence: true,
    voucher_no: 'PAY20260625001',
  },
  {
    id: 'AF-2026-0004',
    order_no: 'AF-2026-0004',
    patent_no: 'ZL202010223344.5',
    patent_name: '高性能数据加密算法及实现',
    applicant: '杭州安全科技股份有限公司',
    fee_year: 7,
    fee_amount: 2500,
    due_date: '2026-06-30',
    status: 'exception_return',
    scenario: 'return_correction',
    created_by: '张登记',
    created_at: '2026-06-15 16:45',
    has_evidence: false,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0005',
    order_no: 'AF-2026-0005',
    patent_no: 'ZL202320112233.8',
    patent_name: '便携式医疗检测仪结构设计',
    applicant: '广州医疗器械有限公司',
    fee_year: 4,
    fee_amount: 1100,
    due_date: '2026-07-10',
    status: 'pending_signoff',
    scenario: 'smooth',
    created_by: '张登记',
    created_at: '2026-06-21 08:30',
    has_evidence: true,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0006',
    order_no: 'AF-2026-0006',
    patent_no: 'ZL202110556677.2',
    patent_name: '自动驾驶车辆路径规划系统',
    applicant: '北京智能汽车研究院',
    fee_year: 6,
    fee_amount: 3200,
    due_date: '2026-07-15',
    status: 'signoff_completed',
    scenario: 'smooth',
    created_by: '张登记',
    created_at: '2026-06-17 15:20',
    has_evidence: true,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0007',
    order_no: 'AF-2026-0007',
    patent_no: 'ZL202230889900.4',
    patent_name: '智能家居控制面板（方形）',
    applicant: '成都物联科技有限公司',
    fee_year: 5,
    fee_amount: 700,
    due_date: '2026-07-20',
    status: 'pending_signoff',
    scenario: 'missing_evidence',
    created_by: '系统自动',
    created_at: '2026-06-21 07:00',
    has_evidence: false,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0008',
    order_no: 'AF-2026-0008',
    patent_no: 'ZL201910123456.0',
    patent_name: '区块链数据存证方法及系统',
    applicant: '南京链证科技有限公司',
    fee_year: 8,
    fee_amount: 4000,
    due_date: '2026-06-27',
    status: 'exception_return',
    scenario: 'overdue',
    created_by: '张登记',
    created_at: '2026-06-16 10:30',
    has_evidence: true,
    voucher_no: '',
  },
  {
    id: 'AF-2026-0009',
    order_no: 'AF-2026-0009',
    patent_no: 'ZL202210334455.6',
    patent_name: '新型环保材料生产工艺',
    applicant: '苏州新材料研究院',
    fee_year: 5,
    fee_amount: 1500,
    due_date: '2026-07-02',
    status: 'signoff_completed',
    scenario: 'smooth',
    created_by: '张登记',
    created_at: '2026-06-14 09:50',
    has_evidence: true,
    voucher_no: 'PAY20260702003',
  },
]

const DEFAULT_SUMMARY = {
  my_todo: 5,
  month_processed: 42,
  exception_count: 2,
  completion_rate: 92.3,
  reminder_count: 3,
  confirm_count: 2,
  writeback_count: 1,
}

export default function HomePage() {
  const router = useRouter()
  const [user, setUserState] = useState(null)
  const [activeTab, setActiveTab] = useState('all')
  const [orders, setOrders] = useState([])
  const [summary, setSummary] = useState(DEFAULT_SUMMARY)
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  const fetchData = async () => {
    setLoading(true)
    try {
      const [ordersRes, summaryRes] = await Promise.all([
        api.get('/api/orders'),
        api.get('/api/orders/summary'),
      ])
      setOrders((ordersRes.data || []).map((o) => ({ ...o.base, created_by: o.created_by_name })))
      setSummary(summaryRes.data || DEFAULT_SUMMARY)
    } catch {
      setOrders(MOCK_ORDERS)
      setSummary(DEFAULT_SUMMARY)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const u = getUser()
    setUserState(u)
    fetchData()
  }, [])

  const role = user?.role || 'registrar'

  const filteredOrders = useMemo(() => {
    let list = [...orders]
    if (activeTab !== 'all') {
      list = list.filter((o) => o.status === activeTab)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter(
        (o) =>
          (o.order_no || o.id).toLowerCase().includes(q) ||
          (o.patent_no || '').toLowerCase().includes(q) ||
          (o.patent_name || '').toLowerCase().includes(q) ||
          (o.applicant || '').toLowerCase().includes(q)
      )
    }
    return list
  }, [orders, activeTab, searchQuery])

  const statusCounts = useMemo(() => {
    const counts = { all: orders.length }
    Object.keys(STATUS_MAP).forEach((k) => {
      counts[k] = orders.filter((o) => o.status === k).length
    })
    return counts
  }, [orders])

  const handleSummaryClick = (type) => {
    const today = new Date()
    const sevenDaysLater = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
    const dateStr = sevenDaysLater.toISOString().slice(0, 10)

    if (type === 'reminder') {
      setActiveTab('pending_signoff')
    } else if (type === 'confirm') {
      setActiveTab('pending_signoff')
    } else if (type === 'writeback') {
      setActiveTab('signoff_completed')
    }
  }

  const handleRowClick = (id) => {
    router.push(`/orders/${id}`)
  }

  return (
    <div>
      <div className="page-title">
        <div>
          <h2 className="page-title-text">
            {user?.real_name || user?.name ? `${user.real_name || user.name}的工作台` : '工作台'}
            <span
              className="badge badge-primary"
              style={{ marginLeft: '10px', fontSize: '11px' }}
            >
              {ROLES[role]}
            </span>
          </h2>
          <div style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
            {new Date().toLocaleDateString('zh-CN', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          {role === 'registrar' && (
            <button className="btn btn-primary" onClick={() => router.push('/import')}>
              ⬆ 批量导入
            </button>
          )}
          <button className="btn btn-outline" onClick={() => fetchData()}>
            🔄 刷新数据
          </button>
        </div>
      </div>

      <div className="summary-grid">
        <div className="summary-card primary">
          <div className="summary-label">📋 我的待办</div>
          <div className="summary-value">{summary.my_todo ?? 0}</div>
          <div className="summary-trend">需要处理的缴纳单</div>
        </div>
        <div className="summary-card success">
          <div className="summary-label">✅ 本月处理</div>
          <div className="summary-value">{summary.month_processed ?? 0}</div>
          <div className="summary-trend">本月已处理的单据数</div>
        </div>
        <div className="summary-card danger">
          <div className="summary-label">⚠️ 异常单数</div>
          <div className="summary-value">{summary.exception_count ?? 0}</div>
          <div className="summary-trend">异常/退回的缴纳单</div>
        </div>
        <div className="summary-card info">
          <div className="summary-label">📊 完成率</div>
          <div className="summary-value">{summary.completion_rate ?? 0}%</div>
          <div className="summary-trend">流程完成比例</div>
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '16px',
        marginBottom: '24px',
      }}>
        <div
          className="card"
          onClick={() => handleSummaryClick('reminder')}
          style={{ cursor: 'pointer', transition: 'all 0.2s' }}
          onMouseEnter={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-lg)'; e.currentTarget.style.transform = 'translateY(-1px)' }}
          onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; e.currentTarget.style.transform = 'translateY(0)' }}
        >
          <div className="card-body">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', marginBottom: '8px' }}>
                  🔔 年费提醒
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>
                  最近7天到期的待签收单
                </div>
              </div>
              <div style={{
                width: '56px', height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #fef3c7, #fde68a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px',
              }}>
                ⏰
              </div>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
              <span style={{ fontSize: '32px', fontWeight: '700', color: '#b45309' }}>
                {summary.reminder_count ?? 0}
              </span>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>单需处理</span>
            </div>
          </div>
        </div>

        <div
          className="card"
          onClick={() => handleSummaryClick('confirm')}
          style={{ cursor: 'pointer', transition: 'all 0.2s' }}
          onMouseEnter={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-lg)'; e.currentTarget.style.transform = 'translateY(-1px)' }}
          onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; e.currentTarget.style.transform = 'translateY(0)' }}
        >
          <div className="card-body">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', marginBottom: '8px' }}>
                  ✅ 缴费确认
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>
                  待签收且缴费凭证缺失
                </div>
              </div>
              <div style={{
                width: '56px', height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #dbeafe, #bfdbfe)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px',
              }}>
                📎
              </div>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
              <span style={{ fontSize: '32px', fontWeight: '700', color: '#1d4ed8' }}>
                {summary.confirm_count ?? 0}
              </span>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>单缺凭证</span>
            </div>
          </div>
        </div>

        <div
          className="card"
          onClick={() => handleSummaryClick('writeback')}
          style={{ cursor: 'pointer', transition: 'all 0.2s' }}
          onMouseEnter={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-lg)'; e.currentTarget.style.transform = 'translateY(-1px)' }}
          onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; e.currentTarget.style.transform = 'translateY(0)' }}
        >
          <div className="card-body">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', marginBottom: '8px' }}>
                  📝 凭证回写
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>
                  签收完成但凭证号未回填
                </div>
              </div>
              <div style={{
                width: '56px', height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #dcfce7, #bbf7d0)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px',
              }}>
                🔁
              </div>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
              <span style={{ fontSize: '32px', fontWeight: '700', color: '#166534' }}>
                {summary.writeback_count ?? 0}
              </span>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>单待回写</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">年费缴纳单队列</div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              共 {orders.length} 条记录，点击行查看详情
            </div>
          </div>
          <div className="search-input" style={{ width: '280px' }}>
            <input
              type="text"
              placeholder="搜索单号/专利号/申请人..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="card-body">
          <div className="tabs" style={{ marginBottom: '20px' }}>
            {STATUS_TABS.map((tab) => (
              <div
                key={tab.key}
                className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
                <span
                  style={{
                    marginLeft: '6px',
                    fontSize: '11px',
                    background: activeTab === tab.key ? '#dbeafe' : '#f1f5f9',
                    padding: '1px 8px',
                    borderRadius: '9999px',
                  }}
                >
                  {statusCounts[tab.key] ?? 0}
                </span>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="empty-state">
              <div className="empty-state-icon">⏳</div>
              <div className="empty-state-title">加载中...</div>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📭</div>
              <div className="empty-state-title">暂无数据</div>
              <div className="empty-state-desc">当前筛选条件下没有缴纳单记录</div>
            </div>
          ) : (
            <div>
              <div style={{
                display: 'grid',
                gridTemplateColumns: '120px 1fr 1fr 80px 90px 100px 90px 90px 90px 140px',
                gap: '12px',
                padding: '12px 16px',
                background: '#f8fafc',
                borderRadius: '8px',
                marginBottom: '8px',
                fontSize: '12px',
                fontWeight: '600',
                color: '#475569',
              }}>
                <div>单号</div>
                <div>专利号/名称</div>
                <div>申请人</div>
                <div style={{ textAlign: 'center' }}>缴费年度</div>
                <div style={{ textAlign: 'right' }}>金额</div>
                <div style={{ textAlign: 'center' }}>截止日</div>
                <div style={{ textAlign: 'center' }}>状态</div>
                <div style={{ textAlign: 'center' }}>场景</div>
                <div style={{ textAlign: 'center' }}>创建人</div>
                <div style={{ textAlign: 'center' }}>创建时间</div>
              </div>

              {filteredOrders.map((order) => {
                const orderId = order.id || order.order_no
                return (
                  <div
                    key={orderId}
                    onClick={() => handleRowClick(orderId)}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '120px 1fr 1fr 80px 90px 100px 90px 90px 90px 140px',
                      gap: '12px',
                      padding: '14px 16px',
                      marginBottom: '6px',
                      borderRadius: '8px',
                      border: '1px solid transparent',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                      alignItems: 'center',
                      fontSize: '13px',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#f8fafc'
                      e.currentTarget.style.borderColor = '#e2e8f0'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'transparent'
                      e.currentTarget.style.borderColor = 'transparent'
                    }}
                  >
                    <div style={{
                      fontFamily: 'monospace',
                      fontSize: '12px',
                      fontWeight: '600',
                      color: '#2563eb',
                    }}>
                      {order.order_no || order.id}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{
                        fontFamily: 'monospace',
                        fontSize: '11px',
                        color: '#64748b',
                        marginBottom: '2px',
                      }}>
                        {order.patent_no}
                      </div>
                      <div style={{
                        fontSize: '13px',
                        fontWeight: '500',
                        color: '#0f172a',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {order.patent_name}
                      </div>
                    </div>
                    <div style={{
                      fontSize: '13px',
                      color: '#334155',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}>
                      {order.applicant}
                    </div>
                    <div style={{ textAlign: 'center', color: '#475569' }}>
                      第{order.fee_year}年
                    </div>
                    <div style={{ textAlign: 'right', fontWeight: '600', color: '#dc2626' }}>
                      ¥{(order.fee_amount || 0).toLocaleString()}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ color: '#334155', fontSize: '12px' }}>
                        {order.due_date}
                      </div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <span className={`badge ${STATUS_BADGE_MAP[order.status] || 'badge-secondary'}`}>
                        {STATUS_MAP[order.status] || order.status}
                      </span>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <span className={`badge ${SCENARIO_BADGE_MAP[order.scenario] || 'badge-secondary'}`}>
                        {SCENARIO_MAP[order.scenario] || order.scenario}
                      </span>
                    </div>
                    <div style={{ textAlign: 'center', color: '#475569', fontSize: '12px' }}>
                      {order.created_by}
                    </div>
                    <div style={{ textAlign: 'center', color: '#64748b', fontSize: '11px' }}>
                      {order.created_at}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

import { useState, useEffect } from 'preact/hooks'
import { api } from '../services/api.js'

export default function AuditTrail() {
  const [trails, setTrails] = useState([])
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 20 })

  useEffect(() => {
    loadTrails()
  }, [pagination.page])

  const loadTrails = async () => {
    setLoading(true)
    const res = await api.listAuditTrails({
      page: pagination.page,
      page_size: pagination.page_size,
    })
    if (res.code === 0) {
      setTrails(res.data.items)
      setPagination({
        ...pagination,
        total: res.data.total,
      })
    }
    setLoading(false)
  }

  const formatDate = (dateStr) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'inquiry_registrar': return 'role-registrar'
      case 'inquiry_supervisor': return 'role-supervisor'
      case 'b2b_reviewer': return 'role-reviewer'
      default: return ''
    }
  }

  const getRoleName = (role) => {
    switch (role) {
      case 'inquiry_registrar': return '询价登记员'
      case 'inquiry_supervisor': return '询价审核主管'
      case 'b2b_reviewer': return 'B2B批发平台复核负责人'
      default: return role
    }
  }

  const totalPages = Math.ceil(pagination.total / pagination.page_size)

  return (
    <div className="audit-trail">
      <div className="page-header">
        <h2>审计轨迹</h2>
        <button className="btn" onClick={loadTrails}>🔄 刷新</button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: '60px' }}>ID</th>
              <th style={{ width: '120px' }}>操作人</th>
              <th style={{ width: '140px' }}>角色</th>
              <th style={{ width: '120px' }}>操作</th>
              <th style={{ width: '120px' }}>目标类型</th>
              <th style={{ width: '80px' }}>目标ID</th>
              <th>详情</th>
              <th style={{ width: '160px' }}>操作时间</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px' }}>加载中...</td>
              </tr>
            ) : trails.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px', color: '#999' }}>暂无数据</td>
              </tr>
            ) : (
              trails.map(trail => (
                <tr key={trail.id}>
                  <td>{trail.id}</td>
                  <td>{trail.user_name}</td>
                  <td>
                    <span className={`role-badge ${getRoleBadgeClass(trail.user_role)}`}>
                      {getRoleName(trail.user_role)}
                    </span>
                  </td>
                  <td style={{ fontWeight: 500 }}>{trail.action_name}</td>
                  <td>{trail.target_type === 'inquiry_order' ? '询价单' : trail.target_type}</td>
                  <td>{trail.target_id}</td>
                  <td style={{ color: '#6b7280' }}>{trail.detail || '-'}</td>
                  <td style={{ fontSize: '12px', color: '#9ca3af' }}>{formatDate(trail.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span>共 {pagination.total} 条</span>
        <button
          className="page-btn"
          disabled={pagination.page <= 1}
          onClick={() => setPagination({ ...pagination, page: pagination.page - 1 })}
        >
          上一页
        </button>
        <span className="page-info">第 {pagination.page} / {totalPages || 1} 页</span>
        <button
          className="page-btn"
          disabled={pagination.page >= totalPages}
          onClick={() => setPagination({ ...pagination, page: pagination.page + 1 })}
        >
          下一页
        </button>
      </div>

      <style jsx>{`
        .audit-trail {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .page-header h2 {
          font-size: 20px;
          font-weight: 600;
        }
        .btn {
          padding: 8px 16px;
          border: 1px solid #d1d5db;
          background: #fff;
          border-radius: 6px;
          font-size: 13px;
          cursor: pointer;
        }
        .btn:hover {
          border-color: #1890ff;
          color: #1890ff;
        }
        .table-container {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          overflow-x: auto;
        }
        .data-table {
          width: 100%;
          border-collapse: collapse;
        }
        .data-table th {
          padding: 12px 16px;
          text-align: left;
          font-size: 13px;
          font-weight: 600;
          color: #374151;
          background: #f9fafb;
          border-bottom: 1px solid #e5e7eb;
        }
        .data-table td {
          padding: 12px 16px;
          font-size: 13px;
          border-bottom: 1px solid #f3f4f6;
        }
        .role-badge {
          padding: 3px 10px;
          border-radius: 10px;
          font-size: 11px;
          font-weight: 500;
        }
        .role-registrar { background: #e6f7ff; color: #1890ff; }
        .role-supervisor { background: #f6ffed; color: #52c41a; }
        .role-reviewer { background: #fff7e6; color: #fa8c16; }
        .pagination {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 12px;
          padding: 16px 0;
        }
        .page-btn {
          padding: 6px 14px;
          border: 1px solid #d1d5db;
          background: #fff;
          border-radius: 6px;
          font-size: 13px;
          cursor: pointer;
        }
        .page-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .page-info {
          font-size: 13px;
          color: #6b7280;
        }
      `}</style>
    </div>
  )
}

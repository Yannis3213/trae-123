import { useState, useEffect } from 'preact/hooks'
import type { User, ExceptionReason } from '../types'
import { ExceptionReasonLabel } from '../types'
import { auditApi } from '../api'
import dayjs from 'dayjs'

interface Props {
  user: User
  refreshKey: number
}

export default function Exceptions({ user, refreshKey }: Props) {
  const [exceptions, setExceptions] = useState<ExceptionReason[]>([])
  const [loading, setLoading] = useState(true)
  const [filterResolved, setFilterResolved] = useState<string>('')
  const [filterCode, setFilterCode] = useState<string>('')

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await auditApi.exceptions({
        resolved: filterResolved === '' ? undefined : filterResolved === 'true',
        reason_code: filterCode || undefined
      })
      if (res.code === 0) setExceptions(res.data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [filterResolved, filterCode, refreshKey])

  if (loading) {
    return <div className="empty">加载中...</div>
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">异常记录</div>
          <div style={{ color: '#6b7280', fontSize: '13px', marginTop: '4px' }}>
            所有异常原因（缺材料、状态冲突、超期、越权、重复、数据冲突）
          </div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={loadData}>刷新</button>
        </div>
      </div>

      <div className="card">
        <div className="filter-bar">
          <select value={filterResolved} onChange={(e) => setFilterResolved(e.currentTarget.value)}>
            <option value="">全部状态</option>
            <option value="false">未解决</option>
            <option value="true">已解决</option>
          </select>
          <select value={filterCode} onChange={(e) => setFilterCode(e.currentTarget.value)}>
            <option value="">全部异常类型</option>
            <option value="missing_evidence">缺少必要证据</option>
            <option value="status_conflict">状态冲突</option>
            <option value="overdue">超期未处理</option>
            <option value="unauthorized">越权操作</option>
            <option value="duplicate">重复提交</option>
            <option value="data_conflict">线上线下数据冲突</option>
          </select>
          <button className="btn btn-secondary" onClick={() => { setFilterResolved(''); setFilterCode('') }}>重置</button>
        </div>

        <div className="stats-row" style={{ marginTop: '12px' }}>
          <div className="stat-item">
            <div className="value" style={{ color: '#dc2626' }}>{exceptions.filter(e => !e.resolved).length}</div>
            <div className="label">未解决</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#059669' }}>{exceptions.filter(e => e.resolved).length}</div>
            <div className="label">已解决</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#92400e' }}>{exceptions.filter(e => e.reason_code === 'missing_evidence').length}</div>
            <div className="label">缺证据</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#7c3aed' }}>{exceptions.filter(e => e.reason_code === 'status_conflict').length}</div>
            <div className="label">状态冲突</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#dc2626' }}>{exceptions.filter(e => e.reason_code === 'overdue').length}</div>
            <div className="label">超期</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#ea580c' }}>{exceptions.filter(e => e.reason_code === 'unauthorized').length}</div>
            <div className="label">越权</div>
          </div>
        </div>

        {exceptions.length === 0 ? (
          <div className="empty">暂无异常记录</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>售后处理单ID</th>
                <th>异常类型</th>
                <th>描述</th>
                <th>详细信息</th>
                <th>状态</th>
                <th>创建时间</th>
                <th>解决时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {exceptions.map(e => (
                <tr key={e.id}>
                  <td>
                    <a href={`#/orders/${e.order_id}`} style={{ color: '#1e40af' }}>{e.order_id}</a>
                  </td>
                  <td>
                    <span className={`badge ${e.resolved ? 'badge-passed' : 'badge-returned'}`}>
                      {ExceptionReasonLabel[e.reason_code] || e.reason_code}
                    </span>
                  </td>
                  <td>{e.description}</td>
                  <td style={{ maxWidth: '300px', color: '#6b7280', fontSize: '13px' }}>
                    {e.detail.length > 60 ? e.detail.slice(0, 60) + '...' : e.detail}
                  </td>
                  <td>
                    <span className={`badge ${e.resolved ? 'badge-passed' : 'badge-overdue'}`}>
                      {e.resolved ? '已解决' : '未解决'}
                    </span>
                  </td>
                  <td>{dayjs(e.created_at).format('MM-DD HH:mm')}</td>
                  <td>{e.resolved_at ? dayjs(e.resolved_at).format('MM-DD HH:mm') : '-'}</td>
                  <td>
                    <a href={`#/orders/${e.order_id}`} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }}>
                      查看详情
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

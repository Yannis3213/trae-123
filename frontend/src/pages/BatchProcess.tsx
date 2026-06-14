import { useState, useEffect } from 'preact/hooks'
import type { User, AfterSalesOrder, BatchProcessResult } from '../types'
import { StatusLabel } from '../types'
import { orderApi, batchApi } from '../api'
import dayjs from 'dayjs'

interface Props {
  user: User
  refreshKey: number
}

export default function BatchProcess({ user, refreshKey }: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [versionMap, setVersionMap] = useState<Record<string, number>>({})
  const [selectedOrders, setSelectedOrders] = useState<AfterSalesOrder[]>([])
  const [action, setAction] = useState<'accept' | 'process' | 'review'>('accept')
  const [evidenceFiles, setEvidenceFiles] = useState<string[]>([])
  const [remark, setRemark] = useState('')
  const [processing, setProcessing] = useState(false)
  const [results, setResults] = useState<BatchProcessResult[] | null>(null)
  const [auditLog, setAuditLog] = useState<any[]>([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [retryAuditLogId, setRetryAuditLogId] = useState<string>('')
  const [tab, setTab] = useState<'process' | 'audit'>('process')

  const allEvidenceOptions = [
    { key: 'refund_application', label: '退款申请书' },
    { key: 'proof_of_purchase', label: '购买凭证' },
    { key: 'product_photo', label: '商品照片' },
    { key: 'communication_record', label: '沟通记录截图' }
  ]

  useEffect(() => {
    const storedIds = localStorage.getItem('batchSelectedIds')
    const storedVersions = localStorage.getItem('batchSelectedVersions')
    if (storedIds) {
      try {
        const ids: string[] = JSON.parse(storedIds)
        setSelectedIds(ids)
        if (storedVersions) {
          setVersionMap(JSON.parse(storedVersions))
        }
        loadOrderDetails(ids)
      } catch {}
    }
    loadAuditLog()
  }, [refreshKey])

  const loadOrderDetails = async (ids: string[]) => {
    if (ids.length === 0) {
      setSelectedOrders([])
      return
    }
    try {
      const res = await orderApi.list()
      if (res.code === 0) {
        setSelectedOrders(res.data.list.filter(o => ids.includes(o.id)))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const loadAuditLog = async () => {
    try {
      const res = await batchApi.auditLog()
      if (res.code === 0) setAuditLog(res.data)
    } catch (err) {
      console.error(err)
    }
  }

  const toggleEvidence = (key: string) => {
    setEvidenceFiles(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  }

  const handleBatchProcess = async () => {
    setError('')
    setSuccess('')
    setResults(null)

    if (selectedIds.length === 0) {
      setError('请先从列表中选择要批量处理的售后处理单')
      return
    }
    if (action !== 'accept' && evidenceFiles.length === 0) {
      setError('批量核验/复核需至少选择一项证据材料')
      return
    }

    setProcessing(true)
    try {
      const res = await batchApi.process({
        action,
        order_ids: selectedIds,
        version_map: versionMap,
        evidence_files: evidenceFiles.length > 0 ? evidenceFiles : undefined,
        remark: remark || undefined
      })
      if (res.code === 0) {
        setResults(res.data)
        const successCount = res.data.filter(r => r.success).length
        setSuccess(`批量处理完成：成功 ${successCount} 条，失败 ${res.data.length - successCount} 条`)
        const logRes = await batchApi.auditLog()
        if (logRes.code === 0 && logRes.data.length > 0) {
          setAuditLog(logRes.data)
          setRetryAuditLogId(logRes.data[0].id)
        }
        localStorage.removeItem('batchSelectedIds')
        localStorage.removeItem('batchSelectedVersions')
      } else {
        setError(res.message)
      }
    } catch (err: any) {
      setError(err.message || '批量处理失败')
    } finally {
      setProcessing(false)
    }
  }

  const goBackToList = () => {
    window.location.hash = '#/orders'
  }

  const handleRetryFailed = async () => {
    if (!results || !retryAuditLogId) return
    const failedResults = results.filter(r => !r.success)
    if (failedResults.length === 0) return

    setRetrying(true)
    setError('')
    setSuccess('')
    try {
      const res = await batchApi.retryFailed(retryAuditLogId, {
        action,
        order_ids: failedResults.map(r => r.order_id),
        version_map: versionMap,
        evidence_files: evidenceFiles.length > 0 ? evidenceFiles : undefined,
        remark: remark || undefined
      })
      if (res.code === 0) {
        setResults(res.data)
        const retrySuccess = res.data.filter(r => r.success).length
        setSuccess(`重试完成：成功 ${retrySuccess} 条，失败 ${res.data.length - retrySuccess} 条`)
        loadAuditLog()
        loadOrderDetails(selectedIds)
      } else {
        setError(res.message || '重试失败')
      }
    } catch (err: any) {
      setError(err.message || '重试请求失败')
    } finally {
      setRetrying(false)
    }
  }

  const handleRetryFromAudit = async (log: any) => {
    setRetryAuditLogId(log.id)
    setRetrying(true)
    setError('')
    setSuccess('')
    try {
      const actionType = log.action.replace('retry_', '') as 'accept' | 'process' | 'review'
      const res = await batchApi.retryFailed(log.id, {
        action: actionType,
        order_ids: [],
        version_map: {},
        evidence_files: evidenceFiles.length > 0 ? evidenceFiles : undefined,
        remark: `从审计记录重试: ${log.remark || ''}`
      })
      if (res.code === 0) {
        setResults(res.data)
        const retrySuccess = res.data.filter(r => r.success).length
        setSuccess(`重试完成：成功 ${retrySuccess} 条，失败 ${res.data.length - retrySuccess} 条`)
        loadAuditLog()
      } else {
        setError(res.message || '重试失败')
      }
    } catch (err: any) {
      setError(err.message || '重试请求失败')
    } finally {
      setRetrying(false)
    }
  }

  const clearSelection = () => {
    setSelectedIds([])
    setSelectedOrders([])
    setVersionMap({})
    localStorage.removeItem('batchSelectedIds')
    localStorage.removeItem('batchSelectedVersions')
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">批量处理</div>
          <div style={{ color: '#6b7280', fontSize: '13px', marginTop: '4px' }}>
            支持部分成功，失败可重试，所有操作留痕审计
          </div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={loadAuditLog}>刷新审计</button>
        </div>
      </div>

      <div className="tabs">
        <div className={`tab ${tab === 'process' ? 'active' : ''}`} onClick={() => setTab('process')}>批量处理</div>
        <div className={`tab ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>批量审计记录</div>
      </div>

      {tab === 'process' && (
        <div>
          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <div className="card">
            <div className="card-header">
              <div className="card-title">已选择售后处理单 ({selectedIds.length})</div>
              <div>
                <button className="btn btn-secondary" style={{ marginRight: '8px' }} onClick={goBackToList}>
                  返回列表选择
                </button>
                {selectedIds.length > 0 && (
                  <button className="btn btn-danger" onClick={clearSelection}>清空选择</button>
                )}
              </div>
            </div>
            {selectedOrders.length === 0 ? (
              <div className="empty">
                尚未选择售后处理单，请
                <a href="#/orders" style={{ color: '#1e40af', marginLeft: '4px' }}>返回列表</a>
                勾选后点击"批量处理"
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>售后处理单号</th>
                    <th>商品</th>
                    <th>买家</th>
                    <th>退款金额</th>
                    <th>状态</th>
                    <th>版本</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrders.map(o => (
                    <tr key={o.id}>
                      <td style={{ fontWeight: '500' }}>{o.order_no}</td>
                      <td>{o.product_name}</td>
                      <td>{o.buyer_name}</td>
                      <td style={{ color: '#dc2626' }}>¥{o.refund_amount.toFixed(2)}</td>
                      <td>
                        <span className="badge badge-pending">{StatusLabel[o.status]}</span>
                        {o.is_overdue && <span className="badge badge-overdue" style={{ marginLeft: '4px' }}>超期</span>}
                      </td>
                      <td>v{versionMap[o.id] || o.version}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">批量操作配置</div>
              </div>
              <div className="form-group">
                <label className="form-label">批量操作类型</label>
                <select className="form-control" value={action} onChange={(e) => setAction(e.currentTarget.value as any)}>
                  <option value="accept">批量接单</option>
                  <option value="process">批量核验通过（提交复核）</option>
                  <option value="review">批量复核通过（验收归档）</option>
                </select>
              </div>
              {action !== 'accept' && (
                <div className="form-group">
                  <label className="form-label">已核验证据材料 *</label>
                  <div className="evidence-checkboxes">
                    {allEvidenceOptions.map(opt => (
                      <label key={opt.key}>
                        <input
                          type="checkbox"
                          checked={evidenceFiles.includes(opt.key)}
                          onChange={() => toggleEvidence(opt.key)}
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">批量处理备注</label>
                <textarea
                  className="form-control"
                  placeholder="所有处理记录将附带此备注"
                  value={remark}
                  onInput={(e) => setRemark(e.currentTarget.value)}
                />
              </div>
              <button
                className="btn btn-primary"
                onClick={handleBatchProcess}
                disabled={processing || selectedIds.length === 0}
              >
                {processing ? '处理中...' : `确认批量${action === 'accept' ? '接单' : action === 'process' ? '核验' : '复核'}`}
              </button>
            </div>
          )}

          {results && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">
                  批量处理结果
                  <span style={{ marginLeft: '12px' }}>
                    <span className="badge badge-passed">成功 {results.filter(r => r.success).length}</span>
                    <span className="badge badge-returned" style={{ marginLeft: '4px' }}>失败 {results.filter(r => !r.success).length}</span>
                  </span>
                </div>
                {results.some(r => !r.success) && (
                  <button
                    className="btn btn-primary"
                    style={{ padding: '4px 12px', fontSize: '12px' }}
                    disabled={retrying}
                    onClick={handleRetryFailed}
                  >
                    {retrying ? '重试中...' : '重试失败项'}
                  </button>
                )}
              </div>
              {results.map((r, idx) => (
                <div key={idx} className={`batch-result ${r.success ? 'success' : 'failed'}`}>
                  <strong>{r.order_no}</strong> (ID: {r.order_id}):
                  {r.success ? ' 处理成功' : ` ${r.error_code ? `[${r.error_code}] ` : ''}${r.message}`}
                  {r.original_error && (
                    <span style={{ marginLeft: '8px', fontSize: '11px', color: '#9ca3af' }}>
                      (原失败: {r.original_error})
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">批量操作审计记录</div>
          </div>
          {auditLog.length === 0 ? (
            <div className="empty">暂无批量操作记录</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>操作时间</th>
                  <th>操作人</th>
                  <th>角色</th>
                  <th>操作类型</th>
                  <th>数量</th>
                  <th>成功/失败</th>
                  <th>重试来源</th>
                  <th>备注</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {auditLog.map((log, idx) => (
                  <tr key={idx}>
                    <td>{dayjs(log.created_at).format('MM-DD HH:mm:ss')}</td>
                    <td>{log.operator_name}</td>
                    <td>
                      {log.operator_role === 'registrar' && '售后登记员'}
                      {log.operator_role === 'auditor' && '审核主管'}
                      {log.operator_role === 'reviewer' && '复核负责人'}
                      {log.operator_role === 'admin' && '管理员'}
                      {!log.operator_role && '-'}
                    </td>
                    <td>
                      {log.action === 'accept' && '批量接单'}
                      {log.action === 'process' && '批量核验'}
                      {log.action === 'review' && '批量复核'}
                      {log.action === 'import' && '批量导入'}
                      {log.action === 'retry_import' && '重试导入'}
                      {log.action === 'retry_accept' && '重试接单'}
                      {log.action === 'retry_process' && '重试核验'}
                      {log.action === 'retry_review' && '重试复核'}
                    </td>
                    <td>{log.total_count}</td>
                    <td>
                      <span style={{ color: '#059669' }}>{log.success_count}</span>
                      /
                      <span style={{ color: '#dc2626' }}>{log.failed_count}</span>
                    </td>
                    <td>{log.retry_source_id || '-'}</td>
                    <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{log.remark || '-'}</td>
                    <td>
                      {log.failed_count > 0 && (
                        <button
                          className="btn btn-secondary"
                          style={{ padding: '2px 8px', fontSize: '11px' }}
                          disabled={retrying}
                          onClick={() => handleRetryFromAudit(log)}
                        >
                          重试失败项
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

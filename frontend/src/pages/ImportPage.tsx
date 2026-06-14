import { useState, useEffect } from 'preact/hooks'
import type { User, ImportBatch, ImportResult } from '../types'
import { importApi } from '../api'
import dayjs from 'dayjs'

interface Props {
  user: User
  refreshKey: number
}

const sampleOrders = [
  {
    order_no: 'AS' + Date.now() + '01',
    live_stream_id: 'LIVE20250101',
    product_id: 'P001',
    product_name: '直播间专属限量款口红',
    buyer_id: 'B1001',
    buyer_name: '张三',
    refund_amount: 199.00,
    reason: '商品与直播描述不符，颜色偏差较大'
  },
  {
    order_no: 'AS' + Date.now() + '02',
    live_stream_id: 'LIVE20250101',
    product_id: 'P002',
    product_name: '达人推荐精华液套装',
    buyer_id: 'B1002',
    buyer_name: '李四',
    refund_amount: 599.00,
    reason: '收到货时包装破损，商品漏液'
  },
  {
    order_no: 'AS' + Date.now() + '03',
    live_stream_id: 'LIVE20250102',
    product_id: 'P003',
    product_name: '618直播间秒杀款手机',
    buyer_id: 'B1003',
    buyer_name: '王五',
    refund_amount: 2999.00,
    reason: '收到手机后发现屏幕有划痕，未激活但影响二次销售'
  }
]

export default function ImportPage({ user, refreshKey }: Props) {
  const [batches, setBatches] = useState<ImportBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [source, setSource] = useState('offline_ledger')
  const [jsonText, setJsonText] = useState('')
  const [importing, setImporting] = useState(false)
  const [lastResults, setLastResults] = useState<ImportResult[] | null>(null)
  const [lastBatch, setLastBatch] = useState<ImportBatch | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [viewingBatch, setViewingBatch] = useState<ImportBatch | null>(null)
  const [viewResults, setViewResults] = useState<ImportResult[]>([])

  const [retrying, setRetrying] = useState<string | null>(null)

  const loadBatches = async () => {
    setLoading(true)
    try {
      const res = await importApi.listBatches()
      if (res.code === 0) setBatches(res.data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBatches()
  }, [refreshKey])

  const loadSample = () => {
    setJsonText(JSON.stringify(sampleOrders, null, 2))
  }

  const handleImport = async () => {
    setError('')
    setSuccess('')
    setLastResults(null)
    setLastBatch(null)

    let orders: any[]
    try {
      orders = JSON.parse(jsonText)
      if (!Array.isArray(orders) || orders.length === 0) {
        setError('请输入有效的订单数组，至少包含一条记录')
        return
      }
    } catch {
      setError('JSON 格式错误，请检查输入')
      return
    }

    setImporting(true)
    try {
      const res = await importApi.importBatch({ source, orders })
      if (res.code === 0) {
        setSuccess(`导入完成：成功 ${res.data.batch.success_count} 条，失败 ${res.data.batch.failed_count} 条`)
        setLastBatch(res.data.batch)
        setLastResults(res.data.results)
        loadBatches()
      } else {
        setError(res.message)
      }
    } catch (err: any) {
      setError(err.message || '导入失败')
    } finally {
      setImporting(false)
    }
  }

  const viewBatchDetail = async (batch: ImportBatch) => {
    try {
      const res = await importApi.batchDetail(batch.id)
      if (res.code === 0) {
        setViewingBatch(res.data.batch)
        setViewResults(res.data.results)
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleRetryImport = async (batchId: string) => {
    setRetrying(batchId)
    setError('')
    setSuccess('')
    try {
      const res = await importApi.retryFailed(batchId)
      if (res.code === 0) {
        const retryBatch = res.data.batch
        const failedCount = res.data.results.filter((r: ImportResult) => !r.success).length
        const successCount = res.data.results.filter((r: ImportResult) => r.success).length
        setSuccess(`重试完成：成功 ${successCount} 条，失败 ${failedCount} 条（新批次: ${retryBatch.batch_no}）`)
        setLastBatch(retryBatch)
        setLastResults(res.data.results)
        loadBatches()
        if (viewingBatch && viewingBatch.id === batchId) {
          viewBatchDetail(viewingBatch)
        }
      } else {
        setError(res.message || '重试失败')
      }
    } catch (err: any) {
      setError(err.message || '重试请求失败')
    } finally {
      setRetrying(null)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">批量导入 - 离线台账</div>
          <div style={{ color: '#6b7280', fontSize: '13px', marginTop: '4px' }}>
            导入批次号、来源和差异会留存记录，重复回填、线上线下冲突、覆盖请求会被拦截
          </div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={loadBatches}>刷新列表</button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="card-header">
          <div className="card-title">新建导入任务</div>
        </div>
        <div className="form-group">
          <label className="form-label">数据来源</label>
          <select className="form-control" value={source} onChange={(e) => setSource(e.currentTarget.value)}>
            <option value="offline_ledger">离线台账导入</option>
            <option value="platform_export">电商平台导出</option>
            <option value="finance_system">财务系统同步</option>
            <option value="manual_entry">人工批量录入</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">订单数据 (JSON 格式数组)</label>
          <textarea
            className="form-control"
            style={{ minHeight: '240px', fontFamily: 'monospace', fontSize: '12px' }}
            placeholder='[{"order_no":"AS001","product_name":"商品名","buyer_name":"买家名","refund_amount":99.99,"reason":"售后原因"}]'
            value={jsonText}
            onInput={(e) => setJsonText(e.currentTarget.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-secondary" onClick={loadSample}>加载示例数据</button>
          <button className="btn btn-primary" onClick={handleImport} disabled={importing}>
            {importing ? '导入中...' : '开始导入'}
          </button>
        </div>
      </div>

      {lastResults && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              导入结果 - 批次号: {lastBatch?.batch_no}
              <span style={{ marginLeft: '12px', fontSize: '13px', color: '#6b7280' }}>
                来源: {lastBatch?.source}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '12px', marginBottom: '12px' }}>
            <span className="badge badge-passed">成功 {lastBatch?.success_count}</span>
            <span className="badge badge-returned">失败 {lastBatch?.failed_count}</span>
            <span className="badge badge-accepted">总计 {lastBatch?.total_count}</span>
          </div>
          {lastResults.map((r, idx) => (
            <div key={idx} className={`batch-result ${r.success ? 'success' : 'failed'}`}>
              <strong>{r.order_no}</strong>:
              {r.success ? ' 导入成功' : ` ${r.error_code ? `[${r.error_code}] ` : ''}${r.message}`}
              {!r.success && lastBatch && (
                <button
                  className="btn btn-secondary"
                  style={{ marginLeft: '8px', padding: '2px 8px', fontSize: '11px' }}
                  disabled={retrying === lastBatch.id}
                  onClick={() => lastBatch && handleRetryImport(lastBatch.id)}
                >
                  {retrying === lastBatch.id ? '重试中...' : '重试失败项'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="card-title">历史导入批次（离线台账）</div>
        </div>
        {loading ? (
          <div className="empty">加载中...</div>
        ) : batches.length === 0 ? (
          <div className="empty">暂无导入记录</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>批次号</th>
                <th>来源</th>
                <th>总数</th>
                <th>成功</th>
                <th>失败</th>
                <th>导入人</th>
                <th>导入时间</th>
                <th>备注</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {batches.map(b => (
                <tr key={b.id}>
                  <td style={{ fontWeight: '500', color: '#1e40af' }}>{b.batch_no}</td>
                  <td>{b.source}</td>
                  <td>{b.total_count}</td>
                  <td style={{ color: '#059669' }}>{b.success_count}</td>
                  <td style={{ color: '#dc2626' }}>{b.failed_count}</td>
                  <td>{b.imported_by}</td>
                  <td>{dayjs(b.imported_at).format('MM-DD HH:mm')}</td>
                  <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.remark || '-'}</td>
                  <td>
                    <button className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => viewBatchDetail(b)}>
                      查看详情
                    </button>
                    {b.failed_count > 0 && (
                      <button
                        className="btn btn-primary"
                        style={{ marginLeft: '4px', padding: '4px 10px', fontSize: '12px' }}
                        disabled={retrying === b.id}
                        onClick={() => handleRetryImport(b.id)}
                      >
                        {retrying === b.id ? '重试中...' : '重试失败项'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {viewingBatch && (
        <div className="modal-mask" onClick={() => setViewingBatch(null)}>
          <div className="modal" style={{ width: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">批次详情 - {viewingBatch.batch_no}</div>
              <button className="modal-close" onClick={() => setViewingBatch(null)}>×</button>
            </div>
            <div className="modal-body">
              <div className="detail-grid" style={{ marginBottom: '16px' }}>
                <div className="detail-item">
                  <div className="label">来源</div>
                  <div className="value">{viewingBatch.source}</div>
                </div>
                <div className="detail-item">
                  <div className="label">总数/成功/失败</div>
                  <div className="value">
                    {viewingBatch.total_count} /
                    <span style={{ color: '#059669' }}> {viewingBatch.success_count}</span> /
                    <span style={{ color: '#dc2626' }}> {viewingBatch.failed_count}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <div className="label">导入人</div>
                  <div className="value">{viewingBatch.imported_by}</div>
                </div>
                <div className="detail-item">
                  <div className="label">导入时间</div>
                  <div className="value">{dayjs(viewingBatch.imported_at).format('YYYY-MM-DD HH:mm:ss')}</div>
                </div>
              </div>
              <div className="section-title">逐条结果</div>
              {viewResults.map((r, idx) => (
                <div key={idx} className={`batch-result ${r.success ? 'success' : 'failed'}`}>
                  <strong>{r.order_no}</strong>:
                  {r.success ? ' 导入成功' : ` ${r.error_code ? `[${r.error_code}] ` : ''}${r.message}`}
                  {r.original_error && (
                    <span style={{ marginLeft: '8px', fontSize: '11px', color: '#9ca3af' }}>
                      (原失败: {r.original_error})
                    </span>
                  )}
                  {!r.success && viewingBatch && (
                    <button
                      className="btn btn-secondary"
                      style={{ marginLeft: '8px', padding: '2px 8px', fontSize: '11px' }}
                      disabled={retrying === viewingBatch.id}
                      onClick={() => viewingBatch && handleRetryImport(viewingBatch.id)}
                    >
                      {retrying === viewingBatch.id ? '重试中...' : '重试'}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setViewingBatch(null)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

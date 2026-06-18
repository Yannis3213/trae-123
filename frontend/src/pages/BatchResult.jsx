import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { ticketApi } from '../api/index.js'

const STATUS_LABELS = {
  pending_submit: '待提交', pending_audit: '待审核', returned: '已退回',
  resubmitted: '重新提交', processing: '办理中', pending_archive: '待归档', archived: '已归档',
}

function BatchResult() {
  const [result, setResult] = useState(null)
  const [dbDetails, setDbDetails] = useState([])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const type = params.get('type')
    const batchId = params.get('batch_id')

    const cached = sessionStorage.getItem('batchResult')
    if (cached) {
      try {
        const parsed = JSON.parse(cached)
        setResult({ type, ...parsed })
      } catch {
        setResult({ type, success_count: 0, failed_count: 0, success: [], failed: [] })
      }
    } else {
      setResult({ type, success_count: 0, failed_count: 0, success: [], failed: [] })
    }

    if (batchId) {
      ticketApi.batchDetail(batchId)
        .then((data) => setDbDetails(data.details))
        .catch(() => {})
    }
  }, [])

  if (!result) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>
  }

  const typeLabels = {
    submit: '批量提交投诉工单',
    return: '批量退回投诉工单',
  }

  const allDetails = dbDetails.length > 0 ? dbDetails : [
    ...result.success.map((s) => ({
      ticket_no: s.ticket_no,
      old_status: s.old_status,
      new_status: s.new_status,
      old_status_label: STATUS_LABELS[s.old_status] || s.old_status,
      new_status_label: STATUS_LABELS[s.new_status] || s.new_status,
      success: 1,
      fail_reason: '',
    })),
    ...result.failed.map((f) => ({
      ticket_no: f.ticket_no || '-',
      old_status: f.old_status,
      new_status: f.new_status,
      old_status_label: STATUS_LABELS[f.old_status] || f.old_status,
      new_status_label: STATUS_LABELS[f.new_status] || f.new_status,
      success: 0,
      fail_reason: f.reason,
    })),
  ]

  return (
    <div>
      <div class="back-link" onClick={() => route('/tickets')}>
        ← 返回投诉工单列表
      </div>

      <div class="page-title">批量操作结果</div>

      <div class="card">
        <div class="card-title">
          {typeLabels[result.type] || '批量操作'}
          {result.batch_id && <span style={{ fontSize: 12, color: '#999', marginLeft: 12 }}>批次号：{result.batch_id}</span>}
        </div>

        <div style={{ display: 'flex', gap: 24, marginBottom: 24 }}>
          <div style={{ flex: 1, padding: 24, background: '#f6ffed', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#52c41a', marginBottom: 8 }}>成功</div>
            <div style={{ fontSize: 36, fontWeight: 600, color: '#52c41a' }}>{result.success_count}</div>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>条投诉工单</div>
          </div>
          <div style={{ flex: 1, padding: 24, background: '#fff1f0', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#ff4d4f', marginBottom: 8 }}>失败</div>
            <div style={{ fontSize: 36, fontWeight: 600, color: '#ff4d4f' }}>{result.failed_count}</div>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>条投诉工单</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">投诉工单明细</div>
        <table>
          <thead>
            <tr>
              <th>投诉工单号</th>
              <th>原状态</th>
              <th>新状态</th>
              <th>结果</th>
              <th>失败原因</th>
            </tr>
          </thead>
          <tbody>
            {allDetails.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: '#999' }}>暂无明细数据</td>
              </tr>
            ) : (
              allDetails.map((d, i) => (
                <tr key={i} style={d.success ? {} : { background: '#fff1f0' }}>
                  <td>
                    {d.ticket_no && d.ticket_no !== '-' ? (
                      <a href="#" onClick={(e) => { e.preventDefault(); route(`/tickets/${d.ticket_id || ''}`) }}>
                        {d.ticket_no}
                      </a>
                    ) : '-'}
                  </td>
                  <td><span class={`status-tag status-${d.old_status}`}>{d.old_status_label || d.old_status || '-'}</span></td>
                  <td><span class={`status-tag status-${d.new_status}`}>{d.new_status_label || d.new_status || '-'}</span></td>
                  <td>
                    {d.success ? (
                      <span style={{ color: '#52c41a' }}>✓ 成功</span>
                    ) : (
                      <span style={{ color: '#ff4d4f' }}>✗ 失败</span>
                    )}
                  </td>
                  <td style={{ color: d.fail_reason ? '#ff4d4f' : '#999' }}>
                    {d.fail_reason || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title">说明</div>
        <div style={{ color: '#666', lineHeight: 1.8 }}>
          <p>• 批量操作的每条结果已持久化到 SQLite batch_operations 表</p>
          <p>• 所有状态变更都同步记录在投诉工单的审计轨迹中</p>
          <p>• 刷新页面后，投诉工单列表、详情、统计和操作记录保持一致</p>
          <p>• 信息不齐的工单停在原队列，需补正后才能继续流转</p>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginTop: 16 }}>
        <button class="btn btn-primary" onClick={() => route('/tickets')}>
          返回投诉工单列表
        </button>
      </div>
    </div>
  )
}

export default BatchResult

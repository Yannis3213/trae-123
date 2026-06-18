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
  const [batchAudit, setBatchAudit] = useState(null)
  const [expandedRow, setExpandedRow] = useState(null)
  const [showAudit, setShowAudit] = useState(false)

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
      ticketApi.batchAudit(batchId)
        .then((data) => setBatchAudit(data))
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

  const toggleRow = (idx) => {
    setExpandedRow(expandedRow === idx ? null : idx)
  }

  return (
    <div>
      <div class="back-link" onClick={() => route('/tickets')}>
        ← 返回投诉工单列表
      </div>

      <div class="page-title">批量操作结果</div>

      <div class="card">
        <div class="card-title">
          {typeLabels[result.type] || '批量操作'}
          {result.batch_id && (
            <span style={{ fontSize: 12, color: '#999', marginLeft: 12 }}>
              批次号：{result.batch_id}
            </span>
          )}
          {batchAudit && (
            <button
              class="btn btn-sm"
              style={{ marginLeft: 12 }}
              onClick={() => setShowAudit(!showAudit)}
            >
              {showAudit ? '收起批次审计' : '查看批次审计'}
            </button>
          )}
        </div>

        {showAudit && batchAudit && (
          <div style={{ marginTop: 16, padding: 16, background: '#e6f7ff', borderRadius: 6, border: '1px solid #91d5ff' }}>
            <div style={{ fontWeight: 600, color: '#1890ff', marginBottom: 12 }}>
              🔍 批次审计 - {batchAudit.audit.operation_type_label}
            </div>
            <div class="info-grid" style={{ marginBottom: 12 }}>
              <div class="info-item">
                <div class="label">批次号</div>
                <div class="value">{batchAudit.audit.batch_id}</div>
              </div>
              <div class="info-item">
                <div class="label">操作人</div>
                <div class="value">{batchAudit.audit.operator_role} - {batchAudit.audit.operator}</div>
              </div>
              <div class="info-item">
                <div class="label">操作时间</div>
                <div class="value">{batchAudit.audit.created_at}</div>
              </div>
              <div class="info-item">
                <div class="label">总计</div>
                <div class="value">{batchAudit.audit.total_count} 条</div>
              </div>
              <div class="info-item">
                <div class="label">成功</div>
                <div class="value" style={{ color: '#52c41a' }}>{batchAudit.audit.success_count} 条</div>
              </div>
              <div class="info-item">
                <div class="label">失败</div>
                <div class="value" style={{ color: '#ff4d4f' }}>{batchAudit.audit.failed_count} 条</div>
              </div>
            </div>
          </div>
        )}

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
        <div class="card-title">
          投诉工单明细
          <span style={{ fontSize: 12, color: '#999', marginLeft: 8 }}>
            (点击行展开查看补正差异和预警信息)
          </span>
        </div>
        <table>
          <thead>
            <tr>
              <th style={{ width: 40 }}></th>
              <th>投诉工单号</th>
              <th>原状态</th>
              <th>新状态</th>
              <th>结果</th>
              <th>失败原因</th>
              <th>时限预警</th>
            </tr>
          </thead>
          <tbody>
            {allDetails.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: '#999' }}>暂无明细数据</td>
              </tr>
            ) : (
              allDetails.map((d, i) => (
                <>
                  <tr
                    key={i}
                    style={{
                      background: d.success ? {} : '#fff1f0',
                      cursor: 'pointer',
                    }}
                    onClick={() => toggleRow(i)}
                  >
                    <td>
                      <span style={{ color: '#1890ff' }}>{expandedRow === i ? '▼' : '▶'}</span>
                    </td>
                    <td>
                      {d.ticket_no && d.ticket_no !== '-' ? (
                        <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); route(`/tickets/${d.ticket_id || ''}`) }}>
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
                    <td>
                      {d.latest_warning && d.latest_warning.is_overdue ? (
                        <span style={{ color: '#ff4d4f', fontWeight: 600 }}>
                          🚨 逾期 {d.latest_warning.days_overdue} 天
                        </span>
                      ) : d.latest_warning ? (
                        <span style={{ color: '#fa8c16' }}>
                          ⏰ {d.latest_warning.warning_level_label}
                        </span>
                      ) : (
                        <span style={{ color: '#999' }}>-</span>
                      )}
                    </td>
                  </tr>
                  {expandedRow === i && (
                    <tr>
                      <td colSpan={7} style={{ padding: 0 }}>
                        <div style={{ padding: 16, background: '#fafafa', borderTop: '1px solid #e8e8e8' }}>
                          {d.latest_warning && (
                            <div style={{ marginBottom: 16, padding: 12, background: d.latest_warning.is_overdue ? '#fff1f0' : '#fffbe6', borderRadius: 6 }}>
                              <div style={{ fontWeight: 600, color: d.latest_warning.is_overdue ? '#ff4d4f' : '#fa8c16', marginBottom: 4 }}>
                                {d.latest_warning.is_overdue ? '🚨 时限预警 - 已逾期' : '⏰ 时限预警'}
                              </div>
                              <div style={{ color: '#666', fontSize: 13 }}>
                                {d.latest_warning.warning_message}
                                {d.latest_warning.days_overdue > 0 && (
                                  <span style={{ marginLeft: 8, fontWeight: 600 }}>
                                    逾期 {d.latest_warning.days_overdue} 天
                                  </span>
                                )}
                              </div>
                              <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>
                                触发时间：{d.latest_warning.triggered_at} | 预警等级：{d.latest_warning.warning_level}
                              </div>
                            </div>
                          )}

                          {d.supplement_details && d.supplement_details.length > 0 ? (
                            <div>
                              <div style={{ fontWeight: 600, marginBottom: 12, color: '#389e0d' }}>
                                📋 补正历史 - 字段差异对比 ({d.supplement_details.length} 条)
                              </div>
                              {d.supplement_details.map((sd, si) => (
                                <div key={si} style={{ padding: 10, background: '#fff', borderRadius: 4, marginBottom: 8, border: '1px solid #e8e8e8' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                    <span style={{ fontWeight: 600, color: '#1890ff' }}>{sd.field_label}</span>
                                    <span style={{ color: '#999', fontSize: 12 }}>
                                      {sd.operator_role} - {sd.operator} | {sd.created_at}
                                    </span>
                                  </div>
                                  <div style={{ display: 'flex', gap: 16, alignItems: 'center', fontSize: 13 }}>
                                    <div style={{ flex: 1, padding: 8, background: '#fff1f0', borderRadius: 4 }}>
                                      <div style={{ color: '#ff4d4f', fontSize: 11, marginBottom: 2 }}>变更前</div>
                                      <div style={{ color: '#666' }}>{sd.old_value || '(空)'}</div>
                                    </div>
                                    <div style={{ fontSize: 18, color: '#1890ff' }}>→</div>
                                    <div style={{ flex: 1, padding: 8, background: '#f6ffed', borderRadius: 4 }}>
                                      <div style={{ color: '#52c41a', fontSize: 11, marginBottom: 2 }}>变更后</div>
                                      <div style={{ color: '#333' }}>{sd.new_value || '(空)'}</div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ color: '#999', textAlign: 'center', padding: 20 }}>
                              暂无补正记录
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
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
          <p>• 补正历史已持久化到 supplement_details 表，可查看字段级前后差异</p>
          <p>• 时限预警自动计算，逾期工单高亮显示并记录到 warning_states 表</p>
          <p>• 批次审计提供完整的追溯信息，包含操作人、时间、统计和明细</p>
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

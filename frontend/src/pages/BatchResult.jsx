import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { ticketApi } from '../api/index.js'

const STATUS_LABELS = {
  pending_submit: '待提交', pending_audit: '待审核', returned: '已退回',
  resubmitted: '重新提交', processing: '办理中', pending_archive: '待归档', archived: '已归档',
}

function BatchResult() {
  const [result, setResult] = useState(null)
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
      ticketApi.batchAudit(batchId)
        .then((data) => {
          setBatchAudit(data)
          if (data.audit) {
            setResult((prev) => ({
              ...prev,
              batch_id: data.audit.batch_id,
              success_count: data.audit.success_count,
              failed_count: data.audit.failed_count,
            }))
          }
        })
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

  const mergedDetails = []
  if (batchAudit && batchAudit.details) {
    for (const d of batchAudit.details) {
      mergedDetails.push({
        ...d,
        old_status_label: d.old_status_label || STATUS_LABELS[d.old_status] || d.old_status,
        new_status_label: d.new_status_label || STATUS_LABELS[d.new_status] || d.new_status,
        success: d.success === 1 || d.success === true,
      })
    }
  } else if (result && (result.success || result.failed)) {
    const succ = (result.success || []).map((s) => ({
      ticket_no: s.ticket_no,
      ticket_id: s.ticket_id,
      old_status: s.old_status,
      new_status: s.new_status,
      old_status_label: STATUS_LABELS[s.old_status] || s.old_status,
      new_status_label: STATUS_LABELS[s.new_status] || s.new_status,
      success: true,
      fail_reason: '',
      supplement_details: [],
      latest_warning: null,
    }))
    const fail = (result.failed || []).map((f) => ({
      ticket_no: f.ticket_no || '-',
      ticket_id: f.ticket_id,
      old_status: f.old_status,
      new_status: f.new_status,
      old_status_label: STATUS_LABELS[f.old_status] || f.old_status,
      new_status_label: STATUS_LABELS[f.new_status] || f.new_status,
      success: false,
      fail_reason: f.reason,
      supplement_details: [],
      latest_warning: null,
    }))
    mergedDetails.push(...succ, ...fail)
  }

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

        {showAudit && batchAudit && batchAudit.audit && (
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
            <div style={{ fontSize: 12, color: '#666' }}>
              ℹ️ 本批次所有数据均从 SQLite 持久化存储读取，含批量操作、补正明细、预警状态，按同一投诉工单 ID 关联追溯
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
            (点击行展开查看补正差异和时限预警)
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
              <th style={{ width: 100 }}>补正记录</th>
            </tr>
          </thead>
          <tbody>
            {mergedDetails.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 40, color: '#999' }}>暂无明细数据</td>
              </tr>
            ) : (
              mergedDetails.map((d, i) => (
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
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            if (d.ticket_id) {
                              route(`/tickets/${d.ticket_id}`)
                            }
                          }}
                          style={{ fontWeight: 500 }}
                        >
                          {d.ticket_no}
                        </a>
                      ) : '-'}
                    </td>
                    <td><span class={`status-tag status-${d.old_status}`}>{d.old_status_label || '-'}</span></td>
                    <td><span class={`status-tag status-${d.new_status}`}>{d.new_status_label || '-'}</span></td>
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
                          ⏰ {d.latest_warning.warning_level_label || d.latest_warning.warning_level}
                        </span>
                      ) : (
                        <span style={{ color: '#999' }}>-</span>
                      )}
                    </td>
                    <td>
                      {d.supplement_details && d.supplement_details.length > 0 ? (
                        <span style={{ color: '#1890ff' }}>
                          📋 {d.supplement_details.length} 条
                        </span>
                      ) : (
                        <span style={{ color: '#999' }}>无</span>
                      )}
                    </td>
                  </tr>
                  {expandedRow === i && (
                    <tr>
                      <td colSpan={8} style={{ padding: 0 }}>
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
                                触发时间：{d.latest_warning.triggered_at} | 预警等级：{d.latest_warning.warning_level_label || d.latest_warning.warning_level}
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
        <div class="card-title">月末集中处理追溯说明</div>
        <div style={{ color: '#666', lineHeight: 1.8 }}>
          <p>• 批量操作明细持久化到 SQLite <code>batch_operations</code> 表，按 batch_id 关联</p>
          <p>• 补正明细持久化到 SQLite <code>supplement_details</code> 表，按 ticket_id 关联投诉工单</p>
          <p>• 时限预警自动计算，持久化到 <code>warning_states</code> 表，按 ticket_id 关联</p>
          <p>• 三张表通过同一投诉工单 ID 串联，支持完整追溯链路</p>
          <p>• 批次审计提供操作人、时间、统计、明细、补正差异、预警的完整审计视图</p>
          <p>• 投诉工单详情页可查看该工单参与的所有批次历史，并跳转批次结果</p>
          <p>• 刷新页面后，投诉工单列表、详情、统计、批量结果和审计记录保持一致</p>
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

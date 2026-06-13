import { useState } from 'preact/hooks'
import { orderApi } from '../api.js'
import { ACTION_NAMES, STATUS_NAMES, ROLE_NAMES } from '../utils.js'

export default function BatchModal({ action, orderIds, orders, onClose, onComplete }) {
  const [notes, setNotes] = useState('')
  const [hasEvidence, setHasEvidence] = useState(true)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState(null)
  const [step, setStep] = useState('confirm')

  const needsEvidence = action === 'pass_inspection' ||
    action === 'confirm_shelved' || action === 'archive'

  const handleExecute = async () => {
    setLoading(true)
    try {
      const versionMap = {}
      orders.forEach(o => { versionMap[o.id] = o.version })

      const res = await orderApi.batchAction({
        action,
        order_ids: orderIds,
        notes,
        version_map: versionMap,
        has_evidence: needsEvidence ? hasEvidence : false
      })

      setResults(res.data.results)
      setStep('results')
    } catch (err) {
      console.error('Batch action failed:', err)
      const data = err.response?.data
      setResults([{
        success: false,
        code: data?.detail?.code,
        message: data?.detail?.detail || data?.detail?.message || data?.detail || '批量操作失败',
        remedy: data?.detail?.remedy,
        required_role: data?.detail?.required_role
      }])
      setStep('results')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = () => {
    if (step === 'results') {
      onComplete(results || [])
    } else {
      handleExecute()
    }
  }

  const successCount = results ? results.filter(r => r.success).length : 0
  const failedCount = results ? results.filter(r => !r.success).length : 0

  return (
    <div class="modal-overlay" onClick={onClose}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h3 class="modal-title">
            {step === 'confirm' ? ACTION_NAMES[action] + ' - 确认' : '批量处理结果'}
          </h3>
          <button class="modal-close" onClick={onClose}>×</button>
        </div>
        <div class="modal-body">
          {step === 'confirm' ? (
            <div>
              <div class="alert alert-info">
                即将对 <strong>{orderIds.length}</strong> 条采购单执行
                <strong>「{ACTION_NAMES[action]}」</strong>操作
              </div>

              <div style={{ maxHeight: '200px', overflowY: 'auto', marginBottom: '16px' }}>
                {orders.map(o => (
                  <div
                    key={o.id}
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid #f3f4f6',
                      fontSize: '13px',
                      display: 'flex',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>{o.order_no} - {o.title}</span>
                    <span style={{ color: '#6b7280' }}>
                      状态: {STATUS_NAMES[o.status]} · 版本: v{o.version}
                    </span>
                  </div>
                ))}
              </div>

              <div class="form-group">
                <label class="form-label">处理备注（可选）</label>
                <textarea
                  class="form-input form-textarea"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="请输入处理备注..."
                />
              </div>

              {needsEvidence && (
                <div class="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    class="checkbox"
                    checked={hasEvidence}
                    onChange={(e) => setHasEvidence(e.target.checked)}
                    id="batch-has-evidence"
                  />
                  <label for="batch-has-evidence" style={{ fontSize: '13px', color: '#374151', margin: 0 }}>
                    我确认已为所有单据上传必要凭证
                  </label>
                </div>
              )}
            </div>
          ) : (
            <div>
              {results && (
                <div class="batch-results" style={{ maxHeight: '380px', overflowY: 'auto' }}>
                  {results.map((r, idx) => (
                    <div
                      key={idx}
                      class={`batch-result-item batch-result-${r.success ? 'success' : 'failed'}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <strong>{r.order_no}</strong>
                          {' - '}
                          {r.success ? '✅ 处理成功' : '❌ 处理失败'}
                          {r.status_name && (
                            <span style={{ marginLeft: '8px', color: '#6b7280', fontSize: '12px' }}>
                              → {r.status_name}
                            </span>
                          )}
                        </div>
                        {!r.success && r.code && (
                          <span style={{ fontSize: '11px', background: '#fee2e2', color: '#991b1b', padding: '2px 6px', borderRadius: '4px' }}>
                            {r.code}
                          </span>
                        )}
                      </div>
                      {!r.success && (
                        <div style={{ marginTop: '8px', fontSize: '12px', lineHeight: '1.6' }}>
                          <div style={{ color: '#374151' }}>
                            <strong>失败原因：</strong>{r.message}
                          </div>
                          {r.required_role && (
                            <div style={{ color: '#92400e', marginTop: '4px' }}>
                              <strong>需要角色：</strong>{ROLE_NAMES[r.required_role] || r.required_role}
                            </div>
                          )}
                          {r.remedy && (
                            <div style={{
                              marginTop: '8px',
                              padding: '8px 12px',
                              background: '#fffbeb',
                              borderRadius: '6px',
                              color: '#92400e',
                              border: '1px solid #fde68a'
                            }}>
                              🔧 <strong>补救措施：</strong>{r.remedy}
                            </div>
                          )}
                          {r.status_name && (
                            <div style={{ color: '#6b7280', marginTop: '4px' }}>
                              当前状态：{r.status_name}（v{r.version}）
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {results && (
                <div style={{
                  marginTop: '16px',
                  padding: '14px 16px',
                  background: '#f9fafb',
                  borderRadius: '8px',
                  fontSize: '13px',
                  border: '1px solid #e5e7eb',
                  display: 'flex',
                  gap: '24px',
                  justifyContent: 'center'
                }}>
                  <div>
                    总计: <strong style={{ fontSize: '15px' }}>{results.length}</strong> 条
                  </div>
                  <div style={{ color: '#16a34a' }}>
                    ✅ 成功: <strong style={{ fontSize: '15px' }}>{successCount}</strong> 条
                  </div>
                  <div style={{ color: '#dc2626' }}>
                    ❌ 失败: <strong style={{ fontSize: '15px' }}>{failedCount}</strong> 条
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div class="modal-footer">
          {step === 'confirm' && (
            <button class="btn btn-secondary" onClick={onClose}>
              取消
            </button>
          )}
          <button
            class={`btn ${step === 'confirm' ? 'btn-primary' : 'btn-success'}`}
            onClick={handleConfirm}
            disabled={loading}
          >
            {loading ? '处理中...' : (step === 'confirm' ? '确认执行' : '完成')}
          </button>
        </div>
      </div>
    </div>
  )
}

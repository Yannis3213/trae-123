import { useState } from 'preact/hooks'
import { orderApi } from '../api.js'
import { ACTION_NAMES, STATUS_NAMES } from '../utils.js'

export default function BatchModal({ action, orderIds, orders, onClose, onComplete }) {
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState(null)
  const [step, setStep] = useState('confirm')

  const handleExecute = async () => {
    setLoading(true)
    try {
      const versionMap = {}
      orders.forEach(o => { versionMap[o.id] = o.version })

      const res = await orderApi.batchAction({
        action,
        order_ids: orderIds,
        notes,
        version_map: versionMap
      })

      setResults(res.data.results)
      setStep('results')
    } catch (err) {
      console.error('Batch action failed:', err)
      setResults([{
        success: false,
        error_message: err.response?.data?.detail || '批量操作失败'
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
            </div>
          ) : (
            <div>
              {results && (
                <div class="batch-results">
                  {results.map((r, idx) => (
                    <div
                      key={idx}
                      class={`batch-result-item batch-result-${r.success ? 'success' : 'failed'}`}
                    >
                      <div>
                        <strong>{r.order_no}</strong>
                        {' - '}
                        {r.success ? '✅ 处理成功' : '❌ 处理失败'}
                      </div>
                      {!r.success && (
                        <div style={{ marginTop: '4px', fontSize: '12px' }}>
                          <div>错误码: {r.error_code}</div>
                          <div>{r.error_message}</div>
                          {r.corrective_action && (
                            <div class="batch-result-corrective">
                              🔧 {r.corrective_action}
                            </div>
                          )}
                          {r.required_role && (
                            <div style={{ marginTop: '4px', color: '#92400e' }}>
                              需要角色: {r.required_role}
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
                  padding: '12px',
                  background: '#f9fafb',
                  borderRadius: '6px',
                  fontSize: '13px'
                }}>
                  总计: <strong>{results.length}</strong> 条，
                  成功: <strong style={{ color: '#16a34a' }}>{results.filter(r => r.success).length}</strong> 条，
                  失败: <strong style={{ color: '#dc2626' }}>{results.filter(r => !r.success).length}</strong> 条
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

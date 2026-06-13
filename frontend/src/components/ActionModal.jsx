import { useState } from 'preact/hooks'
import { orderApi } from '../api.js'
import { ACTION_NAMES, STATUS_NAMES } from '../utils.js'

export default function ActionModal({ order, action, onClose, onComplete }) {
  const [notes, setNotes] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [auditNote, setAuditNote] = useState('')
  const [hasEvidence, setHasEvidence] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  const needsReturnReason = action === 'return_for_correction' ||
    action === 'fail_inspection' || action === 'reject'

  const needsEvidence = action === 'pass_inspection' ||
    action === 'confirm_shelved' || action === 'archive'

  const handleSubmit = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await orderApi.action(order.id, {
        action,
        notes,
        return_reason: needsReturnReason ? returnReason : undefined,
        audit_note: auditNote || undefined,
        version: order.version,
        has_evidence: needsEvidence ? hasEvidence : false
      })

      setResult({ ...res.data, success: true })
    } catch (err) {
      const status = err.response?.status
      const data = err.response?.data

      if (status === 409) {
        const detail = data?.detail || {}
        setError({
          type: 'conflict',
          code: detail.code,
          message: detail.detail || detail.message || '版本冲突',
          current_version: detail.current_version,
          remedy: detail.remedy
        })
      } else {
        const detail = data?.detail || {}
        setResult({
          success: false,
          code: detail.code,
          message: detail.detail || detail.message || data?.detail || '操作失败',
          required_role: detail.required_role,
          remedy: detail.remedy
        })
      }
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    if (result && result.success) {
      onComplete(result)
    } else {
      onClose()
    }
  }

  return (
    <div class="modal-overlay" onClick={onClose}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h3 class="modal-title">{ACTION_NAMES[action]}</h3>
          <button class="modal-close" onClick={onClose}>×</button>
        </div>
        <div class="modal-body">
          {error?.type === 'conflict' ? (
            <div class="alert alert-error">
              <div><strong>版本冲突</strong> {error.code && <span class="error-code">[{error.code}]</span>}</div>
              <div>{error.message}</div>
              {error.current_version && (
                <div style={{ marginTop: '8px', fontSize: '13px' }}>
                  当前版本: v{error.current_version}
                </div>
              )}
              {error.remedy && (
                <div class="alert alert-warning" style={{ marginTop: '12px' }}>
                  <strong>🔧 补救措施：</strong> {error.remedy}
                </div>
              )}
            </div>
          ) : result ? (
            <div>
              {result.success ? (
                <div class="alert alert-success">
                  <div><strong>操作成功</strong></div>
                  <div>{result.action_name} 已完成</div>
                  <div style={{ marginTop: '8px', fontSize: '13px' }}>
                    从「{STATUS_NAMES[result.from_status] || result.from_status}」
                    变更为「{STATUS_NAMES[result.to_status] || result.to_status}」
                    <br />
                    版本: v{result.version_before || order.version} → v{result.version_after || result.version}
                  </div>
                </div>
              ) : (
                <div>
                  <div class="alert alert-error">
                    <div>
                      <strong>操作失败</strong>
                      {result.code && <span class="error-code">[{result.code}]</span>}
                    </div>
                    <div>{result.message}</div>
                  </div>
                  {result.remedy && (
                    <div class="alert alert-warning" style={{ marginTop: '12px' }}>
                      <strong>🔧 补救措施：</strong> {result.remedy}
                    </div>
                  )}
                  {result.required_role && (
                    <div style={{
                      marginTop: '12px',
                      padding: '12px',
                      background: '#fef3c7',
                      borderRadius: '6px',
                      fontSize: '13px'
                    }}>
                      需要角色: <strong>{result.required_role}</strong>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div class="alert alert-info">
                对采购单 <strong>{order.order_no}</strong> 执行
                <strong>「{ACTION_NAMES[action]}」</strong>操作
                <div style={{ marginTop: '4px', fontSize: '12px' }}>
                  当前状态: {STATUS_NAMES[order.status] || order.status} · 版本: v{order.version}
                  {order.current_handler_name && (
                    <span> · 当前处理人: {order.current_handler_name}</span>
                  )}
                </div>
              </div>

              {needsReturnReason && (
                <div class="form-group">
                  <label class="form-label">退回原因 *</label>
                  <textarea
                    class="form-input form-textarea"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="请详细说明退回原因..."
                    required
                  />
                </div>
              )}

              <div class="form-group">
                <label class="form-label">处理备注</label>
                <textarea
                  class="form-input form-textarea"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="请输入处理备注..."
                />
              </div>

              <div class="form-group">
                <label class="form-label">审计备注</label>
                <textarea
                  class="form-input form-textarea"
                  value={auditNote}
                  onChange={(e) => setAuditNote(e.target.value)}
                  placeholder="请输入审计备注（可选）..."
                />
              </div>

              {needsEvidence && (
                <div class="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    class="checkbox"
                    checked={hasEvidence}
                    onChange={(e) => setHasEvidence(e.target.checked)}
                    id="has-evidence"
                  />
                  <label for="has-evidence" style={{ fontSize: '13px', color: '#374151', margin: 0 }}>
                    我确认已上传必要凭证（验收单、上架单等）
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
        <div class="modal-footer">
          {!result && !error && (
            <button class="btn btn-secondary" onClick={onClose}>
              取消
            </button>
          )}
          {error?.type === 'conflict' ? (
            <button class="btn btn-primary" onClick={onComplete}>
              刷新后重试
            </button>
          ) : (
            <button
              class={`btn ${result?.success ? 'btn-success' : 'btn-primary'}`}
              onClick={result || error ? handleClose : handleSubmit}
              disabled={loading || (needsReturnReason && !returnReason)}
            >
              {loading ? '处理中...' : (result || error ? '确定' : '提交')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

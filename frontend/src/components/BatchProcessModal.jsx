import { createSignal } from 'solid-js'
import { api } from '../api.js'

export default function BatchProcessModal({ ids, onClose, onSuccess }) {
  const [allowOverdue, setAllowOverdue] = createSignal(false)
  const [processing, setProcessing] = createSignal(false)
  const [result, setResult] = createSignal(null)

  const handleBatchReceive = async () => {
    setProcessing(true)
    try {
      const res = await api.batchProcess(ids, 'receive', allowOverdue())
      setResult(res)
    } catch (err) {
      alert(err.message)
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div class="modal-overlay" onClick={onClose}>
      <div class="modal" style="width: 520px;" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h3>月底批量处理</h3>
          <button class="modal-close" onClick={onClose}>×</button>
        </div>
        <div class="modal-body">
          <div class="alert alert-info">
            已选择 <strong>{ids.length}</strong> 条申请进行批量签收操作。
          </div>

          {!result() ? (
            <>
              <div class="alert alert-warning" style="margin-top: 12px;">
                <strong>⚠️ 重要提示：</strong>
                <ul style="margin-left: 20px; margin-top: 6px; font-size: 12px;">
                  <li>逾期单据默认不能整批放行</li>
                  <li>如确需放行逾期单据，请勾选下方选项</li>
                  <li>所有操作均会留痕记录，以备审计</li>
                </ul>
              </div>

              <div style="margin-top: 16px;">
                <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                  <input
                    type="checkbox"
                    checked={allowOverdue()}
                    onChange={(e) => setAllowOverdue(e.target.checked)}
                  />
                  <span style="font-size: 13px;">允许放行逾期单据（需特别审批）</span>
                </label>
              </div>

              <div style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 8px;">
                <button class="btn btn-secondary" onClick={onClose}>取消</button>
                <button
                  class="btn btn-success"
                  onClick={handleBatchReceive}
                  disabled={processing()}
                >
                  {processing() ? '处理中...' : '批量签收'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div style="margin-top: 12px;">
                <div style="color: #059669; font-weight: 600; margin-bottom: 8px;">
                  ✅ 成功 {result().success.length} 条
                </div>
                {result().failed.length > 0 && (
                  <div style="color: #dc2626; font-weight: 600; margin-bottom: 8px;">
                    ❌ 失败 {result().failed.length} 条
                  </div>
                )}
                {result().failed.length > 0 && result().reasons && (
                  <div style="background: #fef2f2; padding: 12px; border-radius: 6px; font-size: 12px;">
                    {Object.entries(result().reasons).map(([id, reason]) => (
                      <div key={id} style="margin-bottom: 4px;">
                        申请 #{id}: {reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div style="margin-top: 20px; display: flex; justify-content: flex-end;">
                <button class="btn btn-primary" onClick={onSuccess}>完成</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

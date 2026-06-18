import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'

function BatchResult(props) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const type = params.get('type')
    const success = params.get('success')
    const failed = params.get('failed')

    setResult({
      type,
      success: parseInt(success) || 0,
      failed: parseInt(failed) || 0,
    })
  }, [])

  if (!result) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>
  }

  const typeLabels = {
    submit: '批量提交投诉工单',
    return: '批量退回投诉工单',
  }

  return (
    <div>
      <div class="back-link" onClick={() => route('/tickets')}>
        ← 返回投诉工单列表
      </div>

      <div class="page-title">批量操作结果</div>

      <div class="card">
        <div class="card-title">{typeLabels[result.type] || '批量操作'}</div>

        <div style={{ display: 'flex', gap: 24, marginBottom: 24 }}>
          <div style={{ flex: 1, padding: 24, background: '#f6ffed', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#52c41a', marginBottom: 8 }}>成功</div>
            <div style={{ fontSize: 36, fontWeight: 600, color: '#52c41a' }}>
              {result.success}
            </div>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>条投诉工单</div>
          </div>
          <div style={{ flex: 1, padding: 24, background: '#fff1f0', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#ff4d4f', marginBottom: 8 }}>失败</div>
            <div style={{ fontSize: 36, fontWeight: 600, color: '#ff4d4f' }}>
              {result.failed}
            </div>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>条投诉工单</div>
          </div>
        </div>

        <div style={{ textAlign: 'center' }}>
          <button class="btn btn-primary" onClick={() => route('/tickets')}>
            返回投诉工单列表
          </button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">说明</div>
        <div style={{ color: '#666', lineHeight: 1.8 }}>
          <p>• 批量操作的结果会实时同步到投诉工单列表</p>
          <p>• 失败的工单可能是因为状态不允许进行该操作</p>
          <p>• 所有操作都会记录在投诉工单的审计轨迹中</p>
          <p>• 刷新页面后，列表、详情、统计和操作记录保持一致</p>
        </div>
      </div>
    </div>
  )
}

export default BatchResult

import { signal } from '@preact/signals'
import { batchImport } from '../api.js'
import { currentUser } from '../store.js'

const importResult = signal(null)
const loading = signal(false)
const error = signal('')

export function BatchImport() {
  async function handleFileSelect(e) {
    const file = e.target.files[0]
    if (!file) return

    loading.value = true
    error.value = ''
    importResult.value = null

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('operator_id', currentUser.value?.id || 'u1')
      const result = await batchImport(formData)
      importResult.value = result
    } catch (e) {
      error.value = e.error || '导入失败'
    } finally {
      loading.value = false
    }
  }

  function downloadTemplate() {
    const csv = 'order_no,customer_name,product_model,fault_desc,repair_reason,deadline\nWX-2024-0007,测试客户,型号A,故障描述,返修原因,2025-07-01T09:00:00\nWX-2024-0008,测试客户2,型号B,故障描述2,返修原因2,2025-07-05T09:00:00'
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '返修工单导入模板.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>批量导入返修工单</h2>
        <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>
          上传CSV文件批量导入返修工单，系统自动校验并返回结果
        </p>
      </div>

      <div
        style={{
          backgroundColor: '#1e293b',
          borderRadius: '10px',
          padding: '24px',
          border: '1px solid #334155',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px' }}>
          <button
            onClick={downloadTemplate}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #334155',
              backgroundColor: 'transparent',
              color: '#94a3b8',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            📥 下载导入模板
          </button>
          <label
            style={{
              padding: '8px 20px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#f59e0b',
              color: '#1e293b',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-block',
            }}
          >
            {loading.value ? '导入中...' : '选择CSV文件上传'}
            <input
              type="file"
              accept=".csv"
              onChange={handleFileSelect}
              disabled={loading.value}
              style={{ display: 'none' }}
            />
          </label>
        </div>

        <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: '#0f172a', border: '1px solid #334155' }}>
          <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 8px', fontWeight: 600 }}>CSV格式要求</p>
          <div style={{ fontSize: '11px', color: '#94a3b8', lineHeight: 1.8 }}>
            <div>必填字段：customer_name（客户名称）、fault_desc（故障描述）</div>
            <div>可选字段：order_no、product_model、repair_reason、deadline（截止时间，格式：2025-07-01T09:00:00）</div>
            <div>文件编码：UTF-8 或 GBK</div>
          </div>
        </div>
      </div>

      {error.value && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '8px',
            backgroundColor: '#fee2e2',
            color: '#ef4444',
            fontSize: '13px',
          }}
        >
          {error.value}
        </div>
      )}

      {importResult.value && (
        <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', padding: '20px', border: '1px solid #334155' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: '0 0 16px' }}>导入结果</h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
            {[
              { label: '总数', value: importResult.value.total, color: '#f1f5f9' },
              { label: '成功', value: importResult.value.success, color: '#10b981' },
              { label: '失败', value: importResult.value.failed, color: '#ef4444' },
              { label: '批次号', value: importResult.value.batch_id, color: '#f59e0b', isText: true },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  padding: '16px',
                  borderRadius: '8px',
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>{item.label}</div>
                <div style={{ fontSize: item.isText ? '12px' : '24px', fontWeight: 700, color: item.color }}>
                  {item.isText ? item.value : item.value}
                </div>
              </div>
            ))}
          </div>

          {importResult.value.errors && importResult.value.errors.length > 0 && (
            <div>
              <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#ef4444', margin: '0 0 12px' }}>
                失败明细
              </h4>
              <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {importResult.value.errors.map((err, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '6px',
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      marginBottom: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '13px',
                    }}
                  >
                    <span style={{ color: '#ef4444', fontWeight: 700 }}>✗</span>
                    <span style={{ color: '#94a3b8' }}>第{err.row}行</span>
                    <span style={{ color: '#cbd5e1' }}>{err.reason}</span>
                    {err.error_type && (
                      <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#334155', color: '#94a3b8' }}>
                        {err.error_type === 'material' ? '材料' : err.error_type === 'permission' ? '权限' : err.error_type === 'timeout' ? '时限' : '状态'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

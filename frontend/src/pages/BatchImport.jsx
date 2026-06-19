import { signal, effect } from '@preact/signals'
import { batchImport, listImportBatches } from '../api.js'
import { currentUser } from '../store.js'
import { StatusBadge, ExceptionBadge } from '../components/StatusBadge.jsx'

const importResult = signal(null)
const loading = signal(false)
const error = signal('')
const batches = signal([])
const batchesLoading = signal(false)

export function BatchImport({ onNavigate }) {
  effect(() => {
    fetchBatches()
  })

  async function fetchBatches() {
    batchesLoading.value = true
    try {
      const data = await listImportBatches()
      batches.value = data.batches || []
    } catch (e) {
      console.error('获取批次列表失败', e)
    } finally {
      batchesLoading.value = false
    }
  }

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
      fetchBatches()
    } catch (e) {
      error.value = e.error || '导入失败'
    } finally {
      loading.value = false
    }
  }

  function downloadTemplate() {
    const csv = 'order_no,customer_name,product_model,fault_desc,repair_reason,deadline,material_flag\nWX-2024-0007,测试客户,型号A,故障描述,返修原因,2025-07-01T09:00:00,\nWX-2024-0008,测试客户2,型号B,故障描述2,返修原因2,2025-07-05T09:00:00,缺料'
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
          上传CSV文件批量导入返修工单，系统自动校验（逾期、缺料、重复工单、状态冲突）并返回结果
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
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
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
          <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 8px', fontWeight: 600 }}>CSV格式说明</p>
          <div style={{ fontSize: '11px', color: '#94a3b8', lineHeight: 1.8 }}>
            <div><strong style={{ color: '#f59e0b' }}>必填字段：</strong>customer_name（客户名称）、fault_desc（故障描述）、deadline（截止时间，格式：2025-07-01T09:00:00）</div>
            <div><strong style={{ color: '#f59e0b' }}>可选字段：</strong>order_no（工单号，不填自动生成）、product_model、repair_reason</div>
            <div><strong style={{ color: '#ef4444' }}>校验规则：</strong>deadline 已过期 → 时限问题；material_flag 为缺料 → 材料问题；order_no 已存在 → 状态冲突</div>
            <div><strong style={{ color: '#10b981' }}>注意：</strong>校验失败会自动生成异常单，保留导入追溯</div>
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
        <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', padding: '20px', border: '1px solid #f59e0b', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: 0 }}>导入结果</h3>
            <button
              onClick={() => onNavigate(`/import/${importResult.value.batch_id}`)}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: '1px solid #f59e0b',
                backgroundColor: 'transparent',
                color: '#f59e0b',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              查看批次详情 →
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px', marginBottom: '20px' }}>
            {[
              { label: '总数', value: importResult.value.total, color: '#f1f5f9' },
              { label: '成功', value: importResult.value.success, color: '#10b981' },
              { label: '失败', value: importResult.value.failed, color: '#ef4444' },
              { label: '异常单', value: importResult.value.exception_orders || 0, color: '#f97316' },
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
                失败原因（点击批次详情查看完整追溯）
              </h4>
              <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {importResult.value.errors.slice(0, 5).map((err, i) => (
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
                    {err.error_type && <ExceptionBadge type={err.error_type} />}
                  </div>
                ))}
                {importResult.value.errors.length > 5 && (
                  <div style={{ textAlign: 'center', color: '#64748b', fontSize: '12px', marginTop: '8px' }}>
                    还有 {importResult.value.errors.length - 5} 条失败记录，前往批次详情查看
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', border: '1px solid #334155', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #334155', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: 0 }}>历史导入批次</h3>
          <button
            onClick={fetchBatches}
            style={{
              padding: '4px 10px',
              borderRadius: '4px',
              border: '1px solid #334155',
              backgroundColor: 'transparent',
              color: '#94a3b8',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            🔄 刷新
          </button>
        </div>
        {batchesLoading.value ? (
          <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>加载中...</div>
        ) : batches.value.length === 0 ? (
          <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>暂无导入记录</div>
        ) : (
          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            {batches.value.map((b) => (
              <div
                key={b.batch_id}
                style={{
                  padding: '14px 20px',
                  borderBottom: '1px solid #1e293b',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s',
                }}
                onClick={() => onNavigate(`/import/${b.batch_id}`)}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#0f172a')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0', marginBottom: '4px' }}>
                    {b.filename}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {b.batch_id} · {b.username} · {b.created_at?.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: '#10b981' }}>✓ {b.success_count}</span>
                  <span style={{ fontSize: '12px', color: '#ef4444' }}>✗ {b.failed_count}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onNavigate(`/import/${b.batch_id}`)
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '4px',
                      border: '1px solid #f59e0b',
                      backgroundColor: 'transparent',
                      color: '#f59e0b',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    详情
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

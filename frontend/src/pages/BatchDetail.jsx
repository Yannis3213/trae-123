import { signal, effect } from '@preact/signals'
import { getImportResult } from '../api.js'
import { StatusBadge, ExceptionBadge } from '../components/StatusBadge.jsx'

const batchData = signal(null)
const loading = signal(false)
const activeTab = signal('details')

export function BatchDetail({ batchId, onNavigate }) {
  effect(() => {
    if (batchId) fetchBatchDetail()
  }, [batchId])

  async function fetchBatchDetail() {
    loading.value = true
    try {
      batchData.value = await getImportResult(batchId)
    } catch (e) {
      console.error('获取批次详情失败', e)
    } finally {
      loading.value = false
    }
  }

  if (loading.value) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>加载中...</div>
  }

  if (!batchData.value) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>批次不存在</div>
  }

  const { batch, details, orders, audit, exceptions } = batchData.value
  const tabs = [
    { key: 'details', label: '导入明细' },
    { key: 'orders', label: '关联工单' },
    { key: 'exceptions', label: '异常原因' },
    { key: 'audit', label: '审计备注' },
  ]

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        <button
          onClick={() => onNavigate('/import')}
          style={{
            padding: '6px 12px',
            borderRadius: '6px',
            border: '1px solid #334155',
            backgroundColor: 'transparent',
            color: '#94a3b8',
            cursor: 'pointer',
            fontSize: '12px',
          }}
        >
          ← 返回导入
        </button>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>
            批次详情 - {batch.batch_id}
          </h2>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>
            {batch.filename} · {batch.username} · {batch.created_at?.slice(0, 19).replace('T', ' ')}
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
        {[
          { label: '总数', value: batch.total_count, color: '#f1f5f9' },
          { label: '成功', value: batch.success_count, color: '#10b981' },
          { label: '失败', value: batch.failed_count, color: '#ef4444' },
          { label: '成功率', value: `${batch.total_count > 0 ? Math.round((batch.success_count / batch.total_count) * 100) : 0}%`, color: '#f59e0b' },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              padding: '20px',
              borderRadius: '10px',
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '4px' }}>{item.label}</div>
            <div style={{ fontSize: '28px', fontWeight: 700, color: item.color }}>{item.value}</div>
          </div>
        ))}
      </div>

      <div style={{ backgroundColor: '#1e293b', borderRadius: '10px', border: '1px solid #334155', overflow: 'hidden' }}>
        <div style={{ display: 'flex', borderBottom: '1px solid #334155' }}>
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => (activeTab.value = tab.key)}
              style={{
                padding: '12px 24px',
                border: 'none',
                backgroundColor: activeTab.value === tab.key ? '#0f172a' : 'transparent',
                color: activeTab.value === tab.key ? '#f59e0b' : '#94a3b8',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                borderBottom: activeTab.value === tab.key ? '2px solid #f59e0b' : '2px solid transparent',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ padding: '20px' }}>
          {activeTab.value === 'details' && (
            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '13px' }}>
                <thead>
                  <tr>
                    {['行号', '工单号', '客户', '导入状态', '失败原因', '异常类型', '关联工单', '操作'].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: '10px 12px',
                          textAlign: 'left',
                          borderBottom: '2px solid #334155',
                          color: '#94a3b8',
                          fontWeight: 600,
                          fontSize: '12px',
                          position: 'sticky',
                          top: 0,
                          backgroundColor: '#1e293b',
                          zIndex: 1,
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {details.map((d) => (
                    <tr key={d.id}>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>{d.row_number}</td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#e2e8f0', fontWeight: 500 }}>{d.order_no || '-'}</td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#cbd5e1' }}>{d.customer_name}</td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b' }}>
                        <span
                          style={{
                            padding: '2px 10px',
                            borderRadius: '9999px',
                            fontSize: '11px',
                            fontWeight: 600,
                            color: d.import_status === 'success' ? '#10b981' : '#ef4444',
                            backgroundColor: d.import_status === 'success' ? '#d1fae5' : '#fee2e2',
                          }}
                        >
                          {d.import_status === 'success' ? '成功' : '失败'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#ef4444', fontSize: '12px', maxWidth: '250px' }}>{d.fail_reason || '-'}</td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b' }}>{d.fail_type ? <ExceptionBadge type={d.fail_type} /> : '-'}</td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#94a3b8', fontSize: '12px' }}>{d.linked_order_no || '-'}</td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b' }}>
                        {d.order_id && (
                          <button
                            onClick={() => onNavigate(`/order/${d.order_id}`)}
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
                            查看工单
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab.value === 'orders' && (
            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
              {orders.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>暂无关联工单</div>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.id}
                    style={{
                      padding: '12px 16px',
                      marginBottom: '8px',
                      borderRadius: '8px',
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                    }}
                    onClick={() => onNavigate(`/order/${o.id}`)}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: '#f59e0b', marginBottom: '2px' }}>
                        {o.order_no}
                      </div>
                      <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                        {o.customer_name} · {o.fault_desc}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <StatusBadge status={o.status} />
                      {o.exception_type && <ExceptionBadge type={o.exception_type} />}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab.value === 'exceptions' && (
            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
              {exceptions.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>暂无异常记录</div>
              ) : (
                exceptions.map((ex) => (
                  <div
                    key={ex.id}
                    style={{
                      padding: '12px 16px',
                      marginBottom: '8px',
                      borderRadius: '8px',
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0' }}>{ex.order_no}</span>
                        <ExceptionBadge type={ex.exception_type} />
                      </div>
                      <div style={{ fontSize: '12px', color: '#cbd5e1' }}>{ex.description}</div>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                      {ex.created_at?.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab.value === 'audit' && (
            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
              {audit.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>暂无审计记录</div>
              ) : (
                audit.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      padding: '12px 16px',
                      marginBottom: '8px',
                      borderRadius: '8px',
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                    }}
                  >
                    <div style={{ fontSize: '13px', color: '#e2e8f0', marginBottom: '4px' }}>{a.content}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      操作人：{a.operator_id} · {a.created_at?.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

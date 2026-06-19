import { signal, effect } from '@preact/signals'
import { listAudit, getAuditStats, exportAudit, listImportBatches } from '../api.js'

const auditNotes = signal([])
const stats = signal(null)
const batches = signal([])
const loading = signal(false)
const activeTab = signal('audit')

export function AuditQuery({ onNavigate }) {
  effect(() => {
    fetchData()
  })

  async function fetchData() {
    loading.value = true
    try {
      const [auditData, statsData, batchesData] = await Promise.all([
        listAudit(),
        getAuditStats(),
        listImportBatches(),
      ])
      auditNotes.value = auditData.audit_notes || []
      stats.value = statsData
      batches.value = batchesData.batches || []
    } catch (e) {
      console.error('获取审计数据失败', e)
    } finally {
      loading.value = false
    }
  }

  const statCards = [
    { key: 'material', label: '材料问题', color: '#f59e0b', bg: '#fef3c7' },
    { key: 'permission', label: '权限问题', color: '#8b5cf6', bg: '#ede9fe' },
    { key: 'timeout', label: '时限问题', color: '#ef4444', bg: '#fee2e2' },
    { key: 'status_conflict', label: '状态冲突', color: '#f97316', bg: '#fff7ed' },
  ]

  const tabs = [
    { key: 'audit', label: '审计记录' },
    { key: 'batches', label: '导入批次' },
  ]

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>审计查询</h2>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>查看批量审计记录、异常原因统计和导入批次详情</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={fetchData}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #334155',
              backgroundColor: 'transparent',
              color: '#94a3b8',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            🔄 刷新
          </button>
          <button
            onClick={exportAudit}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #f59e0b',
              backgroundColor: 'transparent',
              color: '#f59e0b',
              fontSize: '13px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            📤 导出审计记录
          </button>
        </div>
      </div>

      {stats.value && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '24px' }}>
          {statCards.map((card) => (
            <div
              key={card.key}
              style={{
                padding: '20px',
                borderRadius: '10px',
                backgroundColor: card.bg,
                border: `1px solid ${card.color}33`,
              }}
            >
              <div style={{ fontSize: '12px', color: card.color, fontWeight: 600, marginBottom: '8px' }}>
                {card.label}
              </div>
              <div style={{ fontSize: '28px', fontWeight: 700, color: card.color }}>
                {stats.value[card.key] || 0}
              </div>
            </div>
          ))}
        </div>
      )}

      {loading.value ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>加载中...</div>
      ) : (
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

          <div style={{ padding: '0' }}>
            {activeTab.value === 'audit' && (
              <div style={{ maxHeight: '550px', overflowY: 'auto' }}>
                {auditNotes.value.map((note) => (
                  <div
                    key={note.id}
                    style={{
                      padding: '14px 20px',
                      borderBottom: '1px solid #1e293b',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '12px',
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', color: '#e2e8f0', marginBottom: '4px' }}>{note.content}</div>
                      <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                        {note.batch_id && (
                          <a
                            onClick={(e) => {
                              e.preventDefault()
                              onNavigate(`/import/${note.batch_id}`)
                            }}
                            style={{
                              color: '#f59e0b',
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              textDecorationStyle: 'dotted',
                              textUnderlineOffset: '2px',
                            }}
                          >
                            📦 批次：{note.batch_id}
                          </a>
                        )}
                        {note.order_id && (
                          <a
                            onClick={(e) => {
                              e.preventDefault()
                              onNavigate(`/order/${note.order_id}`)
                            }}
                            style={{
                              color: '#3b82f6',
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              textDecorationStyle: 'dotted',
                              textUnderlineOffset: '2px',
                            }}
                          >
                            📋 工单：{note.order_id}
                          </a>
                        )}
                        {note.operator_id && (
                          <span>操作人：{note.operator_id}</span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {note.created_at?.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                ))}
                {auditNotes.value.length === 0 && (
                  <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>暂无审计记录</div>
                )}
              </div>
            )}

            {activeTab.value === 'batches' && (
              <div style={{ maxHeight: '550px', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '13px' }}>
                  <thead>
                    <tr>
                      {['文件名', '批次号', '操作人', '总数', '成功', '失败', '导入时间', '操作'].map((h) => (
                        <th
                          key={h}
                          style={{
                            padding: '12px 16px',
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
                    {batches.value.map((b) => {
                      const successRate = b.total_count > 0 ? Math.round((b.success_count / b.total_count) * 100) : 0
                      return (
                        <tr
                          key={b.batch_id}
                          style={{
                            backgroundColor: successRate < 100 ? 'rgba(239,68,68,0.03)' : 'transparent',
                          }}
                        >
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#e2e8f0', fontWeight: 500 }}>{b.filename}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#f59e0b', fontSize: '12px' }}>{b.batch_id}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>{b.username}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#e2e8f0', textAlign: 'center' }}>{b.total_count}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#10b981', textAlign: 'center', fontWeight: 600 }}>{b.success_count}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#ef4444', textAlign: 'center', fontWeight: 600 }}>{b.failed_count}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', color: '#64748b', fontSize: '12px', whiteSpace: 'nowrap' }}>{b.created_at?.slice(0, 19).replace('T', ' ')}</td>
                          <td style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b' }}>
                            <button
                              onClick={() => onNavigate(`/import/${b.batch_id}`)}
                              style={{
                                padding: '4px 12px',
                                borderRadius: '4px',
                                border: '1px solid #f59e0b',
                                backgroundColor: 'transparent',
                                color: '#f59e0b',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              查看详情 →
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                    {batches.value.length === 0 && (
                      <tr>
                        <td colSpan={8} style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                          暂无导入批次记录
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

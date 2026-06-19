import { signal, effect } from '@preact/signals'
import { listAudit, getAuditStats, exportAudit } from '../api.js'

const auditNotes = signal([])
const stats = signal(null)
const loading = signal(false)

export function AuditQuery() {
  effect(() => {
    fetchData()
  })

  async function fetchData() {
    loading.value = true
    try {
      const [auditData, statsData] = await Promise.all([listAudit(), getAuditStats()])
      auditNotes.value = auditData.audit_notes || []
      stats.value = statsData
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

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>审计查询</h2>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>查看批量审计记录和异常原因统计</p>
        </div>
        <button
          onClick={exportAudit}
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
          📤 导出审计记录
        </button>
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
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #334155' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f59e0b', margin: 0 }}>审计记录</h3>
          </div>
          <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
            {auditNotes.value.map((note) => (
              <div
                key={note.id}
                style={{
                  padding: '12px 20px',
                  borderBottom: '1px solid #1e293b',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', color: '#e2e8f0', marginBottom: '2px' }}>{note.content}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {note.batch_id ? `批次：${note.batch_id}` : ''} {note.operator_id ? `操作人：${note.operator_id}` : ''}
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                  {note.created_at?.slice(0, 19).replace('T', ' ')}
                </div>
              </div>
            ))}
            {auditNotes.value.length === 0 && (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>暂无审计记录</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

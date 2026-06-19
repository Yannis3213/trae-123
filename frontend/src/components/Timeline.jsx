export function Timeline({ records }) {
  if (!records || records.length === 0) {
    return <p style={{ color: '#94a3b8', fontSize: '13px' }}>暂无处理记录</p>
  }

  return (
    <div style={{ position: 'relative', paddingLeft: '24px' }}>
      {records.map((r, i) => (
        <div
          key={r.id || i}
          style={{
            position: 'relative',
            paddingBottom: i < records.length - 1 ? '20px' : 0,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '-24px',
              top: '4px',
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: i === records.length - 1 ? '#f59e0b' : '#64748b',
              border: '2px solid #1e293b',
              zIndex: 1,
            }}
          />
          {i < records.length - 1 && (
            <div
              style={{
                position: 'absolute',
                left: '-20px',
                top: '14px',
                width: '2px',
                height: 'calc(100% - 10px)',
                backgroundColor: '#334155',
              }}
            />
          )}
          <div
            style={{
              backgroundColor: '#1e293b',
              borderRadius: '8px',
              padding: '10px 14px',
              border: '1px solid #334155',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#f59e0b' }}>
                {r.action === 'create' ? '创建' : r.action === 'dispatch' ? '调度' : r.action === 'review_submit' ? '提交复核' : r.action === 'confirm' ? '确认办结' : r.action === 'mark_exception' ? '标记异常' : r.action === 'return' ? '退回补正' : r.action}
              </span>
              <span style={{ fontSize: '11px', color: '#64748b' }}>{r.created_at?.slice(0, 19).replace('T', ' ')}</span>
            </div>
            <div style={{ fontSize: '13px', color: '#cbd5e1' }}>{r.remark}</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              {r.operator_name} · {r.role === 'service_staff' ? '客服专员' : r.role === 'dispatcher' ? '师傅调度' : '服务经理'}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

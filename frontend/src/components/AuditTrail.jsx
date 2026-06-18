import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { vouchers as voucherApi } from '../api';

const ACTION_COLORS = {
  '创建': '#3182ce',
  '导入': '#3182ce',
  '更新': '#dd6b20',
  '补正': '#dd6b20',
  '办理': '#38a169',
  '复核': '#805ad5',
  '复核通过': '#38a169',
  '复核退回': '#e53e3e',
  '退回': '#e53e3e',
  '标记异常': '#e53e3e',
  '状态变更': '#805ad5',
};

const styles = {
  timeline: {
    position: 'relative',
    paddingLeft: 24,
  },
  line: {
    position: 'absolute',
    left: 8,
    top: 0,
    bottom: 0,
    width: 2,
    background: '#e2e8f0',
  },
  item: {
    position: 'relative',
    marginBottom: 16,
    paddingLeft: 20,
  },
  dot: (color) => ({
    position: 'absolute',
    left: -20,
    top: 4,
    width: 12,
    height: 12,
    borderRadius: '50%',
    background: color,
    border: '2px solid #fff',
    boxShadow: `0 0 0 2px ${color}40`,
  }),
  time: {
    fontSize: 11,
    color: '#a0aec0',
    marginBottom: 2,
  },
  content: {
    fontSize: 13,
    color: '#4a5568',
  },
  operator: {
    fontWeight: 600,
    color: '#2d3748',
  },
  action: (color) => ({
    display: 'inline-block',
    fontSize: 11,
    padding: '1px 8px',
    borderRadius: 10,
    background: color + '20',
    color,
    fontWeight: 600,
    marginLeft: 6,
  }),
  statusChange: {
    fontSize: 12,
    color: '#718096',
    marginTop: 2,
  },
  remark: {
    fontSize: 12,
    color: '#718096',
    marginTop: 2,
    fontStyle: 'italic',
  },
  empty: {
    textAlign: 'center',
    color: '#a0aec0',
    padding: 20,
    fontSize: 13,
  },
};

export default function AuditTrail({ voucherId }) {
  const [trail, setTrail] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await voucherApi.getAuditTrail(voucherId);
        setTrail(data.items || data || []);
      } catch {} finally {
        setLoading(false);
      }
    };
    load();
  }, [voucherId]);

  if (loading) return <div style={styles.empty}>加载中...</div>;
  if (trail.length === 0) return <div style={styles.empty}>暂无操作记录</div>;

  return (
    <div style={styles.timeline}>
      <div style={styles.line} />
      {trail.map((item, i) => {
        const color = ACTION_COLORS[item.action] || '#a0aec0';
        const label = item.action;
        return (
          <div style={styles.item} key={i}>
            <div style={styles.dot(color)} />
            <div style={styles.time}>{item.created_at || item.timestamp || item.time}</div>
            <div style={styles.content}>
              <span style={styles.operator}>{item.operator_name || item.operator || '系统'}</span>
              {item.operator_role && <span style={{ fontSize: 11, color: '#a0aec0', marginLeft: 4 }}>({item.operator_role})</span>}
              <span style={styles.action(color)}>{label}</span>
            </div>
            {item.old_status && item.new_status && (
              <div style={styles.statusChange}>
                {item.old_status} → {item.new_status}
              </div>
            )}
            {item.remark && (
              <div style={styles.remark}>备注：{item.remark}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

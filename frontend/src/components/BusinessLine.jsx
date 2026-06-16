export default function BusinessLine({ complaint, user }) {
  const steps = [
    { key: 'register', name: '投诉登记', desc: '登记员发起补正确认',
      icon: '📝',
      done: !!complaint.register_time,
      active: user?.role === 'registrar' && complaint.status === '待分派'
    },
    { key: 'verify', name: '过程核验', desc: '审核主管办理转办',
      icon: '✅',
      done: !!complaint.verify_time,
      active: user?.role === 'supervisor' && (complaint.status === '待分派' || complaint.status === '已转办')
    },
    { key: 'archive', name: '复核归档', desc: '复核负责人回访归档',
      icon: '📁',
      done: !!complaint.archive_time,
      active: user?.role === 'reviewer' && complaint.status === '已转办'
    }
  ];

  return (
    <div class="section">
      <div class="section-header">
        <div class="section-title">
          <span class="section-icon">🛤️</span>
          三条业务线流程
        </div>
        <div class="action-group">
          <span class={`status-badge status-${complaint.status}`}>{complaint.status}</span>
        </div>
      </div>
      <div class="section-body">
        <div class="business-line">
          {steps.map((s, idx) => {
            let cls = 'business-step';
            if (s.done) cls += ' done';
            else if (s.active) cls += ' active';
            return (
              <div class={cls}>
                <div class="step-circle">{s.done ? '✓' : idx + 1}</div>
                <div class="step-name">{s.icon} {s.name}</div>
                <div class="step-desc">{s.desc}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

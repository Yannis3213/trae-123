import { Show } from 'solid-js';

export function StatusBadge({ status }) {
  const map = {
    pending_sign: { class: 'pending', text: '待签收' },
    exception_return: { class: 'exception', text: '异常回传' },
    signed_completed: { class: 'completed', text: '签收完成' },
  };
  const cfg = map[status] || { class: '', text: status };
  return <span class={`badge ${cfg.class}`}>{cfg.text}</span>;
}

export function WarningBadge({ level }) {
  const map = {
    normal: { class: 'warn-normal', text: '正常' },
    warn: { class: 'warn-warn', text: '预警' },
    danger: { class: 'warn-danger', text: '紧急' },
  };
  const cfg = map[level] || { class: '', text: level };
  return <span class={`badge ${cfg.class}`}>{cfg.text}</span>;
}

export function RoleBadge({ role }) {
  const map = {
    meeting_registrar: { class: 'role-reception', text: '前厅接待' },
    meeting_auditor: { class: 'role-housemaster', text: '客房主管' },
    group_reviewer: { class: 'role-manager', text: '值班经理' },
  };
  const cfg = map[role] || { class: '', text: role };
  return <span class={`badge ${cfg.class}`}>{cfg.text}</span>;
}

export function ExceptionBadge({ type }) {
  if (!type) return <span>-</span>;
  const map = {
    missing_material: { class: 'exception-missing', text: '缺材料' },
    overdue: { class: 'exception-overdue', text: '逾期' },
    returned: { class: 'exception-returned', text: '退回' },
    concurrency_conflict: { class: 'exception-concurrency', text: '并发冲突' },
  };
  const cfg = map[type] || { class: '', text: type };
  return <span class={`badge ${cfg.class}`}>{cfg.text}</span>;
}

export function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div class="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">{title}</div>
          <button class="modal-close" onClick={onClose}>×</button>
        </div>
        <div class="modal-body">{children}</div>
        <Show when={footer}>
          <div class="modal-footer">{footer}</div>
        </Show>
      </div>
    </div>
  );
}

export function Pagination({ page, perPage, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const p = page;
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= p - 2 && i <= p + 2)) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...');
    }
  }
  return (
    <div class="pagination">
      <div class="pagination-info">共 {total} 条，第 {p}/{totalPages} 页</div>
      <button class="page-btn" disabled={p === 1} onClick={() => onPageChange(p - 1)}>上一页</button>
      {pages.map((x, idx) =>
        x === '...'
          ? <span key={`e${idx}`} style={{ padding: '0 4px', color: '#8c8c8c' }}>...</span>
          : <button
              key={x}
              class={`page-btn ${x === p ? 'active' : ''}`}
              onClick={() => onPageChange(x)}
            >{x}</button>
      )}
      <button class="page-btn" disabled={p === totalPages} onClick={() => onPageChange(p + 1)}>下一页</button>
    </div>
  );
}

export function formatTime(iso) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  } catch { return iso; }
}

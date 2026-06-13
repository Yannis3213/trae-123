import React from 'react';
import { STATUS_MAP, ROLE_MAP, ATTCH_CAT, type User, type RoleInfo, type StatsResult, type RecordListItem, type WarnInfo, warnColor, statusColor, fmtDate, type EvidenceSummary } from '../types';

export const panelStyle: React.CSSProperties = {
  background: '#fff', borderRadius: 10, boxShadow: '0 1px 3px rgba(0,0,0,.05)',
  marginBottom: 16, border: '1px solid #e5e7eb', overflow: 'hidden',
};

export const secTitle: React.CSSProperties = {
  padding: '14px 20px', borderBottom: '1px solid #e5e7eb',
  fontSize: 14, fontWeight: 600, color: '#111827',
  background: '#f9fafb',
};

export function tabBtnStyle(active: boolean): React.CSSProperties {
  return {
    padding: '8px 18px', border: 'none', borderRadius: 6,
    background: active ? '#2563eb' : '#374151',
    color: '#fff', fontSize: 14, fontWeight: 500, cursor: 'pointer',
  };
}

export function Header({ curUserId, users, onUser, tab, onTab, curUser }: any) {
  return (
    <div style={{
      background: 'linear-gradient(135deg,#1f2937 0%,#111827 100%)',
      padding: '14px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      borderBottom: '3px solid #2563eb', boxShadow: '0 2px 8px rgba(0,0,0,.1)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{
          width: 42, height: 42, borderRadius: 10,
          background: 'linear-gradient(135deg,#2563eb,#7c3aed)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontSize: 22, fontWeight: 700,
        }}>医</div>
        <div>
          <div style={{ color: '#fff', fontSize: 18, fontWeight: 600, letterSpacing: 1 }}>
            中医馆 · 月底集中处理复诊记录系统
          </div>
          <div style={{ color: '#94a3b8', fontSize: 12, marginTop: 2 }}>
            门诊复诊接力处理 · 全流程留痕 · 证据链可追溯
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => onTab('records')} style={tabBtnStyle(tab === 'records')}>📋 复诊记录</button>
        <button onClick={() => onTab('warnings')} style={tabBtnStyle(tab === 'warnings')}>🚨 到期预警</button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {curUser && (
          <div style={{ textAlign: 'right' }}>
            <div style={{ color: '#e5e7eb', fontSize: 13, fontWeight: 500 }}>当前：{curUser.name}</div>
            <div style={{ color: '#94a3b8', fontSize: 11 }}>{ROLE_MAP[curUser.role] || curUser.role}</div>
          </div>
        )}
        <select
          value={curUserId}
          onChange={(e) => onUser(e.target.value)}
          style={{
            padding: '8px 12px', borderRadius: 6, border: '1px solid #374151',
            background: '#111827', color: '#fff', fontSize: 13, outline: 'none', cursor: 'pointer',
          }}
        >
          {users.map((u: User) => (
            <option key={u.id} value={u.id}>
              切换为：{u.name} · {ROLE_MAP[u.role] || u.role}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function WarnTag({ level, n }: { level: string; n: number }) {
  const labels: Record<string, string> = { NORMAL: '正常', NEAR: '临期', OVERDUE: '逾期' };
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 10px', borderRadius: 999,
      background: warnColor(level) + '18',
      color: warnColor(level),
      fontSize: 12, fontWeight: 600,
      border: `1px solid ${warnColor(level)}40`,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: warnColor(level) }} />
      {labels[level]}：{n}
    </div>
  );
}

export function StatsPanel({ stats, role }: { stats: StatsResult | null; role: string }) {
  if (!stats) return <div style={panelStyle}><div style={{ padding: 20, color: '#94a3b8' }}>加载中...</div></div>;
  const cards = [
    { k: 'total', label: '全部', v: stats.total, c: '#111827' },
    { k: 'draft', label: '待提交', v: stats.draft, c: '#6b7280' },
    { k: 'pending_review', label: '待审核', v: stats.pending_review, c: '#2563eb' },
    { k: 'resubmitted', label: '重新提交', v: stats.resubmitted, c: '#7c3aed' },
    { k: 'pending_approval', label: '待复核', v: stats.pending_approval, c: '#f59e0b' },
    { k: 'returned', label: '已退回', v: stats.returned, c: '#dc2626' },
    { k: 'archived', label: '已归档', v: stats.archived, c: '#10b981' },
    { k: 'overdue', label: '已逾期', v: stats.overdue, c: '#991b1b' },
  ];
  return (
    <div style={{ ...panelStyle, padding: '16px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: '#111827' }}>
          数据概览 · 当前角色：<span style={{ color: '#2563eb' }}>{ROLE_MAP[role] || role}</span>
        </div>
        <div style={{ display: 'flex', gap: 18 }}>
          <WarnTag level="NORMAL" n={stats.warn_normal} />
          <WarnTag level="NEAR" n={stats.warn_near} />
          <WarnTag level="OVERDUE" n={stats.warn_overdue} />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 10 }}>
        {cards.map((c) => (
          <div key={c.k} style={{
            padding: '14px 12px', borderRadius: 8, border: '1px solid #e5e7eb',
            background: '#fafafa', textAlign: 'center',
          }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: c.c, lineHeight: 1.2 }}>{c.v}</div>
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function inputStyle(w = 140): React.CSSProperties {
  return {
    padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6,
    background: '#fff', fontSize: 13, outline: 'none', minWidth: w,
  };
}

function btnStyle(t: 'primary' | 'default' | 'warning' | 'danger'): React.CSSProperties {
  const map: any = {
    primary: { bg: '#2563eb', c: '#fff' },
    default: { bg: '#e5e7eb', c: '#374151' },
    warning: { bg: '#f59e0b', c: '#fff' },
    danger: { bg: '#dc2626', c: '#fff' },
  };
  return {
    padding: '7px 14px', border: 'none', borderRadius: 6, cursor: 'pointer',
    fontSize: 13, fontWeight: 500, background: map[t].bg, color: map[t].c,
  };
}

function thStyle(w?: number): React.CSSProperties {
  return {
    padding: '10px 12px', textAlign: 'left',
    borderBottom: '2px solid #e5e7eb',
    fontWeight: 600, color: '#374151',
    fontSize: 12, whiteSpace: 'nowrap',
    width: w ? `${w}px` : undefined,
  };
}

function tdStyle(): React.CSSProperties {
  return { padding: '12px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'top' };
}

export function RecordsView(props: any) {
  const {
    records, total, loading, curRole,
    onOpen, selectedIds, toggleSel, toggleAll,
    filterStatus, setFilterStatus,
    filterKeyword, setFilterKeyword,
    filterWarn, setFilterWarn,
    onRefresh, onOpenBatch, onOpenCreate, onOpenOverdue,
  } = props;

  const availableFilters = [
    { v: '', l: '全部状态' },
    { v: 'DRAFT', l: STATUS_MAP.DRAFT },
    { v: 'PENDING_REVIEW', l: STATUS_MAP.PENDING_REVIEW },
    { v: 'RESUBMITTED', l: STATUS_MAP.RESUBMITTED },
    { v: 'PENDING_APPROVAL', l: STATUS_MAP.PENDING_APPROVAL },
    { v: 'RETURNED', l: STATUS_MAP.RETURNED },
    { v: 'OVERDUE', l: STATUS_MAP.OVERDUE },
    { v: 'ARCHIVED', l: STATUS_MAP.ARCHIVED },
  ];

  const odueList = records.filter((r: RecordListItem) => r.record.status === 'OVERDUE');
  const sideApmt = records.filter((r: RecordListItem) => (r.record.status === 'PENDING_REVIEW' || r.record.status === 'RESUBMITTED'));
  const sideCourse = records.filter((r: RecordListItem) => r.record.status === 'PENDING_APPROVAL');
  const sidePresc = [...sideApmt, ...sideCourse].filter((_, i) => i < 8);

  const allToggleableIds = records
    .filter((r: RecordListItem) => ['DRAFT', 'RETURNED', 'PENDING_REVIEW', 'RESUBMITTED', 'PENDING_APPROVAL', 'OVERDUE'].includes(r.record.status))
    .map((x: RecordListItem) => x.record.id);
  const allSelected = allToggleableIds.length > 0 && allToggleableIds.every((i) => selectedIds.has(i));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 16 }}>
      <div style={panelStyle}>
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#111827' }}>复诊记录队列</div>
            <span style={{ color: '#94a3b8' }}>共 {total} 条</span>
            {selectedIds.size > 0 && <span style={{ color: '#2563eb', fontWeight: 600 }}>已选 {selectedIds.size}</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              placeholder="搜索患者/诊断..."
              value={filterKeyword}
              onChange={(e) => setFilterKeyword(e.target.value)}
              style={inputStyle(160)}
            />
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={inputStyle()}>
              {availableFilters.map((f) => <option key={f.v} value={f.v}>{f.l}</option>)}
            </select>
            <select value={filterWarn} onChange={(e) => setFilterWarn(e.target.value)} style={inputStyle()}>
              <option value="">全部预警</option>
              <option value="NORMAL">正常</option>
              <option value="NEAR">临期</option>
              <option value="OVERDUE">逾期</option>
            </select>
            <button onClick={onRefresh} style={btnStyle('default')}>🔄 刷新</button>
            {curRole === 'REGISTRAR' && <button onClick={onOpenCreate} style={btnStyle('primary')}>+ 新建登记</button>}
            {selectedIds.size > 0 && (
              <button onClick={onOpenBatch} style={btnStyle('warning')}>批量处理 ({selectedIds.size})</button>
            )}
            {curRole === 'REVIEWER' && odueList.length > 0 && (
              <button onClick={onOpenOverdue} style={btnStyle('danger')}>批量逾期推进 ({odueList.length})</button>
            )}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f9fafb' }}>
                <th style={thStyle(40)}>
                  <input
                    type="checkbox" checked={allSelected}
                    onChange={() => {
                      if (toggleAll) toggleAll();
                      else {
                        if (allSelected) {
                          allToggleableIds.forEach((id) => toggleSel(id));
                        } else {
                          allToggleableIds.forEach((id) => { if (!selectedIds.has(id)) toggleSel(id); });
                        }
                      }
                    }}
                  />
                </th>
                <th style={thStyle()}>编号 / 患者</th>
                <th style={thStyle()}>诊断 / 方案</th>
                <th style={thStyle()}>下次复诊</th>
                <th style={thStyle()}>状态</th>
                <th style={thStyle()}>预警</th>
                <th style={thStyle()}>证据</th>
                <th style={thStyle()}>处理人</th>
                <th style={thStyle()}>版本 / 时间</th>
                <th style={thStyle()}>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>加载中...</td></tr>}
              {!loading && records.length === 0 && <tr><td colSpan={10} style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>暂无数据</td></tr>}
              {records.map((r: RecordListItem) => (
                <RecRow key={r.record.id} r={r}
                  checked={selectedIds.has(r.record.id)}
                  onToggle={() => toggleSel(r.record.id)}
                  onOpen={() => onOpen(r.record.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <SidePanel title="📅 复诊预约证据" records={sideApmt.slice(0, 6)} tip="接诊助理查看" color="#2563eb" cat="APPOINTMENT" onOpen={onOpen} />
        <SidePanel title="💊 疗程记录证据" records={sideCourse.slice(0, 6)} tip="坐诊医师查看" color="#7c3aed" cat="COURSE" onOpen={onOpen} />
        <SidePanel title="💉 处方/回访" records={sidePresc.slice(0, 8)} tip="药房管理员查看" color="#10b981" cat="PRESCRIPTION" onOpen={onOpen} />
      </div>
    </div>
  );
}

function RecRow({ r, checked, onToggle, onOpen }: { r: RecordListItem; checked: boolean; onToggle: () => void; onOpen: () => void }) {
  const c = r.record;
  const canToggle = ['DRAFT', 'RETURNED', 'PENDING_REVIEW', 'RESUBMITTED', 'PENDING_APPROVAL', 'OVERDUE'].includes(c.status);
  return (
    <tr style={{ borderBottom: '1px solid #f1f5f9', transition: 'background .15s', cursor: 'pointer' }}
      onMouseEnter={(e) => (e.currentTarget.style.background = '#f9fafb')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
      onDoubleClick={onOpen}
    >
      <td style={tdStyle()} onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={checked} onChange={onToggle} disabled={!canToggle} />
      </td>
      <td style={tdStyle()}>
        <div>
          <div style={{ fontWeight: 600, color: '#111827', cursor: 'pointer' }} onClick={onOpen}>{c.id}</div>
          <div style={{ color: '#374151', marginTop: 2 }}>
            {c.patient_name}
            {c.contact_phone && <span style={{ color: '#94a3b8', marginLeft: 6, fontSize: 11 }}>{c.contact_phone}</span>}
          </div>
        </div>
      </td>
      <td style={tdStyle()}>
        <div style={{ color: '#111827', fontSize: 13 }}>{c.initial_diagnosis}</div>
        <div style={{
          color: '#6b7280', fontSize: 11, marginTop: 2,
          maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }} title={c.follow_up_plan}>{c.follow_up_plan}</div>
      </td>
      <td style={tdStyle()}>{c.next_follow_up_date}</td>
      <td style={tdStyle()}>
        <span style={{
          display: 'inline-block', padding: '2px 8px', borderRadius: 4,
          fontSize: 11, color: '#fff', background: statusColor(c.status),
        }}>{STATUS_MAP[c.status] || c.status}</span>
        {(c.return_count > 0 || c.resubmit_count > 0) && (
          <div style={{ marginTop: 4, fontSize: 11, color: '#94a3b8' }}>
            {c.return_count > 0 && <span style={{ marginRight: 6 }}>退{c.return_count}</span>}
            {c.resubmit_count > 0 && <span>重{c.resubmit_count}</span>}
          </div>
        )}
      </td>
      <td style={tdStyle()}>
        {r.warn ? (
          <div>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '2px 8px', borderRadius: 4,
              fontSize: 11, color: warnColor(r.warn.level),
              background: warnColor(r.warn.level) + '18',
              border: `1px solid ${warnColor(r.warn.level)}40`,
            }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: warnColor(r.warn.level) }} />
              {r.warn.label}
              {r.warn.days_left >= 0 ? ` ${r.warn.days_left}天` : ''}
            </span>
            <div style={{ color: '#6b7280', fontSize: 11, marginTop: 2 }}>{r.warn.deadline_type}</div>
          </div>
        ) : <span style={{ color: '#cbd5e1' }}>-</span>}
      </td>
      <td style={tdStyle()}>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', maxWidth: 120 }}>
          {[
            ['APPOINTMENT', r.evidence.has_appointment],
            ['COURSE', r.evidence.has_course],
            ['PRESCRIPTION', r.evidence.has_prescription],
            ['FOLLOWUP_EFFECT', r.evidence.has_followup_effect],
          ].map(([k, v]: any) => (
            <span key={k as string} title={ATTCH_CAT[k as string]} style={{
              width: 18, height: 18, borderRadius: 3,
              background: v ? '#10b98122' : '#fee2e2',
              color: v ? '#059669' : '#dc2626',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 10, fontWeight: 700,
            }}>
              {v ? '✓' : '×'}
            </span>
          ))}
        </div>
      </td>
      <td style={tdStyle()}>
        <div style={{ color: '#111827' }}>
          {c.current_responsible_role ? ROLE_MAP[c.current_responsible_role] : '-'}
        </div>
        <div style={{ color: '#94a3b8', fontSize: 11 }}>{c.current_handler || '-'}</div>
      </td>
      <td style={tdStyle()}>
        <div style={{ color: '#374151', fontWeight: 500 }}>v{c.version}</div>
        <div style={{ color: '#94a3b8', fontSize: 11 }}>{fmtDate(c.updated_at)}</div>
      </td>
      <td style={tdStyle()}>
        <button onClick={onOpen} style={{
          border: 'none', background: 'none', color: '#2563eb', cursor: 'pointer',
          fontSize: 13, padding: 0, fontWeight: 500,
        }}>详情处理 →</button>
      </td>
    </tr>
  );
}

function SidePanel({ title, records, tip, color, onOpen }: any) {
  return (
    <div style={{ ...panelStyle, padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 600, color: '#111827', fontSize: 13 }}>{title}</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{tip}</div>
        </div>
        <span style={{ fontSize: 11, color, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: color + '18' }}>
          {records.length}
        </span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {records.length === 0 && <div style={{ color: '#cbd5e1', fontSize: 12, padding: 16, textAlign: 'center' }}>暂无数据</div>}
        {records.map((r: RecordListItem) => (
          <div key={r.record.id} onClick={() => onOpen(r.record.id)} style={{
            padding: '10px 12px', borderRadius: 6, border: '1px solid #f1f5f9', cursor: 'pointer',
            ':hover': { background: '#f9fafb' },
            transition: 'all .15s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#f9fafb')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 600, color: '#111827', fontSize: 12 }}>{r.record.patient_name}</div>
              <span style={{
                fontSize: 10, padding: '1px 6px', borderRadius: 3, color: '#fff',
                background: statusColor(r.record.status),
              }}>{STATUS_MAP[r.record.status]}</span>
            </div>
            <div style={{ color: '#6b7280', fontSize: 11, marginTop: 3, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 150 }}>{r.record.initial_diagnosis}</span>
              <span style={{ color: '#94a3b8' }}>{r.record.next_follow_up_date.slice(5)}</span>
            </div>
            <div style={{ marginTop: 4, display: 'flex', gap: 3, flexWrap: 'wrap' }}>
              {r.evidence?.has_appointment && <Tag c="#2563eb">预</Tag>}
              {r.evidence?.has_course && <Tag c="#7c3aed">疗</Tag>}
              {r.evidence?.has_followup_effect && <Tag c="#10b981">回</Tag>}
              {r.evidence?.has_prescription && <Tag c="#f59e0b">方</Tag>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Tag({ children, c }: any) {
  return <span style={{
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    padding: '0 4px', borderRadius: 2, background: c + '22',
    color: c, fontSize: 10, fontWeight: 600,
  }}>{children}</span>;
}

export function WarningsView({ warnings, onOpen }: any) {
  const groups = {
    OVERDUE: warnings.filter((w: any) => w.warn_level === 'OVERDUE'),
    NEAR: warnings.filter((w: any) => w.warn_level === 'NEAR'),
    NORMAL: warnings.filter((w: any) => w.warn_level === 'NORMAL'),
  };
  return (
    <div style={panelStyle}>
      <div style={{ padding: 16, borderBottom: '1px solid #e5e7eb' }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: '#111827' }}>到期预警队列</div>
        <div style={{ color: '#6b7280', fontSize: 12, marginTop: 4 }}>按责任人计算节点超时，🔴逾期 🟠临期 🟢正常</div>
      </div>
      <div style={{ padding: 16, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        {(['OVERDUE', 'NEAR', 'NORMAL'] as const).map((k) => (
          <div key={k} style={{
            border: `2px solid ${warnColor(k)}55`,
            borderRadius: 10, padding: 16,
            background: warnColor(k) + '0a',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ color: warnColor(k), fontWeight: 700, fontSize: 16 }}>
                {k === 'OVERDUE' ? '🔴 已逾期' : k === 'NEAR' ? '🟠 临期' : '🟢 正常'}
              </span>
              <span style={{ fontSize: 20, fontWeight: 800, color: warnColor(k) }}>{groups[k].length}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 560, overflowY: 'auto' }}>
              {groups[k].map((w: any) => (
                <div key={w.record_id} onClick={() => onOpen(w.record_id)} style={{
                  padding: 10, borderRadius: 6, background: '#fff', border: '1px solid #e5e7eb', cursor: 'pointer',
                  transition: 'all .15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-1px)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'none')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontWeight: 600, color: '#111827', fontSize: 13 }}>{w.patient_name}</div>
                    <span style={{
                      fontSize: 10, padding: '1px 6px', borderRadius: 3,
                      background: statusColor(w.status), color: '#fff',
                    }}>{w.status_label}</span>
                  </div>
                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>{w.record_id}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11 }}>
                    <span style={{ color: '#94a3b8' }}>{w.current_responsible_name || '-'}</span>
                    <span style={{ color: warnColor(k), fontWeight: 600 }}>
                      {k === 'OVERDUE' ? `逾期 ${Math.abs(w.days_left)} 天` : `剩余 ${w.days_left} 天`}
                    </span>
                  </div>
                </div>
              ))}
              {groups[k].length === 0 && <div style={{ color: '#cbd5e1', fontSize: 12, textAlign: 'center', padding: 20 }}>无</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

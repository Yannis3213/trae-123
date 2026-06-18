import { useEffect, useState } from 'react';
import {
  getWorkOrder,
  transitionStatus,
  addAuditNote,
  statusLabelMap,
  stageLabelMap,
  roleLabelMap,
  getStoredUser,
  type WorkOrderDetailResponse,
  type DiffField,
  type StatusFlowLog,
  type AuditNote,
  type VersionControl,
} from '../lib/api';

interface Props {
  workOrderId: string;
}

const evidenceCardLabels: Record<string, string> = {
  after_sale_arbitration: '售后仲裁',
  evidence_collection: '证据收集',
  compensation_confirm: '赔付确认',
};

const noteTypeLabels: Record<string, string> = {
  status_change: '状态变更',
  general: '一般备注',
  correction: '补正备注',
  review: '审核备注',
};

const noteTypeColors: Record<string, string> = {
  status_change: 'var(--color-primary)',
  general: 'var(--color-gray-500)',
  correction: 'var(--color-secondary)',
  review: 'var(--color-warning)',
};

export default function WorkOrderDetail({ workOrderId }: Props) {
  const [detail, setDetail] = useState<WorkOrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [noteContent, setNoteContent] = useState('');
  const [noteType, setNoteType] = useState('general');
  const [transitionRemark, setTransitionRemark] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const currentUser = getStoredUser();

  useEffect(() => {
    loadDetail();
  }, [workOrderId]);

  async function loadDetail() {
    try {
      setLoading(true);
      setError('');
      const data = await getWorkOrder(workOrderId);
      setDetail(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  async function handleTransition(toStatus: string) {
    if (!currentUser) {
      alert('请先登录');
      return;
    }
    if (!confirm(`确认将工单状态变更为「${statusLabelMap[toStatus] || toStatus}」？`)) return;

    try {
      setActionLoading(true);
      await transitionStatus(workOrderId, toStatus, currentUser.id, transitionRemark || undefined);
      setTransitionRemark('');
      await loadDetail();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAddNote() {
    if (!currentUser) {
      alert('请先登录');
      return;
    }
    if (!noteContent.trim()) return;

    try {
      setActionLoading(true);
      await addAuditNote(workOrderId, noteType, noteContent.trim(), currentUser.id);
      setNoteContent('');
      setNoteType('general');
      await loadDetail();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : '添加备注失败');
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '60px', color: 'var(--color-gray-400)' }}>加载中...</div>;
  }

  if (error || !detail) {
    return (
      <div style={{ textAlign: 'center', padding: '60px' }}>
        <p style={{ color: 'var(--color-danger)', marginBottom: '12px' }}>{error || '工单不存在'}</p>
        <button className="btn btn-primary" onClick={loadDetail}>重新加载</button>
      </div>
    );
  }

  const { order, diff_fields, flow_logs, audit_notes, versions } = detail;

  function getAvailableTransitions(): { to: string; label: string; variant: string }[] {
    const transitions: { to: string; label: string; variant: string }[] = [];
    const role = currentUser?.role || '';

    if (order.status === 'pending_submit') {
      if (role === 'supervisor' || role === 'reviewer') {
        transitions.push({ to: 'returned', label: '退回工单', variant: 'btn-danger' });
      }
    }
    if (order.status === 'returned') {
      if (role === 'registrar') {
        transitions.push({ to: 'resubmitted', label: '补正提交', variant: 'btn-success' });
      }
    }
    if (order.status === 'resubmitted') {
      if (role === 'supervisor' || role === 'reviewer') {
        transitions.push({ to: 'returned', label: '退回工单', variant: 'btn-danger' });
      }
    }
    return transitions;
  }

  const transitions = getAvailableTransitions();

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <a href="/work-orders" style={{ fontSize: '14px', color: 'var(--color-primary)', textDecoration: 'none' }}>
            ← 返回列表
          </a>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-gray-900)', marginTop: '8px' }}>
            工单 {order.order_no}
          </h2>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className={`badge badge-${order.status}`} style={{ fontSize: '14px', padding: '4px 14px' }}>
            {statusLabelMap[order.status] || order.status}
          </span>
          <span className={`badge badge-${order.stage}`} style={{ fontSize: '14px', padding: '4px 14px' }}>
            {stageLabelMap[order.stage] || order.stage}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
        <div className="card">
          <div className="card-header">工单基本信息</div>
          <div className="card-body">
            <InfoRow label="工单号" value={order.order_no} />
            <InfoRow label="商家名称" value={order.merchant_name} />
            <InfoRow label="商家ID" value={order.merchant_id} />
            <InfoRow label="订单金额" value={`¥${order.order_amount.toLocaleString()}`} />
            <InfoRow label="争议类型" value={order.dispute_type} />
            <InfoRow label="当前处理人角色" value={roleLabelMap[order.current_handler_role] || order.current_handler_role} />
            <InfoRow label="当前阶段" value={stageLabelMap[order.stage] || order.stage} />
            <InfoRow label="导入来源" value={order.import_source || '-'} />
            <InfoRow label="线上记录" value={order.online_record || '-'} />
            <InfoRow label="截止日期" value={order.deadline || '-'} />
            <InfoRow
              label="逾期状态"
              value={order.is_overdue ? '⚠️ 已逾期' : '正常'}
              valueStyle={order.is_overdue ? { color: 'var(--color-danger)', fontWeight: 600 } : undefined}
            />
            <InfoRow
              label="证据状态"
              value={order.missing_evidence ? '⚠️ 缺少证据' : '证据齐全'}
              valueStyle={order.missing_evidence ? { color: 'var(--color-warning)', fontWeight: 600 } : undefined}
            />
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {(['after_sale_arbitration', 'evidence_collection', 'compensation_confirm'] as const).map((key) => {
              const rawValue = order[key];
              const isExpanded = expandedCard === key;
              return (
                <div
                  key={key}
                  className="card"
                  style={{ cursor: 'pointer', transition: 'var(--transition)' }}
                  onClick={() => setExpandedCard(isExpanded ? null : key)}
                >
                  <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{evidenceCardLabels[key]}</span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {rawValue ? (
                        <span className="badge badge-resubmitted" style={{ fontSize: '11px' }}>已填写</span>
                      ) : (
                        <span className="badge badge-returned" style={{ fontSize: '11px' }}>未填写</span>
                      )}
                      <span style={{ fontSize: '12px', color: 'var(--color-gray-400)' }}>
                        {isExpanded ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="card-body" style={{ fontSize: '14px', color: 'var(--color-gray-600)', whiteSpace: 'pre-wrap', maxHeight: '200px', overflow: 'auto' }}>
                      {rawValue || '暂无内容'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {order.has_diff && diff_fields.length > 0 && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <div className="card-header">
            <span style={{ color: '#c2410c' }}>🔄 差异字段对比</span>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>字段</th>
                  <th>导入值</th>
                  <th>线上值</th>
                </tr>
              </thead>
              <tbody>
                {diff_fields.map((df: DiffField, idx: number) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600 }}>{df.field}</td>
                    <td style={{ color: '#c2410c', fontFamily: 'monospace' }}>{String(df.import_value)}</td>
                    <td style={{ color: 'var(--color-primary)', fontFamily: 'monospace' }}>{String(df.online_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
        <div className="card">
          <div className="card-header">状态流转时间线</div>
          <div className="card-body">
            {flow_logs.length === 0 ? (
              <p style={{ color: 'var(--color-gray-400)', textAlign: 'center' }}>暂无流转记录</p>
            ) : (
              <div style={{ position: 'relative', paddingLeft: '24px' }}>
                <div style={{
                  position: 'absolute',
                  left: '7px',
                  top: '8px',
                  bottom: '8px',
                  width: '2px',
                  background: 'var(--color-gray-200)',
                }} />
                {flow_logs.map((log: StatusFlowLog, idx: number) => (
                  <div key={log.id} style={{ position: 'relative', paddingBottom: idx < flow_logs.length - 1 ? '20px' : '0' }}>
                    <div style={{
                      position: 'absolute',
                      left: '-21px',
                      top: '6px',
                      width: '12px',
                      height: '12px',
                      borderRadius: '50%',
                      background: idx === flow_logs.length - 1 ? 'var(--color-primary)' : 'var(--color-gray-300)',
                      border: '2px solid white',
                      boxShadow: '0 0 0 2px var(--color-gray-200)',
                    }} />
                    <div style={{ fontSize: '14px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--color-gray-800)' }}>
                        {log.from_status ? `${statusLabelMap[log.from_status] || log.from_status}` : '创建'}
                        {' → '}
                        {statusLabelMap[log.to_status] || log.to_status}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-gray-500)', marginTop: '2px' }}>
                        操作人：{log.operator_name}（{roleLabelMap[log.operator_role] || log.operator_role}）
                      </div>
                      {log.remark && (
                        <div style={{ fontSize: '12px', color: 'var(--color-gray-500)', marginTop: '2px' }}>
                          备注：{log.remark}
                        </div>
                      )}
                      <div style={{ fontSize: '11px', color: 'var(--color-gray-400)', marginTop: '2px' }}>
                        {new Date(log.created_at).toLocaleString('zh-CN')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">审核备注</div>
          <div className="card-body">
            {audit_notes.length === 0 ? (
              <p style={{ color: 'var(--color-gray-400)', textAlign: 'center' }}>暂无备注</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '360px', overflow: 'auto' }}>
                {audit_notes.map((note: AuditNote) => (
                  <div
                    key={note.id}
                    style={{
                      padding: '12px',
                      background: 'var(--color-gray-50)',
                      borderRadius: '6px',
                      borderLeft: `3px solid ${noteTypeColors[note.note_type] || 'var(--color-gray-300)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '1px 8px',
                          borderRadius: '10px',
                          background: `${noteTypeColors[note.note_type] || 'var(--color-gray-300)'}20`,
                          color: noteTypeColors[note.note_type] || 'var(--color-gray-500)',
                        }}
                      >
                        {noteTypeLabels[note.note_type] || note.note_type}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--color-gray-400)' }}>
                        {note.operator_name} · {new Date(note.created_at).toLocaleString('zh-CN')}
                      </span>
                    </div>
                    <div style={{ fontSize: '14px', color: 'var(--color-gray-700)' }}>{note.content}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="card-header">版本历史</div>
        <div className="card-body" style={{ padding: 0 }}>
          {versions.length === 0 ? (
            <p style={{ color: 'var(--color-gray-400)', textAlign: 'center', padding: '20px' }}>暂无版本记录</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>版本</th>
                  <th>快照</th>
                  <th>操作人ID</th>
                  <th>创建时间</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v: VersionControl) => (
                  <tr key={v.id}>
                    <td style={{ fontWeight: 600 }}>V{v.version}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px', maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.snapshot}
                    </td>
                    <td>{v.operator_id}</td>
                    <td style={{ fontSize: '12px', color: 'var(--color-gray-500)' }}>
                      {new Date(v.created_at).toLocaleString('zh-CN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        <div className="card">
          <div className="card-header">状态操作</div>
          <div className="card-body">
            {transitions.length === 0 ? (
              <p style={{ color: 'var(--color-gray-400)', textAlign: 'center' }}>
                当前状态「{statusLabelMap[order.status] || order.status}」下无可用操作
              </p>
            ) : (
              <div>
                <div className="form-group">
                  <label className="form-label">操作备注</label>
                  <textarea
                    className="form-input"
                    placeholder="输入操作备注（可选）"
                    value={transitionRemark}
                    onChange={(e) => setTransitionRemark(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {transitions.map((t) => (
                    <button
                      key={t.to}
                      className={`btn ${t.variant}`}
                      disabled={actionLoading}
                      onClick={() => handleTransition(t.to)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">添加审核备注</div>
          <div className="card-body">
            <div className="form-group">
              <label className="form-label">备注类型</label>
              <select className="form-select" value={noteType} onChange={(e) => setNoteType(e.target.value)}>
                <option value="general">一般备注</option>
                <option value="correction">补正备注</option>
                <option value="review">审核备注</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">备注内容</label>
              <textarea
                className="form-input"
                placeholder="输入备注内容"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
              />
            </div>
            <button
              className="btn btn-primary"
              disabled={actionLoading || !noteContent.trim()}
              onClick={handleAddNote}
            >
              提交备注
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, valueStyle }: { label: string; value: string; valueStyle?: React.CSSProperties }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--color-gray-100)' }}>
      <span style={{ fontSize: '13px', color: 'var(--color-gray-500)' }}>{label}</span>
      <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-gray-800)', ...valueStyle }}>{value}</span>
    </div>
  );
}

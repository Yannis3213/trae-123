import { useEffect, useState } from 'react';
import {
  getComplaint,
  signComplaint,
  returnComplaint,
  handleComplaint,
  reviewComplaint,
  archiveComplaint,
  correctComplaint,
  addAttachment,
  getCurrentUser,
  type Complaint,
  type Attachment,
  type Ledger,
  type User,
} from '../lib/api';
import {
  STATUS_MAP,
  PHASE_MAP,
  ROLE_MAP,
  EXCEPTION_MAP,
  ACTION_MAP,
  formatTime,
  formatDate,
} from '../lib/constants';

interface Props {
  id: number;
}

export default function ComplaintDetail({ id }: Props) {
  const [user, setUser] = useState<User | null>(null);
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loadingAction, setLoadingAction] = useState('');

  const [returnReason, setReturnReason] = useState('');
  const [showReturn, setShowReturn] = useState(false);
  const [remedyContent, setRemedyContent] = useState('');
  const [showHandle, setShowHandle] = useState(false);
  const [managerReview, setManagerReview] = useState('');
  const [showReview, setShowReview] = useState(false);
  const [correctContent, setCorrectContent] = useState('');
  const [correctRemedy, setCorrectRemedy] = useState('');
  const [correctRemark, setCorrectRemark] = useState('');
  const [showCorrect, setShowCorrect] = useState(false);
  const [showAddAttachment, setShowAddAttachment] = useState(false);
  const [newAttachmentName, setNewAttachmentName] = useState('');
  const [newAttachmentPhase, setNewAttachmentPhase] = useState<'complaint' | 'remedy' | 'review'>('complaint');
  const [newAttachmentType, setNewAttachmentType] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getComplaint(id);
      setComplaint(res.complaint);
      setAttachments(res.attachments);
      setLedgers(res.ledgers);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setUser(getCurrentUser());
    load();
  }, [id]);

  const runAction = async (
    name: string,
    fn: () => Promise<any>,
    onDone?: () => void
  ) => {
    setLoadingAction(name);
    setError('');
    setSuccess('');
    try {
      await fn();
      setSuccess('操作成功');
      onDone?.();
      setTimeout(() => setSuccess(''), 2500);
      await load();
    } catch (err: any) {
      const details = err.details;
      let msg = err.message;
      if (details?.exception_reason) {
        msg = `${msg}：${details.exception_reason}`;
      } else if (details?.exception_type) {
        msg = `${msg}（${EXCEPTION_MAP[details.exception_type] || details.exception_type}）`;
      }
      setError(msg);
    } finally {
      setLoadingAction('');
    }
  };

  if (!complaint || !user) {
    return (
      <div className="card text-muted" style={{ textAlign: 'center', padding: 60 }}>
        {loading ? '加载中...' : '未找到单据'}
      </div>
    );
  }

  const canSign =
    complaint.required_actions.includes('sign') && user.role === 'registrar';
  const canReturn =
    complaint.required_actions.includes('return') && user.role === 'auditor';
  const canHandle =
    complaint.required_actions.includes('handle') && user.role === 'auditor';
  const canReview =
    complaint.required_actions.includes('review') && user.role === 'reviewer';
  const canArchive =
    complaint.required_actions.includes('archive') && user.role === 'reviewer';
  const canCorrect =
    complaint.required_actions.includes('correct') && user.role === 'registrar';
  const canAddAttachment = complaint.required_actions.includes('add_attachment');

  const allowedAttachmentPhases: Record<string, ('complaint' | 'remedy' | 'review')[]> = {
    registrar: ['complaint'],
    auditor: ['complaint', 'remedy'],
    reviewer: ['remedy', 'review'],
  };
  const userAllowedPhases = allowedAttachmentPhases[user.role] || [];

  const attachmentsByPhase: Record<string, Attachment[]> = {
    complaint: attachments.filter((a) => a.phase === 'complaint'),
    remedy: attachments.filter((a) => a.phase === 'remedy'),
    review: attachments.filter((a) => a.phase === 'review'),
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>
            投诉处理单 <span style={{ fontFamily: 'monospace' }}>{complaint.complaint_no}</span>
          </h1>
          <div className="sub">
            <span className="badge badge-phase">{PHASE_MAP[complaint.current_phase]}</span>
            <span
              className={`badge ${STATUS_MAP[complaint.status]?.cls}`}
              style={{ marginLeft: 8 }}
            >
              {STATUS_MAP[complaint.status]?.label}
            </span>
            <span className="badge badge-role" style={{ marginLeft: 8 }}>
              当前责任：{ROLE_MAP[complaint.current_role]}
            </span>
            {complaint.is_overdue && (
              <span className="badge badge-overdue" style={{ marginLeft: 8 }}>
                补救措施已逾期
              </span>
            )}
          </div>
        </div>
        <a className="btn btn-secondary btn-sm" href="/">返回列表</a>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {complaint.has_exception && (
        <div
          style={{
            background: 'linear-gradient(135deg, #fff1f2 0%, #fee2e2 100%)',
            border: '2px solid #f87171',
            borderRadius: 8,
            padding: '16px 20px',
            marginBottom: 20,
            boxShadow: '0 2px 8px rgba(239,68,68,0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ fontSize: 28, lineHeight: 1 }}>🚨</div>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: '#991b1b',
                  marginBottom: 6,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span className="badge badge-exception" style={{ fontSize: 13 }}>
                  异常回传
                </span>
                <span>[{EXCEPTION_MAP[complaint.exception_type] || complaint.exception_type}]</span>
                {complaint.is_overdue && (
                  <span className="badge badge-overdue" style={{ fontSize: 12 }}>
                    ⏰ 已逾期
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: 14,
                  color: '#991b1b',
                  lineHeight: 1.6,
                  background: 'rgba(255,255,255,0.6)',
                  padding: '8px 12px',
                  borderRadius: 4,
                  borderLeft: '3px solid #dc2626',
                }}
              >
                <strong>🛑 拦截原因：</strong>
                {complaint.exception_reason || '系统检测到异常，已停回异常回传队列'}
              </div>
              <div style={{ marginTop: 10, fontSize: 13, color: '#7f1d1d' }}>
                ⓘ 当前已停回 <strong>异常回传队列</strong>，原办理流程已暂停。
                {canCorrect
                  ? '请由登记员补正材料后恢复办理。'
                  : '请联系投诉处理登记员进行补正。'}
              </div>
            </div>
            {canCorrect && (
              <button
                className="btn btn-warning"
                onClick={() => {
                  setCorrectContent(complaint.complaint_content || '');
                  setCorrectRemedy(complaint.remedy_content || '');
                  setShowCorrect(true);
                }}
                disabled={loadingAction !== ''}
              >
                ✏️ 立即补正
              </button>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div className="section-title">基本信息</div>
        <div className="detail-grid">
          <div className="detail-item">
            <span className="label">投诉单号</span>
            <span className="value" style={{ fontFamily: 'monospace' }}>{complaint.complaint_no}</span>
          </div>
          <div className="detail-item">
            <span className="label">批次号</span>
            <span className="value" style={{ fontFamily: 'monospace' }}>{complaint.batch_no || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="label">来源</span>
            <span className="value">{complaint.source}</span>
          </div>
          <div className="detail-item">
            <span className="label">所属酒店</span>
            <span className="value">{complaint.hotel_name || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="label">住客姓名</span>
            <span className="value">{complaint.guest_name || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="label">房间号</span>
            <span className="value">{complaint.room_no || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="label">投诉时间</span>
            <span className="value">{formatTime(complaint.complaint_time)}</span>
          </div>
          <div className="detail-item">
            <span className="label">补救截止日</span>
            <span className={`value ${complaint.is_overdue ? 'badge-overdue' : ''}`}>
              {formatDate(complaint.remedy_deadline)}
            </span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-title">住客投诉</div>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>
          {complaint.complaint_content || <span className="text-muted">（暂无内容）</span>}
        </p>
      </div>

      <div className="card">
        <div className="section-title">
          补救措施
          {complaint.remedy_completed_at && (
            <span className="text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>
              完成于 {formatTime(complaint.remedy_completed_at)}
            </span>
          )}
          {canReview && complaint.current_phase === 'remedy' && (
            <button
              className="btn btn-primary btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                setManagerReview(complaint.manager_review || '');
                setShowReview(true);
              }}
              disabled={loadingAction !== ''}
            >
              🏁 进入经理复盘
            </button>
          )}
        </div>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>
          {complaint.remedy_content || <span className="text-muted">（尚未办理）</span>}
        </p>
        {canReview && complaint.current_phase === 'remedy' && !complaint.remedy_content && (
          <div className="alert alert-info" style={{ marginTop: 12 }}>
            <strong>审核主管正在办理补救措施。</strong>补救措施完成后，您可点击右上角「进入经理复盘」继续下一阶段。
          </div>
        )}
      </div>

      <div className="card">
        <div className="section-title">
          经理复盘
          {complaint.review_completed_at && (
            <span className="text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>
              完成于 {formatTime(complaint.review_completed_at)}
            </span>
          )}
        </div>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>
          {complaint.manager_review || <span className="text-muted">（尚未复核）</span>}
        </p>
        {complaint.archive_completed_at && (
          <div className="alert alert-info mt-16" style={{ marginBottom: 0 }}>
            已归档，归档时间：{formatTime(complaint.archive_completed_at)}
          </div>
        )}
      </div>

      <div className="card">
        <div className="section-title" style={{ display: 'flex', alignItems: 'center' }}>
          附件清单
          <span className="text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>
            共 {attachments.length} 个
          </span>
          {canAddAttachment && (
            <button
              className="btn btn-primary btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                setNewAttachmentName('');
                setNewAttachmentType('');
                setNewAttachmentPhase(
                  userAllowedPhases.includes(complaint.current_phase as any)
                    ? (complaint.current_phase as any)
                    : userAllowedPhases[0]
                );
                setShowAddAttachment(true);
              }}
              disabled={loadingAction !== ''}
            >
              ➕ 补充附件
            </button>
          )}
        </div>

        {(['complaint', 'remedy', 'review'] as const).map((phase) => {
          const list = attachmentsByPhase[phase];
          return (
            <div key={phase} style={{ marginBottom: list.length === 0 ? 0 : 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  marginBottom: list.length === 0 ? 0 : 8,
                  padding: list.length === 0 ? '6px 0' : 0,
                }}
              >
                <span className="badge badge-phase" style={{ marginRight: 8 }}>
                  {PHASE_MAP[phase]}
                </span>
                <span className="text-muted" style={{ fontSize: 13 }}>
                  {list.length > 0
                    ? `${list.length} 个附件`
                    : list.length === 0 && canAddAttachment && userAllowedPhases.includes(phase)
                    ? '暂无附件，可点击右上角「补充附件」上传'
                    : '暂无附件'}
                </span>
                {list.length === 0 &&
                  canAddAttachment &&
                  userAllowedPhases.includes(phase) && (
                    <span
                      className="badge badge-pending"
                      style={{ marginLeft: 8, fontSize: 12 }}
                    >
                      待补充
                    </span>
                  )}
              </div>
              {list.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th>文件名</th>
                      <th style={{ width: 160 }}>类型</th>
                      <th style={{ width: 120 }}>大小</th>
                      <th style={{ width: 160 }}>上传时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((a) => (
                      <tr key={a.id}>
                        <td>📎 {a.file_name}</td>
                        <td>{a.file_type || '-'}</td>
                        <td>{(a.file_size / 1024).toFixed(1)} KB</td>
                        <td>{formatTime(a.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="section-title">办理操作</div>
        <p className="text-muted mb-0">
          当前登录角色：<strong>{ROLE_MAP[user.role]}</strong>
          {complaint.required_actions.length === 0 && ' - 当前阶段无待办操作'}
        </p>
        <div className="action-bar">
          {canSign && (
            <button
              className="btn btn-success"
              onClick={() => runAction('sign', () => signComplaint(id))}
              disabled={loadingAction !== ''}
            >
              {loadingAction === 'sign' ? '签收中...' : '签收投诉单'}
            </button>
          )}
          {canReturn && (
            <button
              className="btn btn-warning"
              onClick={() => setShowReturn(true)}
              disabled={loadingAction !== ''}
            >
              退回补正
            </button>
          )}
          {canHandle && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setRemedyContent(complaint.remedy_content || '');
                setShowHandle(true);
              }}
              disabled={loadingAction !== ''}
            >
              {complaint.current_phase === 'complaint' ? '办理补救措施' : '补充补救措施'}
            </button>
          )}
          {canReview && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setManagerReview(complaint.manager_review || '');
                setShowReview(true);
              }}
              disabled={loadingAction !== ''}
            >
              完成经理复盘
            </button>
          )}
          {canArchive && (
            <button
              className="btn btn-success"
              onClick={() => runAction('archive', () => archiveComplaint(id))}
              disabled={loadingAction !== ''}
            >
              {loadingAction === 'archive' ? '归档中...' : '归档投诉单'}
            </button>
          )}
          {canCorrect && !complaint.has_exception && (
            <button
              className="btn btn-warning"
              onClick={() => {
                setCorrectContent(complaint.complaint_content || '');
                setCorrectRemedy(complaint.remedy_content || '');
                setShowCorrect(true);
              }}
              disabled={loadingAction !== ''}
            >
              补正材料
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="section-title">线下台账（操作轨迹）</div>
        <div className="timeline">
          {ledgers.map((l) => (
            <div
              key={l.id}
              className={`timeline-item ${l.exception_type ? 'exception' : ''}`}
              style={
                l.exception_type
                  ? {
                      background:
                        'linear-gradient(180deg, #fff1f2 0%, #ffffff 100%)',
                      border: '1px solid #fecaca',
                    }
                  : undefined
              }
            >
              <div className="timeline-time">{formatTime(l.created_at)}</div>
              <div className="timeline-content">
                <strong>{ACTION_MAP[l.action_type] || l.action_type}</strong>
                {l.from_status && l.to_status && l.from_status !== l.to_status && (
                  <span className="text-muted" style={{ marginLeft: 8 }}>
                    ({STATUS_MAP[l.from_status]?.label || l.from_status} →{' '}
                    {STATUS_MAP[l.to_status]?.label || l.to_status})
                  </span>
                )}
                {l.from_phase && l.to_phase && l.from_phase !== l.to_phase && (
                  <span className="text-muted" style={{ marginLeft: 8 }}>
                    阶段：{PHASE_MAP[l.from_phase]} → {PHASE_MAP[l.to_phase]}
                  </span>
                )}
              </div>
              <div className="timeline-actor">
                <span className="badge badge-role">{ROLE_MAP[l.operator_role] || l.operator_role}</span>
                <span style={{ marginLeft: 6 }}>{l.operator_name}</span>
                {l.remark && <span className="text-muted" style={{ marginLeft: 8 }}>· {l.remark}</span>}
              </div>
              {l.exception_type && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 4,
                    fontSize: 13,
                    color: '#991b1b',
                    lineHeight: 1.5,
                  }}
                >
                  <strong>🛑 异常拦截</strong>
                  <span className="badge badge-exception" style={{ marginLeft: 8, fontSize: 12 }}>
                    {EXCEPTION_MAP[l.exception_type] || l.exception_type}
                  </span>
                  <div style={{ marginTop: 4 }}>
                    <strong>原因：</strong>
                    {l.exception_reason}
                  </div>
                </div>
              )}
              {l.original_data && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    background: '#f3f4f6',
                    borderRadius: 4,
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: '#374151',
                    wordBreak: 'break-all',
                    borderLeft: '3px solid #9ca3af',
                  }}
                >
                  <strong style={{ fontFamily: 'sans-serif', color: '#4b5563' }}>
                    📄 原始数据（原文快照）：
                  </strong>
                  <br />
                  {l.original_data}
                </div>
              )}
              {l.diff_data && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: 4,
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: '#92400e',
                    wordBreak: 'break-all',
                  }}
                >
                  <strong style={{ fontFamily: 'sans-serif' }}>
                    📋 变更差异 Diff：
                  </strong>
                  <br />
                  {l.diff_data}
                </div>
              )}
              {l.duplicate_of && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 10px',
                    background: '#fff1f2',
                    borderRadius: 4,
                    fontSize: 12,
                    color: '#991b1b',
                  }}
                >
                  ⚠️ 重复单号：<code style={{ fontFamily: 'monospace' }}>{l.duplicate_of}</code>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {showReturn && (
        <div className="modal-mask" onClick={() => setShowReturn(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">退回补正</div>
            <div className="form-group">
              <label>退回原因</label>
              <textarea
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="请详细说明退回补正原因，将同步给登记员"
                rows={4}
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowReturn(false)}>
                取消
              </button>
              <button
                className="btn btn-warning"
                disabled={!returnReason.trim() || loadingAction !== ''}
                onClick={() =>
                  runAction(
                    'return',
                    () => returnComplaint(id, returnReason.trim()),
                    () => {
                      setShowReturn(false);
                      setReturnReason('');
                    }
                  )
                }
              >
                {loadingAction === 'return' ? '提交中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showHandle && (
        <div className="modal-mask" onClick={() => setShowHandle(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">办理补救措施</div>
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: 4,
                padding: '10px 14px',
                marginBottom: 16,
                fontSize: 13,
                color: '#92400e',
                lineHeight: 1.6,
              }}
            >
              <strong>⚠️ 提交前请确认，以下情况会被拦截并停回异常回传：</strong>
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                <li>补救措施已超过截止日期（逾期）</li>
                <li>住客投诉阶段缺少必填附件</li>
                <li>当前状态不是「签收完成」</li>
                <li>当前阶段不匹配办理流程</li>
              </ul>
              {complaint.is_overdue && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 10px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 4,
                    color: '#991b1b',
                    fontWeight: 600,
                  }}
                >
                  🛑 已检测到补救措施逾期，提交后将被强制拦截回异常回传队列！
                </div>
              )}
              {complaint.has_exception && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 10px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 4,
                    color: '#991b1b',
                  }}
                >
                  ⚠️ 当前存在异常（{EXCEPTION_MAP[complaint.exception_type] || complaint.exception_type}），请先由登记员补正后再办理。
                </div>
              )}
            </div>
            <div className="form-group">
              <label>补救措施内容</label>
              <textarea
                value={remedyContent}
                onChange={(e) => setRemedyContent(e.target.value)}
                placeholder="请填写具体补救措施、处理结果和客人反馈"
                rows={5}
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowHandle(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={!remedyContent.trim() || loadingAction !== ''}
                onClick={() =>
                  runAction(
                    'handle',
                    () => handleComplaint(id, remedyContent.trim()),
                    () => {
                      setShowHandle(false);
                    }
                  )
                }
              >
                {loadingAction === 'handle' ? '提交中...' : '提交办理'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReview && (
        <div className="modal-mask" onClick={() => setShowReview(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">经理复盘</div>
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: 4,
                padding: '10px 14px',
                marginBottom: 16,
                fontSize: 13,
                color: '#92400e',
                lineHeight: 1.6,
              }}
            >
              <strong>⚠️ 提交前请确认，以下情况会被拦截并停回异常回传：</strong>
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                <li>补救措施阶段缺少必填附件</li>
                <li>当前状态不是「签收完成」</li>
                <li>当前阶段不是「补救措施」</li>
                <li>当前角色不是复核负责人</li>
              </ul>
              {complaint.has_exception && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 10px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 4,
                    color: '#991b1b',
                  }}
                >
                  ⚠️ 当前存在异常（{EXCEPTION_MAP[complaint.exception_type] || complaint.exception_type}），请先处理异常后再复核。
                </div>
              )}
            </div>
            <div className="form-group">
              <label>经理复盘内容</label>
              <textarea
                value={managerReview}
                onChange={(e) => setManagerReview(e.target.value)}
                placeholder="请填写复盘总结、根因分析和改进措施"
                rows={5}
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowReview(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={!managerReview.trim() || loadingAction !== ''}
                onClick={() =>
                  runAction(
                    'review',
                    () => reviewComplaint(id, managerReview.trim()),
                    () => setShowReview(false)
                  )
                }
              >
                {loadingAction === 'review' ? '提交中...' : '提交复盘'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCorrect && (
        <div className="modal-mask" onClick={() => setShowCorrect(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">登记员补正</div>
            <div className="alert alert-warning">
              补正后将恢复「签收完成」状态，异常标记同步清除。
            </div>
            <div className="form-group">
              <label>投诉内容（补正）</label>
              <textarea
                value={correctContent}
                onChange={(e) => setCorrectContent(e.target.value)}
                rows={3}
              />
            </div>
            <div className="form-group">
              <label>补救措施（如需要）</label>
              <textarea
                value={correctRemedy}
                onChange={(e) => setCorrectRemedy(e.target.value)}
                rows={3}
              />
            </div>
            <div className="form-group">
              <label>补正说明</label>
              <textarea
                value={correctRemark}
                onChange={(e) => setCorrectRemark(e.target.value)}
                placeholder="说明补正了哪些内容"
                rows={2}
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowCorrect(false)}>
                取消
              </button>
              <button
                className="btn btn-warning"
                disabled={loadingAction !== ''}
                onClick={() =>
                  runAction(
                    'correct',
                    () =>
                      correctComplaint(id, {
                        complaint_content: correctContent.trim() || undefined,
                        remedy_content: correctRemedy.trim() || undefined,
                        remark: correctRemark.trim() || undefined,
                      }),
                    () => setShowCorrect(false)
                  )
                }
              >
                {loadingAction === 'correct' ? '提交中...' : '提交补正'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddAttachment && (
        <div className="modal-mask" onClick={() => setShowAddAttachment(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">补充阶段附件</div>
            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: 4,
                padding: '10px 14px',
                marginBottom: 16,
                fontSize: 13,
                color: '#1e40af',
                lineHeight: 1.6,
              }}
            >
              <strong>可上传阶段：</strong>
              {userAllowedPhases.map((p) => PHASE_MAP[p]).join(' / ')}
              <br />
              <br />
              <span style={{ fontSize: 12, color: '#3b82f6' }}>
                💡 缺少对应阶段附件将在办理下一阶段被拦截并停回异常回传队列。
              </span>
            </div>
            <div className="form-group">
              <label>所属阶段</label>
              <select
                value={newAttachmentPhase}
                onChange={(e) => {
                  setNewAttachmentPhase(e.target.value as any);
                }}
              >  {userAllowedPhases.map((p) => (
                  <option key={p} value={p}>
                    {PHASE_MAP[p]}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>文件名称</label>
              <input
                type="text"
                value={newAttachmentName}
                onChange={(e) => setNewAttachmentName(e.target.value)}
                placeholder="如：投诉记录登记表.pdf"
              />
            </div>
            <div className="form-group">
              <label>文件类型（可选）</label>
              <input
                type="text"
                value={newAttachmentType}
                onChange={(e) => setNewAttachmentType(e.target.value)}
                placeholder="如：application/pdf / image/jpeg"
              />
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => setShowAddAttachment(false)}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={!newAttachmentName.trim() || loadingAction !== ''}
                onClick={() =>
                  runAction(
                    'add_attachment',
                    async () => {
                      const res = await addAttachment(id, {
                        file_name: newAttachmentName.trim(),
                        file_type: newAttachmentType.trim() || undefined,
                        phase: newAttachmentPhase,
                      });
                      setAttachments(res.attachments);
                    },
                    () => setShowAddAttachment(false)
                  )
                }
              >
                {loadingAction === 'add_attachment' ? '登记中...' : '确认登记'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

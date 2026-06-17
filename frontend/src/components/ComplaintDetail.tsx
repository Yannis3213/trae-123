import { useEffect, useState } from 'react';
import {
  getComplaint,
  signComplaint,
  returnComplaint,
  handleComplaint,
  reviewComplaint,
  archiveComplaint,
  correctComplaint,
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
        <div className="alert alert-warning">
          <strong>异常提示：</strong>
          [{EXCEPTION_MAP[complaint.exception_type] || complaint.exception_type}]{' '}
          {complaint.exception_reason}
          {canCorrect && (
            <button
              className="btn btn-warning btn-sm"
              style={{ marginLeft: 12 }}
              onClick={() => {
                setCorrectContent(complaint.complaint_content || '');
                setCorrectRemedy(complaint.remedy_content || '');
                setShowCorrect(true);
              }}
              disabled={loadingAction !== ''}
            >
              立即补正
            </button>
          )}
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
        </div>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>
          {complaint.remedy_content || <span className="text-muted">（尚未办理）</span>}
        </p>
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

      {attachments.length > 0 && (
        <div className="card">
          <div className="section-title">附件清单</div>
          <table>
            <thead>
              <tr>
                <th>文件名</th>
                <th>阶段</th>
                <th>类型</th>
                <th>大小</th>
              </tr>
            </thead>
            <tbody>
              {attachments.map((a) => (
                <tr key={a.id}>
                  <td>{a.file_name}</td>
                  <td><span className="badge badge-phase">{PHASE_MAP[a.phase]}</span></td>
                  <td>{a.file_type}</td>
                  <td>{(a.file_size / 1024).toFixed(1)} KB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
                <div className="timeline-exception">
                  <strong>[{EXCEPTION_MAP[l.exception_type] || l.exception_type}]</strong>{' '}
                  {l.exception_reason}
                </div>
              )}
              {l.diff_data && (
                <div className="text-muted mt-8" style={{ fontSize: 12 }}>
                  变更内容：{l.diff_data}
                </div>
              )}
              {l.duplicate_of && (
                <div className="text-muted mt-8" style={{ fontSize: 12 }}>
                  重复单号：{l.duplicate_of}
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
            <div className="alert alert-info">
              办理前系统将校验住客投诉阶段附件；逾期的补救措施将自动标记异常。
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
            <div className="alert alert-info">
              复核前系统将校验补救措施阶段附件。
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
    </div>
  );
}

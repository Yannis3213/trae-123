import { useState, useEffect } from 'preact/hooks';
import { getApplication, transitionStatus, returnForCorrection } from '../api';
import { useToast } from '../components/Toast';

interface DetailPageProps {
  id: string;
  currentRole: string;
}

const MATERIAL_STATUS_MAP: Record<string, string> = {
  complete: '齐全',
  incomplete: '不完整',
  supplementing: '补正中',
};

const MATERIAL_STATUS_BADGE: Record<string, string> = {
  complete: 'badge-已回访',
  incomplete: 'badge-待分派',
  supplementing: 'badge-已转办',
};

function formatTime(t: string | null | undefined) {
  if (!t) return '-';
  return t.replace('T', ' ').slice(0, 19);
}

function buildAuditDetail(log: any): string {
  const parts: string[] = [];
  if (log.old_status && log.new_status && log.old_status !== log.new_status) {
    parts.push(`${log.old_status} → ${log.new_status}`);
  }
  if (log.old_handler && log.new_handler && log.old_handler !== log.new_handler) {
    parts.push(`处理人: ${log.old_handler} → ${log.new_handler}`);
  }
  if (log.exception_reason) {
    parts.push(`异常原因: ${log.exception_reason}`);
  }
  if (log.failure_reason) {
    parts.push(`失败原因: ${log.failure_reason}`);
  }
  if (log.notes) {
    parts.push(`备注: ${log.notes}`);
  }
  if (log.version !== undefined && log.version !== null) {
    parts.push(`版本 v${log.version}`);
  }
  return parts.join(' | ');
}

export default function DetailPage({ id, currentRole }: DetailPageProps) {
  const { showSuccess, showError } = useToast();
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAction, setModalAction] = useState('');
  const [modalTargetStatus, setModalTargetStatus] = useState('');
  const [modalNotes, setModalNotes] = useState('');
  const [modalExceptionReason, setModalExceptionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalValidationError, setModalValidationError] = useState('');

  const numericId = Number(id);

  async function fetchDetail() {
    try {
      setLoading(true);
      setError('');
      const res = await getApplication(numericId);
      setDetail(res);
    } catch (e: any) {
      setError(e.message || '加载详情失败');
      showError(e.message || '加载详情失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDetail();
  }, [numericId]);

  function openModal(action: string, targetStatus: string) {
    setModalAction(action);
    setModalTargetStatus(targetStatus);
    setModalNotes('');
    setModalExceptionReason('');
    setModalValidationError('');
    setModalOpen(true);
  }

  async function handleConfirm() {
    setModalValidationError('');
    if (submitting) return;

    if ((modalAction === '补正' || modalAction === '退回补正') && !modalExceptionReason.trim()) {
      setModalValidationError(`${modalAction}必须填写异常原因`);
      return;
    }

    try {
      setSubmitting(true);
      if (modalAction === '退回补正') {
        await returnForCorrection(numericId, {
          operator: currentRole,
          operator_role: currentRole,
          exception_reason: modalExceptionReason.trim(),
          notes: modalNotes.trim() || undefined,
        });
      } else {
        await transitionStatus(numericId, {
          new_status: modalTargetStatus,
          operator: currentRole,
          operator_role: currentRole,
          notes: modalNotes.trim() || undefined,
          exception_reason: modalAction === '补正' ? modalExceptionReason.trim() : undefined,
        });
      }
      showSuccess(`${modalAction}操作成功`);
      setModalOpen(false);
      await fetchDetail();
    } catch (e: any) {
      const errMsg = e.message || '操作失败';
      setModalValidationError(errMsg);
      showError(errMsg);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !detail) {
    return <div class="loading">加载中...</div>;
  }

  if (error && !detail) {
    return (
      <div>
        <div class="flex items-center mb">
          <button class="btn" onClick={() => window.history.back()}>← 返回列表</button>
        </div>
        <div class="card">
          <div class="empty-state">
            <div class="empty-text" style="color:var(--danger)">{error}</div>
          </div>
        </div>
      </div>
    );
  }

  if (!detail) return null;

  const status = detail.status || '';
  const logs = detail.audit_logs || [];

  function canTransition() {
    if (status === '待分派' && (currentRole === '企业客服' || currentRole === '工程主管')) return true;
    if (status === '已转办' && currentRole === '园区经理') return true;
    return false;
  }

  function canReturn() {
    return (status === '待分派' || status === '已转办');
  }

  function canSupplement() {
    return status === '待分派';
  }

  function transitionButtonLabel(): string {
    if (status === '待分派') return '转办（待分派→已转办）';
    if (status === '已转办') return '回访确认（已转办→已回访）';
    return '状态流转';
  }

  const hasAnyAction = canTransition() || canReturn() || canSupplement();

  return (
    <div>
      <div class="flex items-center mb flex-wrap gap">
        <button class="btn" onClick={() => window.history.back()}>← 返回列表</button>
        <h2 style="margin-left:12px;font-size:18px;font-weight:600;">申请详情</h2>
        <span class={`badge badge-${status}`} style="margin-left:12px">{status}</span>
        <span style="margin-left:12px;font-size:13px;color:#6b7280">
          当前角色：<strong>{currentRole}</strong>
        </span>
      </div>

      {error && <div style="color:var(--danger);margin-bottom:12px;">{error}</div>}

      <div class="card">
        <div class="card-header">基本信息</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px 24px;">
          <div><strong>申请编号：</strong>{detail.application_no || '-'}</div>
          <div><strong>状态：</strong><span class={`badge badge-${status}`}>{status}</span></div>
          <div><strong>版本：</strong><span style="color:var(--primary);font-weight:600">v{detail.version ?? '-'}</span></div>
          <div><strong>流程模块：</strong>{detail.module || '-'}</div>
          <div><strong>访客姓名：</strong>{detail.visitor_name || '-'}</div>
          <div><strong>访客电话：</strong>{detail.visitor_phone || '-'}</div>
          <div><strong>证件号码：</strong>{detail.visitor_id_card || '-'}</div>
          <div><strong>来访企业：</strong>{detail.company_name || '-'}</div>
          <div><strong>接待人：</strong>{detail.host_name || '-'}</div>
          <div><strong>接待部门：</strong>{detail.host_department || '-'}</div>
          <div><strong>来访事由：</strong>{detail.visit_purpose || '-'}</div>
          <div><strong>来访日期：</strong>{detail.visit_date || '-'}</div>
          <div><strong>预计入园时间：</strong>{formatTime(detail.expected_entry_time)}</div>
          <div><strong>预计离园时间：</strong>{formatTime(detail.expected_exit_time)}</div>
          <div><strong>车牌号：</strong>{detail.vehicle_plate || '-'}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">材料状态（企业客服补齐）</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px 24px;">
          <div>
            <strong>材料状态：</strong>
            <span class={`badge ${MATERIAL_STATUS_BADGE[detail.materials_status] || ''}`}>
              {MATERIAL_STATUS_MAP[detail.materials_status] || detail.materials_status || '-'}
            </span>
          </div>
          <div><strong>缺失材料说明：</strong>{detail.missing_materials_desc || '-'}</div>
          <div>
            <strong>补正次数：</strong>
            {detail.correction_count > 0
              ? <span style="color:var(--warning);font-weight:600">{detail.correction_count} 次</span>
              : <span>0 次</span>}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">处理信息（按岗位流转）</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px 24px;">
          <div>
            <strong>当前处理人：</strong>
            {detail.current_handler_name
              ? <span style="color:var(--primary);font-weight:500">{detail.current_handler_name}（{detail.current_handler || '-'}）</span>
              : detail.current_handler || '-'}
          </div>
          <div>
            <strong>异常原因：</strong>
            {detail.exception_reason
              ? <span style="color:var(--warning);font-weight:500;">{detail.exception_reason}</span>
              : '-'
            }
          </div>
          <div>
            <strong>是否逾期：</strong>
            {detail.is_overdue
              ? <span style="color:var(--danger);font-weight:600;">⚠ 是（逾期 {detail.overdue_days ?? '?'} 天，不能批量放行）</span>
              : <span style="color:var(--success);">否</span>
            }
          </div>
          <div><strong>逾期天数：</strong>{detail.overdue_days ?? '-'}</div>
          <div><strong>审计备注：</strong>{detail.audit_notes || '-'}</div>
          <div><strong>创建时间：</strong>{formatTime(detail.created_at)}</div>
          <div><strong>更新时间：</strong>{formatTime(detail.updated_at)}</div>
        </div>
      </div>

      {hasAnyAction && (
        <div class="card">
          <div class="card-header">操作入口（角色：{currentRole}）</div>
          <div style="background:var(--primary-light);padding:12px;border-radius:6px;margin-bottom:16px;font-size:13px;color:#1e3a8a">
            <div style="font-weight:600;margin-bottom:4px">流转规则：</div>
            <div>① 企业客服补齐材料 → 待分派 → 已转办（企业客服/工程主管执行）</div>
            <div>② 工程主管办理核验 → 已转办 → 已回访（园区经理收口）</div>
            <div>③ 逾期单据不可批量放行至已回访，须在此处单独处理</div>
          </div>
          <div class="flex gap flex-wrap">
            {canTransition() && (
              <button
                class="btn btn-primary"
                onClick={() => openModal(
                  status === '待分派' ? '转办' : '回访确认',
                  status === '待分派' ? '已转办' : '已回访'
                )}
              >
                {transitionButtonLabel()}
              </button>
            )}
            {canReturn() && (
              <button
                class="btn btn-warning"
                onClick={() => openModal('退回补正', '待分派')}
                title="退回企业客服补正，异常原因必填"
              >
                退回补正（回退待分派）
              </button>
            )}
            {canSupplement() && (
              <button
                class="btn btn-danger"
                onClick={() => openModal('补正', '待分派')}
                title="材料补正，状态不变，版本号+1，异常原因必填"
              >
                补正（版本号递增，异常原因必填）
              </button>
            )}
          </div>
          {!canTransition() && (status === '待分派' && currentRole === '园区经理') && (
            <div style="margin-top:12px;color:#f59e0b;font-size:13px;background:#fffbeb;padding:8px 12px;border-radius:6px;border:1px solid #fde68a">
              ⚠ 园区经理无法直接转办，请先切换角色为"企业客服"或"工程主管"
            </div>
          )}
          {!canTransition() && (status === '已转办' && (currentRole === '企业客服' || currentRole === '工程主管')) && (
            <div style="margin-top:12px;color:#f59e0b;font-size:13px;background:#fffbeb;padding:8px 12px;border-radius:6px;border:1px solid #fde68a">
              ⚠ 已转办状态下需要"园区经理"才能回访确认收口
            </div>
          )}
          {status === '已回访' && (
            <div style="margin-top:12px;color:var(--success);font-size:13px;background:#d1fae5;padding:8px 12px;border-radius:6px;border:1px solid #6ee7b7">
              ✔ 该申请已完成回访确认，归档中。如需调整请联系园区经理。
            </div>
          )}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <span>审计轨迹（操作人、前后状态、失败原因）</span>
          <span style="float:right;font-size:13px;color:#6b7280;font-weight:400">共 {logs.length} 条记录</span>
        </div>
        {logs.length === 0 ? (
          <div class="empty-state"><div class="empty-text">暂无审计记录</div></div>
        ) : (
          <div class="timeline">
            {logs.map((log: any, idx: number) => (
              <div class="timeline-item" key={idx}>
                <div class="timeline-time">{formatTime(log.created_at)}</div>
                <div class="timeline-content">
                  <strong>{log.action}</strong>
                  {buildAuditDetail(log) && <div style="font-size:13px;color:#4b5563;margin-top:4px;">{buildAuditDetail(log)}</div>}
                  {log.failure_reason && (
                    <div style="font-size:13px;color:var(--danger);margin-top:4px;background:#fef2f2;padding:4px 8px;border-radius:4px;display:inline-block">
                      ✗ 失败：{log.failure_reason}
                    </div>
                  )}
                </div>
                <div class="timeline-user">
                  {log.operator || '-'}（{log.operator_role || '-'}）
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div class="modal-overlay" onClick={() => setModalOpen(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>{modalAction}</h3>
              <button class="modal-close" onClick={() => setModalOpen(false)}>×</button>
            </div>
            <div class="modal-body">
              {modalTargetStatus && (
                <div class="form-group">
                  <label>目标状态</label>
                  <div style="padding:8px 0;font-weight:500;">
                    <span class={`badge badge-${status}`}>{status}</span>
                    <span style="margin:0 8px;">→</span>
                    <span class={`badge badge-${modalTargetStatus}`}>{modalTargetStatus}</span>
                  </div>
                </div>
              )}
              {(modalAction === '补正' || modalAction === '退回补正') && (
                <div style="background:#fffbeb;border:1px solid #fde68a;padding:12px;border-radius:6px;margin-bottom:16px;font-size:13px;color:#92400e">
                  <strong>注意：</strong>补正/退回操作会永久留痕，异常原因不可修改。
                  {modalAction === '退回补正' && <div>退回补正后将自动回退至"待分派"状态，补正次数+1。</div>}
                </div>
              )}
              <div class="form-group">
                <label>备注（选填）</label>
                <textarea
                  value={modalNotes}
                  onInput={(e: any) => setModalNotes(e.target.value)}
                  placeholder="请输入备注"
                />
              </div>
              <div class="form-group">
                <label>
                  异常原因
                  {(modalAction === '补正' || modalAction === '退回补正') && (
                    <span style="color:var(--danger)">（必填）</span>
                  )}
                  {modalAction === '转办' || modalAction === '回访确认' ? (
                    <span style="color:#6b7280">（选填）</span>
                  ) : null}
                </label>
                <textarea
                  value={modalExceptionReason}
                  onInput={(e: any) => setModalExceptionReason(e.target.value)}
                  placeholder="请输入异常原因"
                  style="border-color: (modalAction === '补正' || modalAction === '退回补正') ? 'var(--warning)' : 'var(--border)'"
                />
              </div>
              {modalValidationError && (
                <div style="color:var(--danger);background:#fee2e2;padding:8px 12px;border-radius:6px;font-size:13px">
                  {modalValidationError}
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setModalOpen(false)} disabled={submitting}>取消</button>
              <button
                class={`btn ${modalAction === '退回补正' || modalAction === '补正' ? 'btn-warning' : 'btn-primary'}`}
                onClick={handleConfirm}
                disabled={
                  submitting ||
                  ((modalAction === '补正' || modalAction === '退回补正') && !modalExceptionReason.trim())
                }
              >
                {submitting ? '提交中...' : `确认${modalAction}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

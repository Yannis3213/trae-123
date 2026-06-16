import { useState, useEffect } from 'preact/hooks';
import {
  getApplication,
  transitionStatus,
  returnForCorrection,
  supplementMaterials,
  reviewConflict,
  releaseOverdue,
} from '../api';
import type { MaterialItem } from '../api';
import { useToast } from '../components/Toast';

interface DetailPageProps {
  id: string;
  currentRole: string;
}

const MAT_STATUS_MAP: Record<string, string> = {
  pending: '待补齐',
  supplemented: '已补齐',
  verified: '已核验',
};

const MAT_STATUS_COLOR: Record<string, string> = {
  pending: 'color:var(--warning);',
  supplemented: 'color:var(--primary);',
  verified: 'color:var(--success);',
};

const REVIEW_RESULT_MAP: Record<string, { text: string; color: string }> = {
  resolved: { text: '通过（冲突解除）', color: 'var(--success)' },
  rejected: { text: '驳回', color: 'var(--danger)' },
  escalated: { text: '升级至园区经理', color: 'var(--warning)' },
};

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
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [matForm, setMatForm] = useState<MaterialItem[]>([]);
  const [matNotes, setMatNotes] = useState('');
  const [matAutoTrans, setMatAutoTrans] = useState(false);
  const [matSubmitting, setMatSubmitting] = useState(false);
  const [revModalOpen, setRevModalOpen] = useState(false);
  const [revResult, setRevResult] = useState<'resolved' | 'rejected' | 'escalated'>('resolved');
  const [revNotes, setRevNotes] = useState('');
  const [revException, setRevException] = useState('');
  const [revAutoTrans, setRevAutoTrans] = useState(false);
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [ovModalOpen, setOvModalOpen] = useState(false);
  const [ovReleaseNotes, setOvReleaseNotes] = useState('');
  const [ovException, setOvException] = useState('');
  const [ovNotes, setOvNotes] = useState('');
  const [ovSubmitting, setOvSubmitting] = useState(false);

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

  function openMatModal() {
    const existing: MaterialItem[] = (detail?.material_supplements || []).map((m: any) => ({
      material_name: m.material_name,
      material_status: m.material_status,
      remarks: m.remarks,
      supplemented_by: m.supplemented_by,
      supplement_time: m.supplement_time,
    }));
    if (existing.length === 0) {
      const desc: string = detail?.missing_materials_desc || '';
      const parsed = desc.split(/[,，、;；]/).map((s) => s.trim()).filter(Boolean);
      setMatForm(parsed.length > 0
        ? parsed.map((name) => ({ material_name: name, material_status: 'pending' as const }))
        : [{ material_name: '', material_status: 'pending' as const }]
      );
    } else {
      setMatForm(existing);
    }
    setMatNotes('');
    setMatAutoTrans(false);
    setMatModalOpen(true);
  }

  function updateMatItem(idx: number, field: keyof MaterialItem, value: string) {
    setMatForm((prev) => prev.map((item, i) => i === idx ? { ...item, [field]: value } : item));
  }

  function addMatItem() {
    setMatForm((prev) => [...prev, { material_name: '', material_status: 'pending' as const }]);
  }

  function removeMatItem(idx: number) {
    setMatForm((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleMatSubmit() {
    if (matSubmitting) return;
    const cleaned = matForm
      .map((m) => ({ ...m, material_name: (m.material_name || '').trim() }))
      .filter((m) => m.material_name);
    if (cleaned.length === 0) {
      showError('请至少填写一项材料名称');
      return;
    }
    try {
      setMatSubmitting(true);
      await supplementMaterials(numericId, {
        operator: currentRole,
        operator_role: currentRole,
        materials: cleaned,
        notes: matNotes.trim() || undefined,
        auto_transition: matAutoTrans,
      });
      showSuccess('材料补齐提交成功');
      setMatModalOpen(false);
      await fetchDetail();
    } catch (e: any) {
      showError(e.message || '材料补齐提交失败');
    } finally {
      setMatSubmitting(false);
    }
  }

  function openRevModal() {
    setRevResult('resolved');
    setRevNotes('');
    setRevException(detail?.exception_reason || '');
    setRevAutoTrans(false);
    setRevModalOpen(true);
  }

  async function handleRevSubmit() {
    if (revSubmitting) return;
    if (!revNotes.trim()) {
      showError('复核说明必填');
      return;
    }
    try {
      setRevSubmitting(true);
      await reviewConflict(numericId, {
        operator: currentRole,
        operator_role: currentRole,
        review_result: revResult,
        review_notes: revNotes.trim(),
        exception_reason: revException.trim() || undefined,
        auto_transition: revAutoTrans,
      });
      showSuccess('异常复核处理成功');
      setRevModalOpen(false);
      await fetchDetail();
    } catch (e: any) {
      showError(e.message || '复核处理失败');
    } finally {
      setRevSubmitting(false);
    }
  }

  function openOvModal() {
    setOvReleaseNotes(`经现场核实，逾期${detail?.overdue_days || 0}天系因${detail?.exception_reason || '客观原因'}，材料齐全可放行`);
    setOvException(detail?.exception_reason || '');
    setOvNotes('');
    setOvModalOpen(true);
  }

  async function handleOvSubmit() {
    if (ovSubmitting) return;
    if (!ovReleaseNotes.trim()) {
      showError('逾期放行备注必填');
      return;
    }
    try {
      setOvSubmitting(true);
      await releaseOverdue(numericId, {
        operator: currentRole,
        operator_role: currentRole,
        release_notes: ovReleaseNotes.trim(),
        exception_reason: ovException.trim() || undefined,
        notes: ovNotes.trim() || undefined,
      });
      showSuccess('逾期单独放行成功');
      setOvModalOpen(false);
      await fetchDetail();
    } catch (e: any) {
      showError(e.message || '逾期放行失败');
    } finally {
      setOvSubmitting(false);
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

  function canSupplementMaterials() {
    return currentRole === '企业客服' && status !== '已回访';
  }

  function canReviewConflict() {
    return (currentRole === '工程主管' || currentRole === '园区经理')
      && detail?.exception_reason
      && detail?.conflict_resolved !== 1
      && status !== '已回访';
  }

  function canReleaseOverdue() {
    return currentRole === '园区经理'
      && detail?.is_overdue === 1
      && status === '已转办';
  }

  function transitionButtonLabel(): string {
    if (status === '待分派') return '转办（待分派→已转办）';
    if (status === '已转办') return '回访确认（已转办→已回访）';
    return '状态流转';
  }

  const hasAnyAction = canTransition() || canReturn() || canSupplement()
    || canSupplementMaterials() || canReviewConflict() || canReleaseOverdue();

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
        <div class="card-header">
          材料补齐明细
          {currentRole === '企业客服' && status !== '已回访' && (
            <button
              class="btn btn-primary btn-sm"
              style="float:right"
              onClick={openMatModal}
            >
              ✎ 录入材料补齐
            </button>
          )}
        </div>
        {(() => {
          const list: MaterialItem[] = detail?.material_supplements || [];
          if (list.length === 0) {
            return (
              <div style="color:#9ca3af;font-size:13px">
                暂无材料明细记录。当申请存在缺失材料时，企业客服可在此录入补齐情况。
              </div>
            );
          }
          return (
            <table class="table" style="margin:0">
              <thead>
                <tr>
                  <th style="width:40%">材料名称</th>
                  <th style="width:14%">状态</th>
                  <th style="width:18%">补齐时间</th>
                  <th style="width:14%">补齐人</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m: MaterialItem, idx: number) => (
                  <tr key={idx}>
                    <td>{m.material_name}</td>
                    <td style={MAT_STATUS_COLOR[m.material_status] || {}}>
                      <strong>{MAT_STATUS_MAP[m.material_status] || m.material_status}</strong>
                    </td>
                    <td style="font-size:13px;color:#6b7280">{formatTime(m.supplement_time)}</td>
                    <td style="font-size:13px;color:#6b7280">
                      {m.supplemented_by || '-'}
                      {m.supplemented_by_role ? `（${m.supplemented_by_role}）` : ''}
                    </td>
                    <td style="font-size:13px;color:#4b5563">{m.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })()}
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
        {detail.review_result && (
          <div style="margin-top:14px;padding:10px 14px;border:1px solid #e5e7eb;border-radius:6px;background:#f9fafb">
            <div style="font-size:13px;font-weight:600;color:#374151;margin-bottom:6px">🔍 异常复核结果</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px 20px;font-size:13px">
              <div>
                <strong>复核结论：</strong>
                <span style={{ color: REVIEW_RESULT_MAP[detail.review_result]?.color || '#333', fontWeight: 600 }}>
                  {REVIEW_RESULT_MAP[detail.review_result]?.text || detail.review_result}
                </span>
              </div>
              <div><strong>复核人：</strong>{detail.reviewed_by_name || '-'}（{detail.reviewed_by || '-'}）</div>
              <div><strong>复核时间：</strong>{formatTime(detail.reviewed_at)}</div>
              <div><strong>冲突解除标记：</strong>{detail.conflict_resolved === 1 ? '✔ 已解除' : '待处理'}</div>
            </div>
          </div>
        )}
        {detail.overdue_release_notes && (
          <div style="margin-top:10px;padding:10px 14px;border:1px solid #fed7aa;border-radius:6px;background:#fff7ed;">
            <div style="font-size:13px;font-weight:600;color:#9a3412;margin-bottom:4px">⏰ 逾期放行备注</div>
            <div style="font-size:13px;color:#7c2d12">{detail.overdue_release_notes}</div>
          </div>
        )}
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
            {canSupplementMaterials() && (
              <button
                class="btn btn-primary"
                onClick={openMatModal}
                title="企业客服录入材料补齐明细，材料齐全后可自动转办"
              >
                📋 材料补齐（企业客服）
              </button>
            )}
            {canReviewConflict() && (
              <button
                class="btn btn-warning"
                onClick={openRevModal}
                title="工程主管或园区经理执行异常复核，冲突解除可自动转办"
              >
                🔍 异常复核（冲突解除）
              </button>
            )}
            {canReleaseOverdue() && (
              <button
                class="btn btn-danger"
                onClick={openOvModal}
                title="园区经理对逾期单据进行单独放行，放行备注必填"
              >
                ⏰ 逾期单独放行（园区经理）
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
                  style={{
                    borderColor: (modalAction === '补正' || modalAction === '退回补正')
                      ? 'var(--warning)'
                      : 'var(--border)'
                  }}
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

      {matModalOpen && (
        <div class="modal-overlay" onClick={() => setMatModalOpen(false)}>
          <div class="modal" style="max-width:680px" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>📋 材料补齐录入（企业客服）</h3>
              <button class="modal-close" onClick={() => setMatModalOpen(false)}>×</button>
            </div>
            <div class="modal-body">
              <div style="background:var(--primary-light);padding:10px;border-radius:6px;margin-bottom:12px;font-size:13px;color:#1e3a8a">
                提示：逐项录入需补齐的材料，材料状态选"已补齐"或"已核验"即视为已到位；全部到位后可勾选"材料齐全后自动转办"。
              </div>
              <table class="table" style="margin:0 0 12px">
                <thead>
                  <tr>
                    <th style="width:38%">材料名称</th>
                    <th style="width:18%">状态</th>
                    <th style="width:20%">补齐人（选填）</th>
                    <th>备注</th>
                    <th style="width:50px"></th>
                  </tr>
                </thead>
                <tbody>
                  {matForm.map((m: MaterialItem, idx: number) => (
                    <tr key={idx}>
                      <td>
                        <input
                          type="text"
                          value={m.material_name}
                          onInput={(e: any) => updateMatItem(idx, 'material_name', e.target.value)}
                          placeholder="材料名称"
                          style="width:100%;padding:4px 6px;border:1px solid #d1d5db;border-radius:4px"
                        />
                      </td>
                      <td>
                        <select
                          value={m.material_status}
                          onChange={(e: any) => updateMatItem(idx, 'material_status', e.target.value)}
                          style="width:100%;padding:4px 6px;border:1px solid #d1d5db;border-radius:4px"
                        >
                          <option value="pending">待补齐</option>
                          <option value="supplemented">已补齐</option>
                          <option value="verified">已核验</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          value={m.supplemented_by || ''}
                          onInput={(e: any) => updateMatItem(idx, 'supplemented_by', e.target.value)}
                          placeholder="补齐人"
                          style="width:100%;padding:4px 6px;border:1px solid #d1d5db;border-radius:4px"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={m.remarks || ''}
                          onInput={(e: any) => updateMatItem(idx, 'remarks', e.target.value)}
                          placeholder="备注"
                          style="width:100%;padding:4px 6px;border:1px solid #d1d5db;border-radius:4px"
                        />
                      </td>
                      <td style="text-align:center">
                        <button
                          class="btn btn-danger btn-sm"
                          onClick={() => removeMatItem(idx)}
                          disabled={matForm.length <= 1}
                          style="padding:4px 8px"
                        >✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style="margin-bottom:12px">
                <button class="btn btn-sm" onClick={addMatItem} style="padding:4px 12px">＋ 新增材料项</button>
              </div>
              <div class="form-group">
                <label>备注（选填）</label>
                <textarea
                  value={matNotes}
                  onInput={(e: any) => setMatNotes(e.target.value)}
                  placeholder="录入说明"
                />
              </div>
              <div style="padding:8px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;font-size:13px;color:#065f46">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
                  <input
                    type="checkbox"
                    checked={matAutoTrans}
                    onChange={(e: any) => setMatAutoTrans(e.target.checked)}
                  />
                  材料齐全后自动转办（待分派→已转办），交由工程主管核验
                </label>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setMatModalOpen(false)} disabled={matSubmitting}>取消</button>
              <button class="btn btn-primary" onClick={handleMatSubmit} disabled={matSubmitting}>
                {matSubmitting ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

      {revModalOpen && (
        <div class="modal-overlay" onClick={() => setRevModalOpen(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>🔍 异常复核 / 冲突解除</h3>
              <button class="modal-close" onClick={() => setRevModalOpen(false)}>×</button>
            </div>
            <div class="modal-body">
              <div style="background:#fffbeb;border:1px solid #fde68a;padding:10px;border-radius:6px;margin-bottom:12px;font-size:13px;color:#92400e">
                复核说明必填；"通过"可自动解除冲突，"升级"将处理人变更为园区经理。
              </div>
              <div class="form-group">
                <label>复核结果</label>
                <select
                  value={revResult}
                  onChange={(e: any) => setRevResult(e.target.value as any)}
                  style="width:100%;padding:6px 8px;border:1px solid #d1d5db;border-radius:4px"
                >
                  <option value="resolved">✔ 通过（冲突解除）</option>
                  <option value="rejected">✗ 驳回（维持原异常）</option>
                  <option value="escalated">⬆ 升级至园区经理处理</option>
                </select>
              </div>
              <div class="form-group">
                <label>
                  复核说明<span style="color:var(--danger)">（必填）</span>
                </label>
                <textarea
                  value={revNotes}
                  onInput={(e: any) => setRevNotes(e.target.value)}
                  placeholder="请详细填写复核过程、判断依据和结果说明"
                />
              </div>
              <div class="form-group">
                <label>异常原因（选填，覆盖原异常原因）</label>
                <textarea
                  value={revException}
                  onInput={(e: any) => setRevException(e.target.value)}
                  placeholder="解除后可填写已无异常，或更新最新的异常说明"
                />
              </div>
              {revResult === 'resolved' && status === '待分派' && (
                <div style="padding:8px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;font-size:13px;color:#065f46;margin-bottom:12px">
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
                    <input
                      type="checkbox"
                      checked={revAutoTrans}
                      onChange={(e: any) => setRevAutoTrans(e.target.checked)}
                    />
                    复核通过后自动转办（待分派→已转办）
                  </label>
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setRevModalOpen(false)} disabled={revSubmitting}>取消</button>
              <button class="btn btn-warning" onClick={handleRevSubmit} disabled={revSubmitting || !revNotes.trim()}>
                {revSubmitting ? '提交中...' : '确认复核'}
              </button>
            </div>
          </div>
        </div>
      )}

      {ovModalOpen && (
        <div class="modal-overlay" onClick={() => setOvModalOpen(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>⏰ 逾期单据单独放行（园区经理）</h3>
              <button class="modal-close" onClick={() => setOvModalOpen(false)}>×</button>
            </div>
            <div class="modal-body">
              <div style="background:#fef2f2;border:1px solid #fecaca;padding:10px;border-radius:6px;margin-bottom:12px;font-size:13px;color:#991b1b">
                该申请逾期 {detail?.overdue_days ?? 0} 天，放行备注必填，操作后直接转入"已回访"状态并归档。
              </div>
              <div class="form-group">
                <label>当前状态</label>
                <div style="padding:8px 0;">
                  <span class={`badge badge-${status}`}>{status}</span>
                  <span style="margin:0 8px;">→</span>
                  <span class="badge badge-已回访">已回访（归档）</span>
                </div>
              </div>
              <div class="form-group">
                <label>
                  放行备注<span style="color:var(--danger)">（必填）</span>
                </label>
                <textarea
                  value={ovReleaseNotes}
                  onInput={(e: any) => setOvReleaseNotes(e.target.value)}
                  placeholder="请填写逾期原因核实情况、现场确认信息、审批结论"
                />
              </div>
              <div class="form-group">
                <label>异常原因（选填）</label>
                <textarea
                  value={ovException}
                  onInput={(e: any) => setOvException(e.target.value)}
                  placeholder="如：经现场核实，逾期因施工延期导致"
                />
              </div>
              <div class="form-group">
                <label>补充备注（选填）</label>
                <textarea
                  value={ovNotes}
                  onInput={(e: any) => setOvNotes(e.target.value)}
                  placeholder="其他记录"
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setOvModalOpen(false)} disabled={ovSubmitting}>取消</button>
              <button
                class="btn"
                style="background:var(--danger);color:#fff;border-color:var(--danger)"
                onClick={handleOvSubmit}
                disabled={ovSubmitting || !ovReleaseNotes.trim()}
              >
                {ovSubmitting ? '提交中...' : '确认放行并归档'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

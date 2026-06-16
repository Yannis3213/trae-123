import { useState, useEffect } from 'preact/hooks';
import { getApplication, transitionStatus, returnForCorrection } from '../api';

interface DetailPageProps {
  id: string;
  currentRole: string;
}

const MATERIAL_STATUS_MAP: Record<string, string> = {
  complete: '齐全',
  incomplete: '不完整',
  supplementing: '补正中',
};

function formatTime(t: string | null | undefined) {
  if (!t) return '-';
  return t.replace('T', ' ').slice(0, 19);
}

export default function DetailPage({ id, currentRole }: DetailPageProps) {
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAction, setModalAction] = useState('');
  const [modalTargetStatus, setModalTargetStatus] = useState('');
  const [modalNotes, setModalNotes] = useState('');
  const [modalExceptionReason, setModalExceptionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const numericId = Number(id);

  async function fetchDetail() {
    try {
      setLoading(true);
      setError('');
      const res = await getApplication(numericId);
      setDetail(res);
    } catch (e: any) {
      setError(e.message || '加载详情失败');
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
    setModalOpen(true);
  }

  async function handleConfirm() {
    if (submitting) return;
    if (modalAction === '补正' && !modalExceptionReason.trim()) {
      return;
    }
    if (modalAction === '退回补正' && !modalExceptionReason.trim()) {
      return;
    }
    try {
      setSubmitting(true);
      if (modalAction === '退回补正') {
        await returnForCorrection(numericId, {
          operator: currentRole,
          operator_role: currentRole,
          exception_reason: modalExceptionReason,
          notes: modalNotes || undefined,
        });
      } else {
        await transitionStatus(numericId, {
          new_status: modalTargetStatus,
          operator: currentRole,
          operator_role: currentRole,
          notes: modalNotes || undefined,
          exception_reason: modalAction === '补正' ? modalExceptionReason : undefined,
        });
      }
      setModalOpen(false);
      await fetchDetail();
    } catch (e: any) {
      setError(e.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !detail) {
    return <div class="loading">加载中...</div>;
  }

  if (error && !detail) {
    return <div class="empty-state"><div class="empty-text" style="color:var(--danger)">{error}</div></div>;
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
    return status === '待分派' || status === '已转办';
  }

  function canSupplement() {
    return status === '待分派';
  }

  return (
    <div>
      <div class="flex items-center mb">
        <button class="btn" onClick={() => window.history.back()}>← 返回列表</button>
        <h2 style="margin-left:12px;font-size:18px;font-weight:600;">申请详情</h2>
      </div>

      {error && <div style="color:var(--danger);margin-bottom:12px;">{error}</div>}

      <div class="card">
        <div class="card-header">基本信息</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px 24px;">
          <div><strong>申请编号：</strong>{detail.application_no || '-'}</div>
          <div><strong>状态：</strong><span class={`badge badge-${status}`}>{status}</span></div>
          <div><strong>版本：</strong>{detail.version ?? '-'}</div>
          <div><strong>模块：</strong>{detail.module || '-'}</div>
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
        <div class="card-header">材料状态</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px 24px;">
          <div>
            <strong>材料状态：</strong>
            <span class={`badge ${detail.materials_status === 'complete' ? 'badge-已回访' : detail.materials_status === 'incomplete' ? 'badge-待分派' : 'badge-已转办'}`}>
              {MATERIAL_STATUS_MAP[detail.materials_status] || detail.materials_status || '-'}
            </span>
          </div>
          <div><strong>缺失材料说明：</strong>{detail.missing_materials_desc || '-'}</div>
          <div><strong>补正次数：</strong>{detail.correction_count ?? 0}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">处理信息</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px 24px;">
          <div>
            <strong>当前处理人：</strong>
            {detail.current_handler_name ? `${detail.current_handler_name}(${detail.current_handler || '-'})` : detail.current_handler || '-'}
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
              ? <span style="color:var(--danger);font-weight:600;">⚠ 是（逾期{detail.overdue_days ?? '?'}天）</span>
              : '否'
            }
          </div>
          <div><strong>逾期天数：</strong>{detail.overdue_days ?? '-'}</div>
          <div><strong>审计备注：</strong>{detail.audit_notes || '-'}</div>
        </div>
      </div>

      {(canTransition() || canReturn() || canSupplement()) && (
        <div class="card">
          <div class="card-header">操作</div>
          <div class="flex gap flex-wrap">
            {canTransition() && (
              <button
                class="btn btn-primary"
                onClick={() => openModal(
                  status === '待分派' ? '转办' : '回访确认',
                  status === '待分派' ? '已转办' : '已回访'
                )}
              >
                {status === '待分派' ? '转办' : '回访确认'}
              </button>
            )}
            {canReturn() && (
              <button
                class="btn btn-warning"
                onClick={() => openModal('退回补正', '')}
              >
                退回补正
              </button>
            )}
            {canSupplement() && (
              <button
                class="btn"
                onClick={() => openModal('补正', '待分派')}
              >
                补正
              </button>
            )}
          </div>
        </div>
      )}

      <div class="card">
        <div class="card-header">审计轨迹</div>
        {logs.length === 0 ? (
          <div class="empty-state"><div class="empty-text">暂无审计记录</div></div>
        ) : (
          <div class="timeline">
            {logs.map((log: any, idx: number) => (
              <div class="timeline-item" key={idx}>
                <div class="timeline-time">{formatTime(log.created_at)}</div>
                <div class="timeline-content">
                  <strong>{log.action}</strong>
                  {log.detail ? ` - ${log.detail}` : ''}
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
                  <div style="padding:8px 0;font-weight:500;">{modalTargetStatus}</div>
                </div>
              )}
              <div class="form-group">
                <label>备注</label>
                <textarea
                  value={modalNotes}
                  onInput={(e: any) => setModalNotes(e.target.value)}
                  placeholder="请输入备注（选填）"
                />
              </div>
              <div class="form-group">
                <label>
                  异常原因{(modalAction === '补正' || modalAction === '退回补正') ? '（必填）' : '（选填）'}
                </label>
                <textarea
                  value={modalExceptionReason}
                  onInput={(e: any) => setModalExceptionReason(e.target.value)}
                  placeholder="请输入异常原因"
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setModalOpen(false)} disabled={submitting}>取消</button>
              <button
                class="btn btn-primary"
                onClick={handleConfirm}
                disabled={
                  submitting ||
                  ((modalAction === '补正' || modalAction === '退回补正') && !modalExceptionReason.trim())
                }
              >
                {submitting ? '提交中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { component$, useContext, useSignal, useStore, $, useTask$, useVisibleTask$ } from '@builder.io/qwik';
import { useNavigate, useLocation, type DocumentHead } from '@builder.io/qwik-city';
import { api, clearAuth, getToken, type OrderDetail, type Attachment, type OverdueStatus } from '~/api';
import { AppContext } from '../layout';
import AppShell from '~/components/AppShell';
import dayjs from 'dayjs';

const STAGE_LABELS: Record<string, string> = {
  borrow: '借用申请阶段',
  usage: '使用登记阶段',
  return: '归还验收阶段',
  overdue: '逾期补正阶段',
};
const STAGE_REQ: Record<string, string> = {
  borrow: '借用申请单',
  usage: '使用登记记录',
  return: '归还验收凭证',
  overdue: '逾期说明附件',
};

export default component$(() => {
  const loc = useLocation();
  const nav = useNavigate();
  const app = useContext(AppContext);
  const id = loc.params.id;
  const loading = useSignal(false);
  const detail = useSignal<OrderDetail | null>(null);
  const actionModal = useSignal<string>('');
  const actionComment = useSignal('');
  const actionException = useSignal('');
  const actionSubmitting = useSignal(false);
  const showUpload = useSignal<'' | 'borrow' | 'usage' | 'return' | 'overdue'>('');
  const uploadStage = useSignal<'borrow' | 'usage' | 'return' | 'overdue'>('borrow');
  const uploadFileName = useSignal('');
  const uploadNote = useSignal('');
  const noteText = useSignal('');
  const noteTag = useSignal<string>('');
  const pendingActionFromFail = useSignal<string>('');
  const lastOverdueFixed = useSignal(false);

  const loadDetail = $(async () => {
    if (!id) return;
    loading.value = true;
    try {
      const r = await api.getOrder(id);
      if (r.code === 0) {
        const prevFixed = detail.value?.overdue_status?.fixed || false;
        detail.value = r.data;
        const nowFixed = r.data.overdue_status?.fixed || false;
        if (!prevFixed && nowFixed && pendingActionFromFail.value) {
          app.showToast('✅ 逾期补正已完成，正在继续办理动作', 'success');
          const act = pendingActionFromFail.value;
          pendingActionFromFail.value = '';
          setTimeout(() => openAction(act), 300);
        }
        lastOverdueFixed.value = nowFixed;
      } else if (r.code === 401) {
        clearAuth();
        nav('/');
      } else {
        app.showToast(r.message || '加载失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    } finally {
      loading.value = false;
    }
  });

  useVisibleTask$(() => {
    const t = getToken();
    if (!t) { nav('/'); return; }
    loadDetail();

    if (typeof window !== 'undefined') {
      const key = `batch_fail_${id}`;
      const raw = sessionStorage.getItem(key);
      if (raw) {
        try {
          const info = JSON.parse(raw);
          batchFailHint.value = info;
          if (info.error_type === 'overdue_block' && info.batchAction) {
            pendingActionFromFail.value = info.batchAction;
          }
        } catch {}
        sessionStorage.removeItem(key);
      }
    }
  });

  const batchFailHint = useSignal<any>(null);
  const dismissFailHint = $(() => { batchFailHint.value = null; });

  const getAttachs = (stage: 'borrow' | 'usage' | 'return') => {
    return (detail.value?.attachments || []).filter(a => a.stage === stage);
  };

  const hasEvidence = (stage: 'borrow' | 'usage' | 'return') => getAttachs(stage).length > 0;

  const ACTION_EVIDENCE_STAGE: Record<string, 'borrow' | 'usage' | 'return' | null> = {
    submit: 'borrow',
    resubmit: 'borrow',
    correct: null,
    verify_pass: 'borrow',
    verify_fail: null,
    review_pass: 'borrow',
    review_fail: null,
    submit_usage: 'usage',
    submit_return: 'return',
    archive: 'return',
    reject_archive: null,
  };

  const STAGE_NAMES: Record<string, string> = {
    borrow: '借用申请',
    usage: '使用登记',
    return: '归还验收',
    overdue: '逾期说明',
  };

  const openAction = $((action: string) => {
    const needStage = ACTION_EVIDENCE_STAGE[action];
    if (needStage && !hasEvidence(needStage)) {
      if (confirm(`⚠️ 动作【${action}】需要【${STAGE_NAMES[needStage]}】证据，但当前尚未上传。\n\n是否先跳转到【${STAGE_NAMES[needStage]}】上传区，补完证据后再办理？`)) {
        openUpload(needStage);
        actionAfterUpload.value = action;
      }
      return;
    }
    actionModal.value = action;
    actionComment.value = '';
    actionException.value = '';
  });

  const actionAfterUpload = useSignal<string>('');

  const submitAction = $(async () => {
    if (!detail.value) return;
    actionSubmitting.value = true;
    try {
      const payload: any = {
        action: actionModal.value,
        comment: actionComment.value,
        version: detail.value.order.version,
      };
      if (actionModal.value === 'verify_fail' || actionModal.value === 'review_fail' || actionModal.value === 'reject_archive') {
        payload.exception_reason = actionException.value || actionComment.value || '退回补正';
      }
      const r = await api.orderAction(id, payload);
      if (r.code === 0) {
        app.showToast(r.message, 'success');
        actionModal.value = '';
        actionSubmitting.value = false;
        detail.value = r.data;
        app.refreshList();
        return;
      } else {
        const err = r as any;
        if (err.error_type === 'missing_evidence' && err.evidence_stage) {
          const stage = err.evidence_stage as any;
          actionModal.value = '';
          app.showToast(`${r.message}，已自动跳转上传`, 'error');
          openUpload(stage);
          actionAfterUpload.value = payload.action;
        } else if (err.error_type === 'overdue_block') {
          actionModal.value = '';
          const missing: string[] = err.missing_items || [];
          const hasAttach = !missing.includes('逾期说明附件');
          const hasNote = !missing.includes('催还记录备注');
          pendingActionFromFail.value = payload.action;
          app.showToast(r.message || '逾期拦截，请先补正', 'error');
          if (!hasAttach) {
            setTimeout(() => openUpload('overdue'), 200);
          } else if (!hasNote) {
            app.showToast('请到【审计备注】区域添加一条「催还记录」', 'info');
          }
        } else {
          let msg = r.message || '处理失败';
          if (err.current_version && detail.value.order.version !== err.current_version) {
            msg += `（当前最新版本v${err.current_version}）`;
          }
          app.showToast(msg, 'error');
        }
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    }
    actionSubmitting.value = false;
  });

  const openUpload = $((stage: 'borrow' | 'usage' | 'return' | 'overdue') => {
    uploadStage.value = stage;
    if (stage === 'overdue') {
      uploadFileName.value = `逾期说明-${o?.order_no || 'demo'}-${dayjs().format('MMDDHHmm')}.pdf`;
    } else {
      uploadFileName.value = `补录-${STAGE_NAMES[stage]}证据-${dayjs().format('MMDDHHmm')}.pdf`;
    }
    uploadNote.value = '';
    showUpload.value = stage;
  });

  const doUpload = $(async () => {
    if (!uploadFileName.value) { app.showToast('请输入文件名', 'error'); return; }
    try {
      const r = await api.uploadAttachment(id, {
        stage: uploadStage.value,
        file_name: uploadFileName.value,
        file_content_base64: btoa(`模拟文件内容: ${uploadFileName.value} @ ${Date.now()}`),
        note: uploadNote.value,
      });
      if (r.code === 0) {
        const stageLabel = STAGE_NAMES[uploadStage.value];
        app.showToast(`${stageLabel}证据已上传`, 'success');
        showUpload.value = '';

        const pendingAction = actionAfterUpload.value;
        actionAfterUpload.value = '';
        await loadDetail();

        if (pendingAction) {
          setTimeout(() => {
            if (hasEvidence(ACTION_EVIDENCE_STAGE[pendingAction] as any) || !ACTION_EVIDENCE_STAGE[pendingAction]) {
              openAction(pendingAction);
            } else {
              app.showToast('证据尚未齐，请继续补录', 'info');
            }
          }, 300);
        }
      } else {
        app.showToast(r.message || '上传失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    }
  });

  const delAttach = $(async (aid: string) => {
    if (!confirm('确认删除该附件？')) return;
    try {
      const r = await api.deleteAttachment(aid);
      if (r.code === 0) {
        app.showToast('已删除', 'success');
        loadDetail();
      } else {
        app.showToast(r.message || '删除失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    }
  });

  const addNote = $(async () => {
    if (!noteText.value.trim()) { app.showToast('请输入备注内容', 'error'); return; }
    try {
      const tag = noteTag.value || null;
      const r = await api.addNote(id, noteText.value.trim(), tag || undefined);
      if (r.code === 0) {
        app.showToast(tag === 'overdue_reminder' ? '催还记录已添加，逾期补正进度已更新' : '备注已添加', 'success');
        noteText.value = '';
        noteTag.value = '';
        loadDetail();
      } else {
        app.showToast(r.message || '添加失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    }
  });

  const o = detail.value?.order;
  const isArchived = o?.status === 'archived';

  return (
    <AppShell>
      <div class="page-head">
        <h2 class="page-title">
          <span class="back-btn" onClick$={() => nav('/orders')} title="返回列表">←</span>
          仪器借用单详情
        </h2>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {o && (
            <>
              <span style={{ fontFamily: 'monospace', color: '#64748b' }}>
                {o.order_no} · v{o.version}
              </span>
              <span class={`badge ${
                o.display_status === '核验失败' ? 'badge-danger' :
                o.display_status === '核验完成' ? 'badge-success' :
                'badge-primary'
              }`}>
                {o.display_status}
              </span>
              {o.warning_level === 'overdue' && <span class="badge badge-danger">⚠️ 逾期</span>}
              {o.warning_level === 'warning' && <span class="badge badge-warning">⏰ 临期</span>}
            </>
          )}
          <button onClick$={loadDetail} disabled={loading.value}>
            {loading.value ? '加载中' : '🔄 刷新'}
          </button>
        </div>
      </div>

      {loading.value && !detail.value && <div class="card"><div class="loading">加载中...</div></div>}

      {batchFailHint.value && (
        <div class="card" style={{ borderLeft: '4px solid #dc2626', background: '#fff5f5', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '15px', color: '#991b1b' }}>
                🔴 批量处理失败回跳通知
              </h3>
              <div style={{ fontSize: '13px', color: '#7f1d1d', marginBottom: '6px' }}>
                <strong>失败原因：</strong>{batchFailHint.value.reason}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                最新状态：{batchFailHint.value.current_status || '未知'} · 最新版本：{batchFailHint.value.current_version ? 'v' + batchFailHint.value.current_version : '—'}
                {batchFailHint.value.current_warning && ` · 预警等级：${batchFailHint.value.current_warning}`}
                {batchFailHint.value.error_type && ` · 错误类型：${batchFailHint.value.error_type}`}
              </div>
              <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {batchFailHint.value.error_type === 'overdue_block' && (
                  <button class="sm danger" onClick$={() => {
                    app.showToast('请在下方【审计备注】区域添加催还记录，再到【三阶段证据链】补充逾期说明附件', 'info');
                  }}>📋 去添加逾期说明和催还记录</button>
                )}
                {batchFailHint.value.error_type === 'missing_evidence' && batchFailHint.value.evidence_stage && (
                  <button class="sm warning" onClick$={() => openUpload(batchFailHint.value.evidence_stage)}>
                    ⬆️ 去补录【{STAGE_NAMES[batchFailHint.value.evidence_stage]}】证据
                  </button>
                )}
                {(batchFailHint.value.error_type === 'version_conflict' || batchFailHint.value.current_version) && (
                  <button class="sm primary" onClick$={() => loadDetail()}>🔄 刷新获取最新版本</button>
                )}
              </div>
            </div>
            <button class="ghost sm" onClick$={dismissFailHint}>✕</button>
          </div>
        </div>
      )}

      {o.warning_level === 'overdue' && detail.value && (
        <div class="card" style={{
          borderLeft: `4px solid ${detail.value.overdue_status?.fixed ? '#16a34a' : '#dc2626'}`,
          background: detail.value.overdue_status?.fixed ? '#f0fdf4' : '#fff5f5',
          marginBottom: '16px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 260 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '15px', color: detail.value.overdue_status?.fixed ? '#166534' : '#991b1b' }}>
                {detail.value.overdue_status?.fixed ? '🟢 逾期补正完成，可正常办理' : '🔴 逾期办理提醒（需补正后才能推进）'}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', marginBottom: '12px' }}>
                <div style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  background: detail.value.overdue_status?.has_attachment ? '#dcfce7' : '#fee2e2',
                  fontSize: '12px',
                  color: detail.value.overdue_status?.has_attachment ? '#166534' : '#991b1b',
                }}>
                  {detail.value.overdue_status?.has_attachment ? '✅' : '❌'} 逾期说明附件
                </div>
                <div style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  background: detail.value.overdue_status?.has_reminder_note ? '#dcfce7' : '#fee2e2',
                  fontSize: '12px',
                  color: detail.value.overdue_status?.has_reminder_note ? '#166534' : '#991b1b',
                }}>
                  {detail.value.overdue_status?.has_reminder_note ? '✅' : '❌'} 催还记录备注
                </div>
              </div>
              {pendingActionFromFail.value && (
                <div style={{ fontSize: '12px', color: '#78350f', background: '#fef3c7', padding: '6px 10px', borderRadius: '6px', marginBottom: '10px' }}>
                  🔗 待继续动作：<strong>{pendingActionFromFail.value}</strong>，补正完成后将自动弹出办理确认框
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {!detail.value.overdue_status?.has_attachment && (
                <button class="sm danger" onClick$={() => openUpload('overdue')}>
                  📄 上传逾期说明
                </button>
              )}
              {!detail.value.overdue_status?.has_reminder_note && (
                <button class="sm warning" onClick$={() => {
                  noteTag.value = 'overdue_reminder';
                  noteText.value = '已电话/当面联系申请人催还，承诺X月X日前归还并补充说明';
                  app.showToast('已填入催还模板，请修改后提交', 'info');
                  document.querySelector('#note-input')?.focus();
                }}>
                  📌 快捷加催还记录
                </button>
              )}
              {pendingActionFromFail.value && detail.value.overdue_status?.fixed && (
                <button class="sm success" onClick$={() => {
                  const act = pendingActionFromFail.value;
                  pendingActionFromFail.value = '';
                  openAction(act);
                }}>
                  ▶️ 继续办理 {pendingActionFromFail.value}
                </button>
              )}
              {pendingActionFromFail.value && !detail.value.overdue_status?.fixed && (
                <button class="sm primary ghost" onClick$={() => { pendingActionFromFail.value = ''; }}>
                  取消待办动作
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {detail.value && o && (
        <div class="grid-2">
          <div>
            <div class="card">
              <h3 class="card-title">📑 借用单基本信息</h3>
              <div class="detail-grid">
                <div class="detail-item"><span class="k">借用单号</span><span class="v" style={{ fontFamily: 'monospace' }}>{o.order_no}</span></div>
                <div class="detail-item"><span class="k">版本号</span><span class="v">v{o.version}</span></div>
                <div class="detail-item"><span class="k">申请人</span><span class="v">{o.applicant}</span></div>
                <div class="detail-item"><span class="k">学院部门</span><span class="v">{o.department}</span></div>
                <div class="detail-item full" />
                <div class="detail-item"><span class="k">仪器名称</span><span class="v">{o.instrument_name}</span></div>
                <div class="detail-item"><span class="k">型号规格</span><span class="v">{o.instrument_model || '—'}</span></div>
                <div class="detail-item"><span class="k">资产编号</span><span class="v">{o.serial_no || '—'}</span></div>
                <div class="detail-item"><span class="k">数量</span><span class="v">{o.quantity} 台</span></div>
                <div class="detail-item full" />
                <div class="detail-item"><span class="k">借用日期</span><span class="v">{o.borrow_date}</span></div>
                <div class="detail-item"><span class="k">预计归还</span><span class="v">
                  {o.expected_return_date}
                  {o.warning_level === 'overdue' && <span style={{ color: '#dc2626', marginLeft: '6px' }}>(逾期{dayjs().diff(o.expected_return_date, 'day')}天)</span>}
                  {o.warning_level === 'warning' && <span style={{ color: '#d97706', marginLeft: '6px' }}>(临期{dayjs(o.expected_return_date).diff(dayjs(), 'day') + 1}天)</span>}
                </span></div>
                <div class="detail-item"><span class="k">实际归还</span><span class="v">{o.actual_return_date || '—'}</span></div>
                <div class="detail-item"><span class="k">创建人</span><span class="v">{detail.value.creator?.name || o.created_by}</span></div>
                <div class="detail-item full" />
                <div class="detail-item"><span class="k">单据状态</span><span class="v">
                  <span class={`badge ${o.display_status === '核验失败' ? 'badge-danger' : o.display_status === '核验完成' ? 'badge-success' : 'badge-primary'}`}>
                    {o.display_status}
                  </span>
                  <span style={{ marginLeft: '8px', fontSize: '12px', color: '#64748b' }}>({o.status_name})</span>
                </span></div>
                <div class="detail-item"><span class="k">当前处理角色</span><span class="v">{o.handler_role_name || '—'}</span></div>
                <div class="detail-item full" />
                <div class="detail-item full"><span class="k">使用目的</span><span class="v">{o.purpose}</span></div>
                {o.overdue_reason && (
                  <div class="detail-item full" style={{ padding: '10px 12px', background: '#fef2f2', borderRadius: '6px' }}>
                    <span class="k">⚠️ 逾期原因</span><span class="v" style={{ color: '#991b1b' }}>{o.overdue_reason}</span>
                  </div>
                )}
              </div>
            </div>

            <div class="card">
              <h3 class="card-title">🔗 四阶段证据链</h3>
              {(['borrow', 'usage', 'return', 'overdue'] as const).map(stage => (
                <div key={stage} class={`evidence-block ${stage}`}>
                  <div class="title">
                    <div>
                      {STAGE_LABELS[stage]} · <span class="stage-tag">{STAGE_REQ[stage]}</span>
                      <span style={{ marginLeft: '10px', fontSize: '12px' }}>
                        {hasEvidence(stage) ? (
                          <span style={{ color: '#16a34a' }}>✅ 已上传</span>
                        ) : (
                          <span style={{ color: stage === 'overdue' && o?.warning_level !== 'overdue' ? '#94a3b8' : '#dc2626' }}>
                            {stage === 'overdue' && o?.warning_level !== 'overdue' ? '⚠️ 非逾期单无需上传' : '❌ 缺少证据'}
                          </span>
                        )}
                      </span>
                    </div>
                    {!isArchived && !(stage === 'overdue' && o?.warning_level !== 'overdue') && (
                      <button class="sm" onClick$={() => openUpload(stage)}>
                        上传{stage === 'borrow' ? '借用申请' : stage === 'usage' ? '使用登记' : stage === 'return' ? '归还验收' : '逾期说明'}
                      </button>
                    )}
                  </div>
                  <div class="attach-list">
                    {getAttachs(stage).length === 0 && (
                      <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#94a3b8' }}>
                        暂无{STAGE_REQ[stage]}
                        {stage === 'overdue' && <span>（仅逾期单据需要）</span>}
                      </div>
                    )}
                    {getAttachs(stage).map((a: Attachment) => (
                      <div key={a.id} class="attach-item">
                        <div class="info">
                          <div>
                            <div style={{ fontWeight: 500 }}>{a.file_name}</div>
                            <div class="meta">
                              上传于 {dayjs(a.uploaded_at).format('MM-DD HH:mm')}
                              {a.note ? ` · ${a.note}` : ''}
                            </div>
                          </div>
                        </div>
                        {!isArchived && a.uploaded_by === app.user?.id && (
                          <button class="sm danger ghost" onClick$={() => delAttach(a.id)}>删除</button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div class="card">
              <h3 class="card-title">📝 办理动作</h3>
              {detail.value.can_actions.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
                  当前角色在此状态下无可用办理动作
                  {isArchived && <div style={{ marginTop: '8px', color: '#16a34a' }}>✅ 单据已完成归档</div>}
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {detail.value.can_actions.map(a => (
                    <button
                      key={a.action}
                      class={
                        a.action.includes('pass') || a.action === 'archive' ? 'success' :
                        a.action.includes('fail') || a.action === 'reject_archive' ? 'danger' :
                        a.action.includes('correct') ? 'warning' : 'primary'
                      }
                      onClick$={() => openAction(a.action)}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div class="card">
              <h3 class="card-title">
                <span>🕒 处理时间线</span>
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 'normal' }}>
                  共 {detail.value.records.length} 条记录
                </span>
              </h3>
              <div class="timeline">
                {detail.value.records.map(r => (
                  <div
                    key={r.id}
                    class={`timeline-item ${
                      r.action.includes('fail') || r.action === 'reject_archive' ? 'danger' :
                      r.action.includes('pass') || r.action === 'archive' ? 'success' : ''
                    }`}
                  >
                    <div class="timeline-head">
                      <span class="actor">{r.actor_name}</span>
                      <span class="role">{r.actor_role_name}</span>
                      <span class="time">{dayjs(r.created_at).format('YYYY-MM-DD HH:mm:ss')}</span>
                    </div>
                    <div class="timeline-action">
                      <span class="badge badge-primary">{r.action_name}</span>
                      {r.evidence_stage && (
                        <span class="timeline-evidence">证据:{STAGE_LABELS[r.evidence_stage]}</span>
                      )}
                      <span style={{ fontSize: '11px', color: '#94a3b8', marginLeft: '6px' }}>
                        v{r.version_after}
                      </span>
                    </div>
                    {r.comment && <div class="timeline-comment">💬 {r.comment}</div>}
                    {r.exception_reason && (
                      <div class="timeline-exception">⛔ 异常/退回原因：{r.exception_reason}</div>
                    )}
                    {r.from_status && (
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                        状态流转：{r.from_status} → <strong>{r.to_status}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div class="card">
              <h3 class="card-title">📌 审计备注</h3>
              <div style={{ marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label style={{ fontSize: '12px', color: '#64748b' }}>
                    标签：
                    <select bind:value={noteTag} style={{
                      marginLeft: '4px',
                      padding: '4px 8px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      fontSize: '12px',
                      background: 'white',
                    }}>
                      <option value="">无标签</option>
                      <option value="overdue_reminder">催还记录</option>
                      <option value="correction_note">补正说明</option>
                      <option value="general">一般备注</option>
                    </select>
                  </label>
                  {noteTag.value === 'overdue_reminder' && (
                    <button class="sm ghost" onClick$={() => {
                      noteText.value = '已电话/当面联系申请人催还，承诺X月X日前归还并补充说明';
                    }}>填入催还模板</button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="note-input"
                    style={{ flex: 1 }}
                    placeholder={noteTag.value === 'overdue_reminder' ? '添加催还记录（如：已电话联系张老师，承诺2026-06-15前归还）' : '添加审计备注/补充说明'}
                    bind:value={noteText}
                    onKeyDown$={(e: any) => e.key === 'Enter' && addNote()}
                  />
                  <button class="primary" onClick$={addNote}>
                    {noteTag.value === 'overdue_reminder' ? '添加催还记录' : '添加备注'}
                  </button>
                </div>
              </div>
              <div>
                {detail.value.notes.length === 0 && (
                  <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                    暂无备注
                  </div>
                )}
                {detail.value.notes.map(n => (
                  <div key={n.id} class="note-item">
                    <div class="note-meta">
                      <span>
                        {n.created_name || n.created_by} · {n.created_role || ''}
                        {n.tag === 'overdue_reminder' && (
                          <span style={{
                            marginLeft: '6px',
                            background: '#fef3c7',
                            color: '#92400e',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            fontSize: '11px',
                          }}>催还记录</span>
                        )}
                        {n.tag && n.tag !== 'overdue_reminder' && (
                          <span style={{
                            marginLeft: '6px',
                            background: '#e0e7ff',
                            color: '#3730a3',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            fontSize: '11px',
                          }}>{n.tag}</span>
                        )}
                      </span>
                      <span>{dayjs(n.created_at).format('MM-DD HH:mm')}</span>
                    </div>
                    <div>{n.note}</div>
                    {n.exception_reason && (
                      <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '4px' }}>
                        ⛔ 异常原因：{n.exception_reason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {actionModal.value && (
        <div class="modal-mask" onClick$={() => !actionSubmitting.value && (actionModal.value = '')}>
          <div class="modal" onClick$={(e: Event) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>⚠️ 确认办理动作</h3>
              <button class="ghost sm" disabled={actionSubmitting.value} onClick$={() => (actionModal.value = '')}>✕</button>
            </div>
            <div class="modal-body">
              <div style={{ padding: '14px', background: '#eff6ff', borderRadius: '8px', marginBottom: '16px', border: '1px solid #bfdbfe' }}>
                <div style={{ marginBottom: '6px' }}>
                  单据：<strong style={{ fontFamily: 'monospace' }}>{o?.order_no}</strong>
                </div>
                <div style={{ marginBottom: '6px' }}>
                  当前状态：<span class={`badge ${o?.display_status === '核验失败' ? 'badge-danger' : 'badge-primary'}`}>{o?.display_status}</span>
                </div>
                <div>
                  执行动作：<strong style={{ color: '#1e40af' }}>{
                    detail.value?.can_actions.find(a => a.action === actionModal.value)?.label || actionModal.value
                  }</strong>
                </div>
              </div>

              {o?.warning_level === 'overdue' && (
                <div style={{
                  padding: '12px 14px', background: '#fef2f2', borderRadius: '8px',
                  marginBottom: '16px', border: '1px solid #fecaca', color: '#991b1b', fontSize: '13px'
                }}>
                  ⚠️ 该单据已 <strong>逾期</strong>，直接推进将被系统拦截。
                  请先：1) 到【三阶段证据链】补充逾期说明附件；2) 到【审计备注】记录催还过程。
                  完成后再尝试办理。
                </div>
              )}

              {(actionModal.value === 'verify_fail' || actionModal.value === 'review_fail' || actionModal.value === 'reject_archive') && (
                <div class="field">
                  <label>⛔ 退回/异常原因 *</label>
                  <textarea bind:value={actionException} rows={3} placeholder="请明确说明核验失败/退回的具体原因，便于登记员补正" />
                </div>
              )}

              <div class="field" style={{ marginBottom: 0 }}>
                <label>办理备注 {
                  (actionModal.value === 'verify_fail' || actionModal.value === 'review_fail' || actionModal.value === 'reject_archive')
                    ? '（可选）' : '（如涉及状态变更请说明理由）'
                }</label>
                <textarea bind:value={actionComment} rows={3} placeholder="记录本次办理的说明，将永久存入处理时间线" />
              </div>

              <div style={{ marginTop: '14px', padding: '10px 12px', background: '#f8fafc', borderRadius: '6px', fontSize: '12px', color: '#64748b' }}>
                🔒 提交前系统将校验：<br />
                ① 当前角色是否有权限执行此动作<br />
                ② 处理人归属是否匹配<br />
                ③ 当前单据状态是否允许此流转<br />
                ④ 版本号是否为最新（防重复提交）<br />
                ⑤ 是否上传了必要证据附件<br />
                ⑥ 逾期单据会被拦截
              </div>
            </div>
            <div class="modal-foot">
              <button disabled={actionSubmitting.value} onClick$={() => (actionModal.value = '')}>取消</button>
              <button
                class="primary"
                disabled={actionSubmitting.value}
                onClick$={submitAction}
              >
                {actionSubmitting.value ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUpload.value && (
        <div class="modal-mask" onClick$={() => (showUpload.value = '')}>
          <div class="modal" onClick$={(e: Event) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>⬆️ 上传{STAGE_LABELS[uploadStage.value]}</h3>
              <button class="ghost sm" onClick$={() => (showUpload.value = '')}>✕</button>
            </div>
            <div class="modal-body">
              <div class="upload-area" onClick$={() => {
                uploadFileName.value = `${STAGE_REQ[uploadStage.value]}_${o?.order_no || 'demo'}_${Date.now().toString().slice(-5)}.pdf`;
                app.showToast('已模拟选择文件', 'info');
              }}>
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>📤</div>
                <div><strong>点击模拟选择文件</strong> 或拖拽到此处</div>
                <div style={{ fontSize: '12px', marginTop: '4px' }}>
                  演示环境：点击即可生成演示文件名，无需真实文件
                </div>
              </div>
              {uploadFileName.value && (
                <div style={{ marginTop: '12px', padding: '10px 12px', background: '#f0fdf4', borderRadius: '6px', fontSize: '13px', color: '#166534' }}>
                  ✅ 已选择：{uploadFileName.value}
                </div>
              )}
              <div class="field" style={{ marginTop: '16px' }}>
                <label>文件名称 *</label>
                <input bind:value={uploadFileName} placeholder="完整文件名，含后缀" />
              </div>
              <div class="field" style={{ marginBottom: 0 }}>
                <label>备注说明（可选）</label>
                <textarea bind:value={uploadNote} rows={2} placeholder="如：补正版本/签字扫描件等" />
              </div>
            </div>
            <div class="modal-foot">
              <button onClick$={() => (showUpload.value = '')}>取消</button>
              <button class="primary" onClick$={doUpload}>确认上传</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
});

export const head: DocumentHead = {
  title: '借用单详情 - 高校实验室-月底集中处理仪器借用单系统',
};

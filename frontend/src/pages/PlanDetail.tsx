import { Component, createSignal, createEffect, For, Show } from 'solid-js';
import { useNavigate, useParams } from '../router';
import { api, type TreatmentPlanDetail, ROLE_LABEL } from '../api';
import { authStore } from '../store';

const FIELD_LABEL: Record<string, string> = {
  diagnosis: '诊断',
  treatment_content: '治疗内容',
  estimated_fee: '预估费用',
  next_visit_date: '下次复诊日期',
  remarks: '备注',
  patient_age: '患者年龄',
  patient_name: '患者姓名',
  patient_phone: '联系电话',
  patient_gender: '患者性别',
};

type TabKey = 'original' | 'supplementary' | 'audit' | 'exceptions';

const PlanDetail: Component = () => {
  const nav = useNavigate();
  const params = useParams();
  const planId = () => Number(params.id);
  const user = authStore.user();
  const [detail, setDetail] = createSignal<TreatmentPlanDetail | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal('');
  const [tab, setTab] = createSignal<TabKey>('original');
  const [toast, setToast] = createSignal<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [showCorrect, setShowCorrect] = createSignal(false);
  const [showProcess, setShowProcess] = createSignal(false);
  const [showReview, setShowReview] = createSignal(false);

  const [correctForm, setCorrectForm] = createSignal({
    diagnosis: '', treatment_content: '', estimated_fee: 0,
    next_visit_date: '', remarks: '', correction_reason: '',
  });
  const [processForm, setProcessForm] = createSignal({
    target_status: '', remark: '', exception_reason: '',
  });
  const [reviewForm, setReviewForm] = createSignal({ passed: true as boolean, review_remark: '' });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setDetail(await api.getPlan(planId()));
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    load();
  });

  const flashToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const handleCorrect = async () => {
    if (!correctForm().correction_reason.trim()) {
      flashToast('error', '请填写补正原因');
      return;
    }
    const payload: any = { correction_reason: correctForm().correction_reason };
    if (correctForm().diagnosis) payload.diagnosis = correctForm().diagnosis;
    if (correctForm().treatment_content) payload.treatment_content = correctForm().treatment_content;
    if (correctForm().estimated_fee > 0) payload.estimated_fee = correctForm().estimated_fee;
    if (correctForm().next_visit_date) payload.next_visit_date = correctForm().next_visit_date;
    if (correctForm().remarks) payload.remarks = correctForm().remarks;
    if (Object.keys(payload).length <= 1) {
      flashToast('error', '请至少填写一项需要补正的内容');
      return;
    }
    try {
      await api.correctPlan(planId(), payload);
      flashToast('success', '补正提交成功，已流转到【待接单】');
      setShowCorrect(false);
      await load();
    } catch (e: any) {
      flashToast('error', e.message || '补正失败');
    }
  };

  const handleProcess = async () => {
    if (!processForm().target_status) {
      flashToast('error', '请选择目标状态');
      return;
    }
    const needsException = ['缺料', '超时'].includes(processForm().target_status);
    if (needsException && !processForm().exception_reason.trim()) {
      flashToast('error', '缺料/超时必须填写异常原因');
      return;
    }
    try {
      await api.processPlan(planId(), {
        target_status: processForm().target_status,
        remark: processForm().remark || undefined,
        exception_reason: processForm().exception_reason || undefined,
      });
      flashToast('success', `处理完成，已流转到【${processForm().target_status}】`);
      setShowProcess(false);
      setProcessForm({ target_status: '', remark: '', exception_reason: '' });
      await load();
    } catch (e: any) {
      flashToast('error', e.message || '处理失败');
    }
  };

  const handleReview = async () => {
    const d = detail();
    if (!d) return;
    if (user?.role !== 'director') {
      flashToast('error', '仅门店院长可执行复核操作');
      return;
    }
    try {
      await api.reviewPlan(planId(), {
        passed: reviewForm().passed,
        review_remark: reviewForm().review_remark || undefined,
      });
      flashToast('success', reviewForm().passed ? '复核通过，状态已更新为【验收通过】' : '复核未通过，已退回前台补正');
      setShowReview(false);
      await load();
    } catch (e: any) {
      flashToast('error', e.message || '复核失败');
      setShowReview(false);
      await load();
    }
  };

  const availableProcessStatuses = (): string[] => {
    const d = detail();
    if (!d) return [];
    const map: Record<string, string[]> = {
      '待接单': ['已接单', '退回补正'],
      '已接单': ['待院长复核', '缺料', '超时', '退回补正'],
      '缺料': ['已接单'],
      '超时': ['已接单'],
    };
    return map[d.status] || [];
  };

  const canCorrect = () => detail()?.status === '退回补正' && user?.role === 'reception';
  const canProcess = () => ['待接单', '已接单', '缺料', '超时'].includes(detail()?.status || '') && user?.role === 'doctor';
  const canReview = () => detail()?.status === '待院长复核' && user?.role === 'director';

  return (
    <div>
      <Show when={toast()}>
        <div style={{
          position: 'fixed', top: 80, right: 24, zIndex: 999,
          background: toast()!.type === 'success' ? '#10b981' : '#ef4444',
          color: 'white', padding: '10px 18px', borderRadius: 8,
          boxShadow: '0 4px 14px rgba(0,0,0,0.15)', fontSize: 13,
        }}>{toast()!.msg}</div>
      </Show>

      <div class="breadcrumb">
        <a href="#" onClick={(e) => { e.preventDefault(); nav('/plans'); }}>治疗计划单</a> / 详情
      </div>

      <Show when={loading()}>
        <div class="card"><div class="empty">加载中...</div></div>
      </Show>
      <Show when={error()}>
        <div class="card"><div class="form-error">{error()}</div></div>
      </Show>

      <Show when={!loading() && detail()}>
        {(d) => (
          <>
            <div class="card">
              <div class="toolbar">
                <div class="card-title" style={{ margin: 0 }}>
                  {d().plan_no} - {d().patient_name}
                  <span class={`badge status-${d().status}`} style={{ marginLeft: 12 }}>{d().status}</span>
                </div>
                <div class="btn-row">
                  <button class="btn" onClick={() => nav('/plans')}>返回列表</button>
                  <Show when={canCorrect()}>
                    <button class="btn btn-warn" onClick={() => {
                      setCorrectForm({ diagnosis: d().diagnosis, treatment_content: d().treatment_content, estimated_fee: d().estimated_fee, next_visit_date: d().next_visit_date || '', remarks: d().remarks || '', correction_reason: '' });
                      setShowCorrect(true);
                    }}>✎ 前台补正</button>
                  </Show>
                  <Show when={canProcess()}>
                    <button class="btn btn-primary" onClick={() => {
                      setProcessForm({ target_status: availableProcessStatuses()[0] || '', remark: '', exception_reason: '' });
                      setShowProcess(true);
                    }}>⚙ 医生处理</button>
                  </Show>
                  <Show when={canReview()}>
                    <button class="btn btn-success" onClick={() => {
                      setReviewForm({ passed: true, review_remark: '' });
                      setShowReview(true);
                    }}>✓ 院长复核</button>
                  </Show>
                </div>
              </div>

              <div class="info-grid">
                <div class="item"><span class="label">患者姓名：</span><span class="value">{d().patient_name}</span></div>
                <div class="item"><span class="label">性别/年龄：</span><span class="value">{d().patient_gender} / {d().patient_age}</span></div>
                <div class="item"><span class="label">联系电话：</span><span class="value">{d().patient_phone}</span></div>
                <div class="item"><span class="label">诊断：</span><span class="value">{d().diagnosis}</span></div>
                <div class="item"><span class="label">预估费用：</span><span class="value">¥{d().estimated_fee.toFixed(2)}</span></div>
                <div class="item"><span class="label">下次复诊：</span><span class="value">{d().next_visit_date || '—'}</span></div>
                <div class="item"><span class="label">创建人：</span><span class="value">{d().created_by_name}</span></div>
                <div class="item"><span class="label">当前处理角色：</span><span class="value">{d().status === '状态冲突' ? '已停止队列' : d().current_handler_role ? ROLE_LABEL[d().current_handler_role as keyof typeof ROLE_LABEL] : '已完成'}</span></div>
                <div class="item"><span class="label">创建时间：</span><span class="value">{d().created_at.replace('T', ' ').slice(0, 16)}</span></div>
              </div>

              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 4 }}>治疗内容：</div>
                <div style={{ background: '#f9fafb', padding: '10px 14px', borderRadius: 6, fontSize: 13, lineHeight: 1.7 }}>
                  {d().treatment_content}
                </div>
              </div>
              <Show when={d().remarks}>
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 4 }}>备注：</div>
                  <div style={{ background: '#f9fafb', padding: '10px 14px', borderRadius: 6, fontSize: 13 }}>{d().remarks}</div>
                </div>
              </Show>
            </div>

            <Show when={d().exception_reasons.length > 0}>
              <div class="card">
                <div class="card-title">异常原因（自动同步页面与接口）</div>
                <For each={d().exception_reasons}>{(ex) => (
                  <div class="exception-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <strong><span class={`badge status-${ex.status}`}>{ex.status}</span></strong>
                      <span style={{ fontSize: 12, color: '#991b1b' }}>
                        {ex.raised_by_name}（{ROLE_LABEL[d()?.audit_trail.find(a => a.action_at === ex.raised_at)?.action_role as keyof typeof ROLE_LABEL] || ''}） · {ex.raised_at.replace('T', ' ').slice(0, 16)}
                      </span>
                    </div>
                    {ex.reason}
                  </div>
                )}</For>
              </div>
            </Show>

            <div class="card">
              <div class="tabs">
                <div class={`tab ${tab() === 'original' ? 'active' : ''}`} onClick={() => setTab('original')}>原始记录（{d().original_records.length}）</div>
                <div class={`tab ${tab() === 'supplementary' ? 'active' : ''}`} onClick={() => setTab('supplementary')}>补录记录（{d().supplementary_records.length}）</div>
                <div class={`tab ${tab() === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>审计轨迹（{d().audit_trail.length}）</div>
              </div>

              <Show when={tab() === 'original'}>
                <div class="record-list">
                  <For each={d().original_records}>{(r) => (
                    <div class="record-item">
                      <div class="row">
                        <span><strong>来源：</strong>{r.source} · <strong>字段：</strong>{FIELD_LABEL[r.field_name] || r.field_name}</span>
                        <span>{r.submitted_by_name} · {r.submitted_at.replace('T', ' ').slice(0, 16)}</span>
                      </div>
                      <div class="fields">
                        <span class="diff">{r.old_value || '（空）'}</span>
                        →
                        <span class="new">{r.new_value}</span>
                      </div>
                    </div>
                  )}</For>
                  <Show when={d().original_records.length === 0}><div class="empty">暂无原始记录</div></Show>
                </div>
              </Show>

              <Show when={tab() === 'supplementary'}>
                <div class="record-list">
                  <For each={d().supplementary_records}>{(r) => (
                    <div class="record-item supp">
                      <div class="row">
                        <span><strong>来源：</strong>{r.source} · <strong>字段：</strong>{FIELD_LABEL[r.field_name] || r.field_name}</span>
                        <span>{r.submitted_by_name} · {r.submitted_at.replace('T', ' ').slice(0, 16)}</span>
                      </div>
                      <div class="fields" style={{ marginBottom: 6 }}>
                        <span class="diff">{r.old_value || '（空）'}</span>
                        →
                        <span class="new">{r.new_value}</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#92400e' }}>
                        <strong>补正原因：</strong>{r.correction_reason}
                      </div>
                    </div>
                  )}</For>
                  <Show when={d().supplementary_records.length === 0}><div class="empty">暂无补录记录</div></Show>
                </div>
              </Show>

              <Show when={tab() === 'audit'}>
                <div class="timeline">
                  <For each={d().audit_trail}>{(a, idx) => (
                    <div class="timeline-item">
                      <div class="row">
                        <span class="status-meta">
                          步骤 {idx() + 1}：
                          {a.from_status ? <><span class={`badge status-${a.from_status}`}>{a.from_status}</span> → </> : ''}
                          <span class={`badge status-${a.to_status}`}>{a.to_status}</span>
                        </span>
                        <span style={{ fontSize: 12 }}>
                          {ROLE_LABEL[a.action_role as keyof typeof ROLE_LABEL]} · {a.action_by_name} · {a.action_at.replace('T', ' ').slice(0, 16)}
                        </span>
                      </div>
                      <div style={{ marginTop: 4 }}><strong>审计备注：</strong>{a.audit_remark || '—'}</div>
                    </div>
                  )}</For>
                </div>
              </Show>
            </div>

            <Show when={showCorrect()}>
              <div style={modalOverlay} onClick={() => setShowCorrect(false)}>
                <div style={modalBox} onClick={(e) => e.stopPropagation()}>
                  <div class="card-title">✎ 前台补正（仅前台顾问可操作）</div>
                  <div class="form-group">
                    <label>补正原因 *</label>
                    <textarea value={correctForm().correction_reason} onInput={(e) => setCorrectForm((p) => ({ ...p, correction_reason: (e.target as HTMLTextAreaElement).value }))} placeholder="请说明补正原因（用于追溯审计）" />
                  </div>
                  <div class="form-row">
                    <div class="form-group">
                      <label>诊断（留空则不修改）</label>
                      <input value={correctForm().diagnosis} onInput={(e) => setCorrectForm((p) => ({ ...p, diagnosis: (e.target as HTMLInputElement).value }))} />
                    </div>
                    <div class="form-group">
                      <label>预估费用（{'>'}0 修改）</label>
                      <input type="number" step="0.01" min={0} value={correctForm().estimated_fee} onInput={(e) => setCorrectForm((p) => ({ ...p, estimated_fee: Number((e.target as HTMLInputElement).value) }))} />
                    </div>
                  </div>
                  <div class="form-group">
                    <label>治疗内容（留空则不修改）</label>
                    <textarea value={correctForm().treatment_content} onInput={(e) => setCorrectForm((p) => ({ ...p, treatment_content: (e.target as HTMLTextAreaElement).value }))} />
                  </div>
                  <div class="form-row">
                    <div class="form-group">
                      <label>下次复诊日期</label>
                      <input type="date" value={correctForm().next_visit_date} onInput={(e) => setCorrectForm((p) => ({ ...p, next_visit_date: (e.target as HTMLInputElement).value }))} />
                    </div>
                    <div class="form-group">
                      <label>备注</label>
                      <input value={correctForm().remarks} onInput={(e) => setCorrectForm((p) => ({ ...p, remarks: (e.target as HTMLInputElement).value }))} />
                    </div>
                  </div>
                  <div class="btn-row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                    <button class="btn" onClick={() => setShowCorrect(false)}>取消</button>
                    <button class="btn btn-primary" onClick={handleCorrect}>提交补正</button>
                  </div>
                </div>
              </div>
            </Show>

            <Show when={showProcess()}>
              <div style={modalOverlay} onClick={() => setShowProcess(false)}>
                <div style={modalBox} onClick={(e) => e.stopPropagation()}>
                  <div class="card-title">⚙ 口腔医生处理（仅口腔医生可操作）</div>
                  <div class="demo-tips" style={{ marginBottom: 14 }}>
                    <strong>医生操作范围：</strong>接单、标记处理完成（提交院长复核）、标记缺料/超时、退回前台补正。医生不能直接验收通过。
                  </div>
                  <div class="form-group">
                    <label>目标状态 *</label>
                    <select value={processForm().target_status} onChange={(e) => setProcessForm((p) => ({ ...p, target_status: (e.target as HTMLSelectElement).value }))}>
                      <option value="">请选择</option>
                      <For each={availableProcessStatuses()}>{(s) => {
                        const labelMap: Record<string, string> = {
                          '已接单': '已接单（医生确认接单处理）',
                          '待院长复核': '待院长复核（标记处理完成，提交院长复核）',
                          '缺料': '缺料（材料不足，等待补货）',
                          '超时': '超时（患者超时未就诊）',
                          '退回补正': '退回补正（信息不全，退回前台）',
                        };
                        return <option value={s}>{labelMap[s] || s}</option>;
                      }}</For>
                    </select>
                  </div>
                  <div class="form-group">
                    <label>处理备注</label>
                    <textarea value={processForm().remark} onInput={(e) => setProcessForm((p) => ({ ...p, remark: (e.target as HTMLTextAreaElement).value }))} />
                  </div>
                  <Show when={['缺料', '超时'].includes(processForm().target_status)}>
                    <div class="form-group">
                      <label style={{ color: '#dc2626' }}>异常原因 * （缺料/超时必须填写，会写入异常原因表）</label>
                      <textarea value={processForm().exception_reason} onInput={(e) => setProcessForm((p) => ({ ...p, exception_reason: (e.target as HTMLTextAreaElement).value }))} placeholder="请详细描述异常原因，用于审计追溯" />
                    </div>
                  </Show>
                  <div class="btn-row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                    <button class="btn" onClick={() => setShowProcess(false)}>取消</button>
                    <button class="btn btn-primary" onClick={handleProcess}>确认处理</button>
                  </div>
                </div>
              </div>
            </Show>

            <Show when={showReview()}>
              <div style={modalOverlay} onClick={() => setShowReview(false)}>
                <div style={modalBox} onClick={(e) => e.stopPropagation()}>
                  <div class="card-title">✓ 门店院长复核（仅门店院长可操作）</div>
                  <div class="demo-tips" style={{ marginBottom: 14 }}>
                    <strong>复核规则：</strong>仅【待院长复核】状态可进行复核。点击确认后将校验①口腔医生是否已处理、②当前单据状态是否为待院长复核、③当前用户是否具备院长权限。任一条件不满足将<strong style={{color: '#b91c1c'}}>以独立事务</strong>写入状态冲突+异常原因+审计备注，详情页异常区立即展示。
                  </div>
                  <div class="form-group">
                    <label>复核结果 *</label>
                    <div style={{ display: 'flex', gap: 18 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input type="radio" checked={reviewForm().passed} onChange={() => setReviewForm((p) => ({ ...p, passed: true }))} />
                        <span>验收通过</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input type="radio" checked={!reviewForm().passed} onChange={() => setReviewForm((p) => ({ ...p, passed: false }))} />
                        <span style={{ color: '#dc2626' }}>退回补正</span>
                      </label>
                    </div>
                  </div>
                  <div class="form-group">
                    <label>复核备注</label>
                    <textarea value={reviewForm().review_remark} onInput={(e) => setReviewForm((p) => ({ ...p, review_remark: (e.target as HTMLTextAreaElement).value }))} placeholder="请填写复核意见（退回时必填原因）" />
                  </div>
                  <div class="btn-row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                    <button class="btn" onClick={() => setShowReview(false)}>取消</button>
                    <button class={reviewForm().passed ? 'btn btn-success' : 'btn btn-warn'} onClick={handleReview}>
                      确认{reviewForm().passed ? '验收通过' : '退回补正'}
                    </button>
                  </div>
                </div>
              </div>
            </Show>
          </>
        )}
      </Show>
    </div>
  );
};

const modalOverlay = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
  padding: 20,
} as const;
const modalBox = {
  background: 'white', borderRadius: 10, padding: 24, width: '100%',
  maxWidth: 600, maxHeight: '85vh', overflow: 'auto',
  boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
} as const;

export default PlanDetail;

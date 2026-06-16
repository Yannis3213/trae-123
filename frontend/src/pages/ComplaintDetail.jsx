import { createSignal, createEffect, Show, For } from 'solid-js';
import { useNavigate, useParams } from '../lib/router.js';
import { api } from '../lib/api.js';
import Modal from '../components/Modal.jsx';
import BusinessLine from '../components/BusinessLine.jsx';

export default function ComplaintDetail({ user }) {
  const params = useParams();
  const id = () => parseInt(params.id);
  const navigate = useNavigate();
  const [data, setData] = createSignal(null);
  const [audits, setAudits] = createSignal([]);
  const [loading, setLoading] = createSignal(false);
  const [alert, setAlert] = createSignal({ type: '', msg: '' });

  const [registerOpen, setRegisterOpen] = createSignal(false);
  const [registerForm, setRegisterForm] = createSignal({ evidence_count: 0, remark: '' });

  const [returnOpen, setReturnOpen] = createSignal(false);
  const [returnReason, setReturnReason] = createSignal('');

  const [verifyOpen, setVerifyOpen] = createSignal(false);
  const [verifyForm, setVerifyForm] = createSignal({ assigned_to: '', remark: '' });

  const [archiveOpen, setArchiveOpen] = createSignal(false);
  const [archiveRemark, setArchiveRemark] = createSignal('');

  const [submitLoading, setSubmitLoading] = createSignal(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.getComplaint(id());
      setData(res.complaint);
      setAudits(res.audits);
    } catch (e) {
      setAlert({ type: 'error', msg: '加载失败：' + e.message });
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => { if (id()) loadData(); });

  const c = () => data();

  const showAlert = (type, msg) => {
    setAlert({ type, msg });
    setTimeout(() => setAlert({ type: '', msg: '' }), 3000);
  };

  const openRegister = () => {
    setRegisterForm({ evidence_count: c().evidence_count || 0, remark: c().remark || '' });
    setRegisterOpen(true);
  };
  const submitRegister = async () => {
    try {
      setSubmitLoading(true);
      await api.registerComplaint(id(), registerForm());
      showAlert('success', '投诉登记完成');
      setRegisterOpen(false);
      loadData();
    } catch (e) {
      showAlert('error', e.message);
    } finally {
      setSubmitLoading(false);
    }
  };

  const openReturn = () => { setReturnReason(c().return_reason || ''); setReturnOpen(true); };
  const submitReturn = async () => {
    if (!returnReason().trim()) { showAlert('warning', '请填写退回原因'); return; }
    try {
      setSubmitLoading(true);
      await api.returnRegister(id(), returnReason().trim());
      showAlert('success', '已退回补正');
      setReturnOpen(false);
      loadData();
    } catch (e) {
      showAlert('error', e.message);
    } finally {
      setSubmitLoading(false);
    }
  };

  const openVerify = () => {
    setVerifyForm({ assigned_to: c().assigned_to || '', remark: '' });
    setVerifyOpen(true);
  };
  const submitVerify = async () => {
    try {
      setSubmitLoading(true);
      await api.verifyComplaint(id(), verifyForm());
      showAlert('success', '办理转办完成');
      setVerifyOpen(false);
      loadData();
    } catch (e) {
      showAlert('error', e.message);
    } finally {
      setSubmitLoading(false);
    }
  };

  const openArchive = () => { setArchiveRemark(''); setArchiveOpen(true); };
  const submitArchive = async () => {
    try {
      setSubmitLoading(true);
      await api.archiveComplaint(id(), archiveRemark());
      showAlert('success', '回访归档完成');
      setArchiveOpen(false);
      loadData();
    } catch (e) {
      showAlert('error', e.message);
    } finally {
      setSubmitLoading(false);
    }
  };

  const canRegister = () => user?.role === 'registrar' && (c()?.status === '待分派');
  const canReturn = () => user?.role === 'supervisor' && c()?.status === '待分派';
  const canVerify = () => user?.role === 'supervisor' && c()?.status === '待分派' && c()?.has_evidence === 1;
  const canArchive = () => user?.role === 'reviewer' && c()?.status === '已转办';

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">
            <button class="btn btn-secondary btn-sm" style="margin-right:12px;" onClick={() => navigate(-1)}>← 返回</button>
            投诉工单详情
            <span class="complaint-no" style="margin-left:12px;">{c()?.complaint_no}</span>
          </div>
          <div class="page-title-sub">列表、详情、统计和操作记录保持一致</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" onClick={loadData}>🔄 刷新</button>
        </div>
      </div>

      <Show when={alert().msg}>
        <div class={`alert alert-${alert().type}`}>
          <span style="font-weight:600;">
            {alert().type === 'error' ? '❌' : alert().type === 'success' ? '✅' : alert().type === 'warning' ? '⚠️' : 'ℹ️'}
          </span>
          {alert().msg}
        </div>
      </Show>

      <Show when={!c() && loading()}>
        <div class="card"><div class="card-body"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-text">加载中...</div></div></div></div>
      </Show>

      <Show when={c()}>
        <BusinessLine complaint={c()} user={user} />

        {/* 身份对应操作区 */}
        <div class="section">
          <div class="section-header">
            <div class="section-title"><span class="section-icon">⚙️</span>当前身份可执行操作</div>
            <div class="action-group">
              <span style="font-size:12px; color:#6b7280;">
                当前身份: {user?.role === 'registrar' ? '投诉登记员' : user?.role === 'supervisor' ? '投诉审核主管' : '生鲜超市复核负责人'}
              </span>
            </div>
          </div>
          <div class="section-body">
            <div class="action-group">
              {canRegister() && <button class="btn btn-primary" onClick={openRegister}>📝 投诉登记 / 发起补正</button>}
              {canReturn() && <button class="btn btn-warning" onClick={openReturn}>🚫 退回补正</button>}
              {canVerify() && <button class="btn btn-info" onClick={openVerify}>✅ 转办办理</button>}
              {c()?.has_evidence === 0 && user?.role === 'supervisor' && c()?.status === '待分派' && (
                <span style="padding: 8px 14px; background:#fef2f2; color:#991b1b; border-radius:6px; font-size:13px; border:1px solid #fecaca;">
                  ⚠️ 证据不足，请先退回补正
                </span>
              )}
              {canArchive() && <button class="btn btn-primary" onClick={openArchive}>📁 回访归档</button>}
              {!canRegister() && !canReturn() && !canVerify() && !canArchive() && (
                <span style="color:#9ca3af; font-size:13px;">当前状态无可执行操作</span>
              )}
            </div>
          </div>
        </div>

        <div class="detail-layout">
          {/* 左列：详情 */}
          <div>
            <div class="section">
              <div class="section-header">
                <div class="section-title"><span class="section-icon">📋</span>投诉工单基本信息</div>
              </div>
              <div class="section-body">
                <div class="info-grid">
                  <div class="info-item">
                    <span class="info-label">投诉工单号</span>
                    <span class="info-value complaint-no">{c().complaint_no}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">投诉状态</span>
                    <span><span class={`status-badge status-${c().status}`}>{c().status}</span></span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">顾客姓名</span>
                    <span class="info-value">{c().customer_name}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">顾客手机号</span>
                    <span class="info-value">{c().customer_phone}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">投诉类型</span>
                    <span class="info-value">{c().complaint_type}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">商品名称</span>
                    <span class="info-value">{c().product_name}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">购买日期</span>
                    <span class="info-value">{c().purchase_date}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">投诉金额</span>
                    <span class="info-value" style="color:#dc2626; font-weight:600;">¥{Number(c().amount || 0).toFixed(2)}</span>
                  </div>
                  <div class="info-item info-full">
                    <span class="info-label">投诉内容</span>
                    <div class="info-value" style="background:#f9fafb; padding:12px; border-radius:8px; border:1px solid #f3f4f6;">{c().complaint_content}</div>
                  </div>
                  <div class="info-item">
                    <span class="info-label">证据情况</span>
                    <span class="info-value">
                      {c().has_evidence === 0
                        ? <span class="tag tag-noevidence">缺证据（{c().evidence_count || 0}份）</span>
                        : <span class="tag" style="background:#ecfdf5; color:#065f46;">齐全（{c().evidence_count}份）</span>}
                    </span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">截止办理日期</span>
                    <span class="info-value" style={c().is_overdue === 1 ? 'color:#dc2626;' : {}}>
                      {c().deadline ? c().deadline.slice(0, 16) : '-'}
                      {c().is_overdue === 1 && <span class="tag tag-overdue" style="margin-left:8px;">已逾期</span>}
                    </span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">转办部门</span>
                    <span class="info-value">{c().assigned_to || '-'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="section">
              <div class="section-header">
                <div class="section-title"><span class="section-icon">⚠️</span>异常信息</div>
              </div>
              <div class="section-body">
                <div class="info-grid">
                  <div class="info-item">
                    <span class="info-label">是否逾期</span>
                    <span class="info-value">
                      {c().is_overdue === 1 ? <span class="tag tag-overdue">是</span> : <span style="color:#065f46;">否</span>}
                    </span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">是否退回补正</span>
                    <span class="info-value">
                      {c().is_returned === 1 ? <span class="tag tag-returned">是</span> : <span style="color:#065f46;">否</span>}
                    </span>
                  </div>
                  <div class="info-item info-full" style={!c().return_reason ? {display:'none'} : {}}>
                    <span class="info-label">退回原因</span>
                    <div class="info-value" style="background:#faf5ff; padding:12px; border-radius:8px; border:1px solid #ede9fe; color:#6b21a8;">{c().return_reason}</div>
                  </div>
                  <div class="info-item info-full" style={!c().exception_reason ? {display:'none'} : {}}>
                    <span class="info-label">异常原因</span>
                    <div class="info-value" style="background:#fff7ed; padding:12px; border-radius:8px; border:1px solid #fed7aa; color:#9a3412;">{c().exception_reason}</div>
                  </div>
                  <div class="info-item info-full" style={!c().remark ? {display:'none'} : {}}>
                    <span class="info-label">备注</span>
                    <div class="info-value" style="background:#f9fafb; padding:12px; border-radius:8px;">{c().remark}</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="section">
              <div class="section-header">
                <div class="section-title"><span class="section-icon">🕐</span>时间线信息</div>
              </div>
              <div class="section-body">
                <div class="info-grid">
                  <div class="info-item">
                    <span class="info-label">登记时间</span>
                    <span class="info-value">{c().register_time ? c().register_time.slice(0, 19).replace('T', ' ') : '-'}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">核验时间</span>
                    <span class="info-value">{c().verify_time ? c().verify_time.slice(0, 19).replace('T', ' ') : '-'}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">归档时间</span>
                    <span class="info-value">{c().archive_time ? c().archive_time.slice(0, 19).replace('T', ' ') : '-'}</span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">创建时间</span>
                    <span class="info-value">{c().created_at ? c().created_at.slice(0, 19).replace('T', ' ') : '-'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 右列：审计轨迹 */}
          <div>
            <div class="section">
              <div class="section-header">
                <div class="section-title"><span class="section-icon">📜</span>审计轨迹（操作记录）</div>
              </div>
              <div class="section-body">
                <div class="timeline">
                  <For each={audits()}>
                    {a => (
                      <div class="timeline-item">
                        <div class="timeline-time">{a.created_at ? a.created_at.slice(0, 19).replace('T', ' ') : '-'}</div>
                        <div class="timeline-action">{a.action}</div>
                        <div class="timeline-user">
                          操作人: {a.operator_name || a.username || '系统'}
                          {a.username === 'registrar' && '（投诉登记员）'}
                          {a.username === 'supervisor' && '（投诉审核主管）'}
                          {a.username === 'reviewer' && '（生鲜超市复核负责人）'}
                        </div>
                        {a.old_status || a.new_status ? (
                          <div class="timeline-status-change">
                            {a.old_status || '无'} → {a.new_status}
                          </div>
                        ) : null}
                        {a.detail && <div class="timeline-detail">{a.detail}</div>}
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 模态框：登记/补正 */}
        <Modal
          open={registerOpen()}
          title="投诉登记 / 发起补正（投诉登记员）"
          onClose={() => setRegisterOpen(false)}
          footer={
            <>
              <button class="btn btn-secondary" onClick={() => setRegisterOpen(false)}>取消</button>
              <button class="btn btn-primary" onClick={submitRegister} disabled={submitLoading()}>
                {submitLoading() ? '提交中...' : '确认登记'}
              </button>
            </>
          }
        >
          <div class="alert alert-info mb-4" style="margin-bottom:20px;">
            ℹ️ 此操作为投诉工单登记环节，确认后清除退回补正标记
          </div>
          <div class="form-group">
            <label class="form-label">证据数量</label>
            <input class="form-input" type="number" min="0" value={registerForm().evidence_count}
              onInput={e => setRegisterForm({ ...registerForm(), evidence_count: parseInt(e.target.value) || 0 })} />
          </div>
          <div class="form-group">
            <label class="form-label">登记备注</label>
            <textarea class="textarea" value={registerForm().remark}
              onInput={e => setRegisterForm({ ...registerForm(), remark: e.target.value })} placeholder="可选" />
          </div>
        </Modal>

        {/* 模态框：退回补正 */}
        <Modal
          open={returnOpen()}
          title="退回补正（投诉审核主管）"
          onClose={() => setReturnOpen(false)}
          footer={
            <>
              <button class="btn btn-secondary" onClick={() => setReturnOpen(false)}>取消</button>
              <button class="btn btn-warning" onClick={submitReturn} disabled={submitLoading()}>
                {submitLoading() ? '提交中...' : '确认退回'}
              </button>
            </>
          }
        >
          <div class="alert alert-warning mb-4" style="margin-bottom:20px;">
            ⚠️ 退回补正后，需由投诉登记员补充材料后重新提交
          </div>
          <div class="form-group">
            <label class="form-label">退回原因 *</label>
            <textarea class="textarea" value={returnReason()} onInput={e => setReturnReason(e.target.value)}
              placeholder="请详细说明退回补正原因，例如：缺少购买凭证、证据照片不清晰..." />
          </div>
        </Modal>

        {/* 模态框：转办办理 */}
        <Modal
          open={verifyOpen()}
          title="转办办理（投诉审核主管）"
          onClose={() => setVerifyOpen(false)}
          footer={
            <>
              <button class="btn btn-secondary" onClick={() => setVerifyOpen(false)}>取消</button>
              <button class="btn btn-info" onClick={submitVerify} disabled={submitLoading()}>
                {submitLoading() ? '提交中...' : '确认转办'}
              </button>
            </>
          }
        >
          <div class="alert alert-info mb-4" style="margin-bottom:20px;">
            ℹ️ 转办办理后，状态从「待分派」流转为「已转办」
          </div>
          <div class="form-group">
            <label class="form-label">转办部门 / 处理人</label>
            <input class="form-input" value={verifyForm().assigned_to}
              onInput={e => setVerifyForm({ ...verifyForm(), assigned_to: e.target.value })}
              placeholder="例如：采购组、质量部、供应商调查组..." />
          </div>
          <div class="form-group">
            <label class="form-label">办理备注</label>
            <textarea class="textarea" value={verifyForm().remark}
              onInput={e => setVerifyForm({ ...verifyForm(), remark: e.target.value })} placeholder="可选" />
          </div>
        </Modal>

        {/* 模态框：归档 */}
        <Modal
          open={archiveOpen()}
          title="回访归档（生鲜超市复核负责人）"
          onClose={() => setArchiveOpen(false)}
          footer={
            <>
              <button class="btn btn-secondary" onClick={() => setArchiveOpen(false)}>取消</button>
              <button class="btn btn-primary" onClick={submitArchive} disabled={submitLoading()}>
                {submitLoading() ? '提交中...' : '确认归档'}
              </button>
            </>
          }
        >
          <div class="alert alert-success mb-4" style="margin-bottom:20px;">
            ✅ 回访归档后，状态从「已转办」流转为「已回访」，投诉工单办理完成
          </div>
          <div class="form-group">
            <label class="form-label">回访归档备注</label>
            <textarea class="textarea" value={archiveRemark()} onInput={e => setArchiveRemark(e.target.value)}
              placeholder="可选：客户反馈、处理结果等" />
          </div>
        </Modal>
      </Show>
    </div>
  );
}

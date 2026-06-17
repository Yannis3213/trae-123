import { component$, useSignal, $, useContext, useTask$ } from '@builder.io/qwik';
import { AuthContextId } from '../../../utils/auth';
import { apiFetch } from '../../../utils/api';
import { useLocation, useNavigate } from '@builder.io/qwik-city';
import type { RequisitionDetail, Track, Attachment } from '../../../types';

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    pending_correction: '待补正',
    under_review: '复核中',
    completed: '办结',
    rejected: '退回',
  };
  return map[status] || status;
}

function statusBadgeClass(status: string): string {
  const map: Record<string, string> = {
    pending_correction: 'badge badge-yellow',
    under_review: 'badge badge-blue',
    completed: 'badge badge-green',
    rejected: 'badge badge-red',
  };
  return map[status] || 'badge';
}

function actionLabel(action: string): string {
  const map: Record<string, string> = {
    submit: '提交',
    correct: '补正',
    process: '办理通过',
    reject: '退回',
    request_correction: '要求补正',
    review: '复核通过',
    create: '创建',
  };
  return map[action] || action;
}

function scenarioLabel(s: string): string {
  const map: Record<string, string> = {
    normal: '顺利',
    out_of_stock: '缺料',
    timeout: '超时',
    returned: '退回补正',
    conflict: '状态冲突',
  };
  return map[s] || s;
}

function scenarioBadgeClass(s: string): string {
  const map: Record<string, string> = {
    normal: 'badge badge-green',
    out_of_stock: 'badge badge-red',
    timeout: 'badge badge-yellow',
    returned: 'badge badge-yellow',
    conflict: 'badge badge-red',
  };
  return map[s] || 'badge';
}

export default component$(() => {
  const auth = useContext(AuthContextId);
  const location = useLocation();
  const nav = useNavigate();
  const id = Number(location.params.id);
  const detail = useSignal<RequisitionDetail | null>(null);
  const loading = useSignal(true);
  const actionRemark = useSignal('');
  const correctQty = useSignal('');
  const correctPurpose = useSignal('');
  const correctUrgency = useSignal('normal');
  const correctScenario = useSignal('normal');
  const correctRemark = useSignal('');
  const uploadFile = useSignal<File | null>(null);

  useTask$(async () => {
    try {
      const data = await apiFetch<RequisitionDetail>(`/requisitions/${id}`);
      detail.value = data;
      correctQty.value = String(data.quantity);
      correctPurpose.value = data.purpose || '';
      correctUrgency.value = data.urgency || 'normal';
      correctScenario.value = data.scenario || 'normal';
      correctRemark.value = '';
    } catch {
    } finally {
      loading.value = false;
    }
  });

  const doAction = $(async (action: string) => {
    if (!detail.value) return;
    try {
      await apiFetch(`/requisitions/${detail.value.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, remark: actionRemark.value }),
      });
      actionRemark.value = '';
      const data = await apiFetch<RequisitionDetail>(`/requisitions/${id}`);
      detail.value = data;
    } catch (e: any) {
      alert(e.message || '操作失败');
    }
  });

  const doCorrect = $(async () => {
    if (!detail.value) return;
    try {
      await apiFetch(`/requisitions/${detail.value.id}/correct`, {
        method: 'PUT',
        body: JSON.stringify({
          quantity: Number(correctQty.value),
          purpose: correctPurpose.value,
          urgency: correctUrgency.value,
          scenario: correctScenario.value,
          remark: correctRemark.value,
        }),
      });
      correctRemark.value = '';
      const data = await apiFetch<RequisitionDetail>(`/requisitions/${id}`);
      detail.value = data;
    } catch (e: any) {
      alert(e.message || '补正失败');
    }
  });

  const doUpload = $(async () => {
    if (!detail.value || !uploadFile.value) return;
    const formData = new FormData();
    formData.append('file', uploadFile.value);
    try {
      await apiFetch(`/requisitions/${detail.value.id}/attachments`, {
        method: 'POST',
        body: formData,
      });
      uploadFile.value = null;
      const data = await apiFetch<RequisitionDetail>(`/requisitions/${id}`);
      detail.value = data;
    } catch (e: any) {
      alert(e.message || '上传失败');
    }
  });

  if (loading.value) {
    return <div class="loading-text">加载中...</div>;
  }

  if (!detail.value) {
    return <div class="loading-text">未找到该领用单</div>;
  }

  const d = detail.value;
  const role = auth.user.value?.role;

  return (
    <div>
      <h1 class="page-title">
        <button class="back-btn" onClick$={() => nav('/requisitions')}>← 返回</button>
        领用单详情
      </h1>

      <div class="card">
        <div class="detail-grid">
          <div>
            <div class="info-row"><span class="info-label">领用单号</span><span class="info-value" style="font-family: monospace;">{d.requisition_no}</span></div>
            <div class="info-row"><span class="info-label">备件名称</span><span class="info-value">{d.spare_part_name}</span></div>
            <div class="info-row"><span class="info-label">备件编码</span><span class="info-value" style="font-family: monospace;">{d.spare_part_code}</span></div>
            <div class="info-row"><span class="info-label">数量</span><span class="info-value">{d.quantity}</span></div>
            <div class="info-row"><span class="info-label">紧急度</span><span class="info-value">{d.urgency === 'critical' ? '特急' : d.urgency === 'urgent' ? '紧急' : '普通'}</span></div>
          </div>
          <div>
            <div class="info-row"><span class="info-label">状态</span><span class={statusBadgeClass(d.status)} style="padding: 2px 10px; border-radius: 12px;">{statusLabel(d.status)}</span></div>
            <div class="info-row"><span class="info-label">场景</span><span class={scenarioBadgeClass(d.scenario)} style="padding: 2px 10px; border-radius: 12px;">{scenarioLabel(d.scenario)}</span></div>
            <div class="info-row"><span class="info-label">充电站</span><span class="info-value">{d.station}</span></div>
            <div class="info-row"><span class="info-label">申请人</span><span class="info-value">{d.applicant}</span></div>
            <div class="info-row"><span class="info-label">备注</span><span class="info-value">{d.remark || '—'}</span></div>
            <div class="info-row"><span class="info-label">创建时间</span><span class="info-value" style="font-size: 12px; color: #888;">{d.created_at}</span></div>
          </div>
        </div>

        {role === 'site_duty_officer' && d.status === 'pending_correction' && (
          <div class="action-area">
            <h4>补正操作</h4>
            <div class="form-group">
              <label class="form-label">修改数量</label>
              <input class="form-input" type="number" style="width: 200px;" value={correctQty.value} onInput$={(e) => (correctQty.value = (e.target as HTMLInputElement).value)} />
            </div>
            <div class="form-group">
              <label class="form-label">修改用途</label>
              <input class="form-input" value={correctPurpose.value} onInput$={(e) => (correctPurpose.value = (e.target as HTMLInputElement).value)} />
            </div>
            <div class="form-group">
              <label class="form-label">紧急度</label>
              <select class="form-input" style="width: 200px;" value={correctUrgency.value} onChange$={(e) => (correctUrgency.value = (e.target as HTMLSelectElement).value)}>
                <option value="normal">普通</option>
                <option value="urgent">紧急</option>
                <option value="critical">特急</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">场景</label>
              <select class="form-input" style="width: 200px;" value={correctScenario.value} onChange$={(e) => (correctScenario.value = (e.target as HTMLSelectElement).value)}>
                <option value="normal">顺利</option>
                <option value="out_of_stock">缺料</option>
                <option value="timeout">超时</option>
                <option value="returned">退回补正</option>
                <option value="conflict">状态冲突</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">补正备注</label>
              <textarea class="form-input" value={correctRemark.value} onInput$={(e) => (correctRemark.value = (e.target as HTMLTextAreaElement).value)} placeholder="填写补正说明" />
            </div>
            <div class="action-buttons">
              <button class="btn btn-primary" onClick$={doCorrect}>保存补正</button>
              <button class="btn btn-success" onClick$={() => doAction('submit')}>提交</button>
            </div>
          </div>
        )}

        {role === 'ops_engineer' && d.status === 'under_review' && (
          <div class="action-area">
            <h4>办理操作</h4>
            <div class="form-group">
              <label class="form-label">备注</label>
              <input class="form-input" placeholder="可选填写备注" value={actionRemark.value} onInput$={(e) => (actionRemark.value = (e.target as HTMLInputElement).value)} />
            </div>
            <div class="action-buttons">
              <button class="btn btn-success" onClick$={() => doAction('process')}>办理</button>
              <button class="btn btn-warning" onClick$={() => doAction('request_correction')}>退回补正</button>
              <button class="btn btn-danger" onClick$={() => { if (confirm('确认退回？')) doAction('reject'); }}>退回</button>
            </div>
          </div>
        )}

        {role === 'ops_manager' && d.status === 'completed' && (
          <div class="action-area">
            <h4>复核操作</h4>
            <div class="form-group">
              <label class="form-label">备注</label>
              <input class="form-input" placeholder="可选填写备注" value={actionRemark.value} onInput$={(e) => (actionRemark.value = (e.target as HTMLInputElement).value)} />
            </div>
            <div class="action-buttons">
              <button class="btn btn-success" onClick$={() => doAction('review')}>复核通过</button>
              <button class="btn btn-danger" onClick$={() => { if (confirm('确认驳回？')) doAction('reject'); }}>驳回</button>
            </div>
          </div>
        )}
      </div>

      <div class="bottom-grid">
        <div class="card">
          <h3 class="section-title">附件</h3>
          {(d.attachments || []).map((att: Attachment) => (
            <div class="attachment-item" key={att.id}>
              <span>📎 {att.filename}</span>
              <span style="font-size: 12px; color: #999;">{att.uploaded_at}</span>
            </div>
          ))}
          {(!d.attachments || d.attachments.length === 0) && (
            <div style="color: #999; font-size: 13px;">暂无附件</div>
          )}
          <div class="upload-row">
            <input
              type="file"
              onChange$={(e) => {
                const target = e.target as HTMLInputElement;
                uploadFile.value = target.files?.[0] || null;
              }}
            />
            <button class="btn btn-primary" style="padding: 5px 14px; font-size: 13px;" onClick$={doUpload} disabled={!uploadFile.value}>
              上传
            </button>
          </div>
        </div>
        <div class="card">
          <h3 class="section-title">处理轨迹</h3>
          <div class="timeline">
            {(d.tracks || []).map((t: Track) => (
              <div class="timeline-item" key={t.id}>
                <div class="timeline-action">{actionLabel(t.action)}</div>
                <div class="timeline-meta">{t.operator} · {t.actor_role === 'site_duty_officer' ? '值班员' : t.actor_role === 'ops_engineer' ? '运维工程师' : '运营经理'} · {t.created_at}</div>
                {t.remark && <div class="timeline-remark">{t.remark}</div>}
              </div>
            ))}
            {(!d.tracks || d.tracks.length === 0) && (
              <div style="color: #999; font-size: 13px;">暂无记录</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

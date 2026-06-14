import { component$, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import { type DocumentHead, useNavigate } from '@builder.io/qwik-city';
import { createInspection, getStoredUser, listUsers } from '~/api';
import type { User, Attachment } from '~/types';

interface DraftAttachment {
  file_name: string;
  evidence_type: string;
  file_type: string;
}

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<User | null>(null);
  const qualityUsers = useSignal<User[]>([]);

  const materialCode = useSignal('');
  const materialName = useSignal('');
  const spec = useSignal('');
  const batchNo = useSignal('');
  const quantity = useSignal(0);
  const productionLine = useSignal('');
  const workOrderNo = useSignal('');
  const deadline = useSignal('');
  const handlerID = useSignal('');
  const error = useSignal('');
  const submitting = useSignal(false);

  const attachments = useSignal<DraftAttachment[]>([]);
  const attModalOpen = useSignal(false);
  const newAttName = useSignal('');
  const newAttType = useSignal('evidence_pick');

  useVisibleTask$(async () => {
    user.value = getStoredUser();
    if (user.value && user.value.role !== 'material_staff') {
      // 仅物料员可以登记，但不强跳
    }
    const qe = await listUsers('quality_engineer');
    if (qe.code === 200 && qe.data) qualityUsers.value = qe.data;
  });

  const addAttachment = $(() => {
    if (!newAttName.value.trim()) return;
    const fname = newAttName.value.trim();
    const ext = fname.split('.').pop() || '';
    attachments.value = [
      ...attachments.value,
      { file_name: fname, evidence_type: newAttType.value, file_type: ext },
    ];
    newAttName.value = '';
    attModalOpen.value = false;
  });

  const removeAttachment = $(( idx: number) => {
    attachments.value = attachments.value.filter((_, i) => i !== idx);
  });

  const submit = $(async () => {
    error.value = '';
    if (!materialCode.value.trim()) { error.value = '物料编码必填'; return; }
    if (!materialName.value.trim()) { error.value = '物料名称必填'; return; }
    if (!batchNo.value.trim()) { error.value = '批次号必填'; return; }
    submitting.value = true;
    try {
      const res = await createInspection({
        material_code: materialCode.value,
        material_name: materialName.value,
        spec: spec.value,
        batch_no: batchNo.value,
        quantity: quantity.value || 0,
        production_line: productionLine.value,
        work_order_no: workOrderNo.value,
        deadline: deadline.value ? new Date(deadline.value).toISOString() : undefined,
        current_handler_id: handlerID.value || undefined,
        attachments: attachments.value as unknown as Attachment[],
      } as Partial<import('~/types').FirstInspection>);
      if (res.code === 201) {
        nav('/dashboard?refresh=1');
      } else {
        error.value = res.message || '提交失败';
      }
    } finally {
      submitting.value = false;
    }
  });

  return (
    <div>
      <div class="toolbar">
        <div class="left">
          <button class="btn btn-sm" onClick$={() => nav('/dashboard')}>← 返回台账</button>
          <h3 style="font-size:16px;">首检记录登记（物料员）</h3>
        </div>
      </div>
      <div class="card">
        <div class="form-grid">
          <div class="form-row">
            <label>物料编码 <span style="color:#ff4d4f;">*</span></label>
            <input placeholder="如：CAP-0402-104" value={materialCode.value} onInput$={(e) => (materialCode.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>物料名称 <span style="color:#ff4d4f;">*</span></label>
            <input placeholder="如：贴片电容 0402 100nF" value={materialName.value} onInput$={(e) => (materialName.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>规格型号</label>
            <input placeholder="如：0402 10% 16V" value={spec.value} onInput$={(e) => (spec.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>批次号 <span style="color:#ff4d4f;">*</span></label>
            <input placeholder="如：B2024060101" value={batchNo.value} onInput$={(e) => (batchNo.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>数量</label>
            <input type="number" value={quantity.value} onInput$={(e) => (quantity.value = Number((e.target as HTMLInputElement).value))} />
          </div>
          <div class="form-row">
            <label>产线</label>
            <input placeholder="如：SMT-A01" value={productionLine.value} onInput$={(e) => (productionLine.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>工单号</label>
            <input placeholder="如：WO202406001" value={workOrderNo.value} onInput$={(e) => (workOrderNo.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>核验截止时间</label>
            <input type="datetime-local" value={deadline.value} onInput$={(e) => (deadline.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="form-row">
            <label>指派品质工程师</label>
            <select value={handlerID.value} onChange$={(e) => (handlerID.value = (e.target as HTMLSelectElement).value)}>
              <option value="">-- 系统自动分配 --</option>
              {qualityUsers.value.map((u) => (
                <option key={u.id} value={u.id}>{u.real_name}</option>
              ))}
            </select>
          </div>
        </div>

        <div style="margin-top:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <label style="font-weight:500;color:#374151;">初始凭证附件</label>
            <button class="btn btn-sm btn-primary" onClick$={() => (attModalOpen.value = true)}>+ 添加凭证</button>
          </div>
          {attachments.value.length === 0 ? (
            <div class="empty" style="border:1px dashed #d9d9d9;border-radius:4px;padding:20px;">
              暂无凭证，可添加领料单、COC证书等初始凭证
            </div>
          ) : (
            <div class="attachment-list">
              {attachments.value.map((a, idx) => (
                <div key={idx} class="attachment-item" style="display:flex;justify-content:space-between;align-items:center;">
                  <span>📎 {a.file_name} <span style="color:#8c8c8c;font-size:11px;">[{a.evidence_type}]</span></span>
                  <button class="btn btn-sm btn-danger" style="padding:2px 8px;font-size:12px;" onClick$={() => removeAttachment(idx)}>删除</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style="background:#e6f7ff;padding:10px 14px;border-radius:4px;font-size:12px;color:#096dd9;margin-top:16px;">
          ℹ️ 提交后记录将进入「待核验」状态，责任链将自动流转到品质工程师。若后续核验被驳回，可在台账或详情页重新提交。
        </div>
        {error.value && <div class="form-row" style="margin-top:16px;"><div class="error">{error.value}</div></div>}
        <div style="margin-top:20px;text-align:right;">
          <button class="btn" onClick$={() => nav('/dashboard')} style="margin-right:8px;">取消</button>
          <button class="btn btn-primary" onClick$={submit} disabled={submitting.value}>
            {submitting.value ? '提交中...' : '提交登记'}
          </button>
        </div>
      </div>

      {attModalOpen.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) attModalOpen.value = false; }}>
          <div class="modal-box">
            <div class="modal-header">
              <h3>登记初始凭证</h3>
              <span class="close" onClick$={() => (attModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>文件名称 <span style="color:#ff4d4f;">*</span></label>
                <input
                  placeholder="如：领料单_WO202406001.pdf"
                  value={newAttName.value}
                  onInput$={(e) => (newAttName.value = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-row">
                <label>凭证类型</label>
                <select value={newAttType.value} onChange$={(e) => (newAttType.value = (e.target as HTMLSelectElement).value)}>
                  <option value="evidence_pick">领料单</option>
                  <option value="evidence_coc">COC出厂检验证书</option>
                  <option value="evidence_test">首件测试报告</option>
                  <option value="evidence_defect">不良照片/证据</option>
                  <option value="evidence_rectify">补正说明</option>
                  <option value="evidence_other">其他</option>
                </select>
              </div>
              <div style="color:#8c8c8c;font-size:12px;">演示环境直接登记附件元数据，无需真实上传。</div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (attModalOpen.value = false)}>取消</button>
              <button class="btn btn-primary" onClick$={addAttachment}>确认添加</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = { title: '首检记录登记' };

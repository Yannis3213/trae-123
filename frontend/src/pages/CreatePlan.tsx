import { Component, createSignal, Show } from 'solid-js';
import { useNavigate } from '../router';
import { api, type CreatePlanPayload } from '../api';

const STATUS_FLOW_MAP: Record<string, string[]> = {
  '待接单': ['已接单', '退回补正'],
  '已接单': ['待院长复核', '缺料', '超时', '退回补正'],
  '待院长复核': [],
  '退回补正': ['待接单'],
  '缺料': ['已接单'],
  '超时': ['已接单'],
};

const CreatePlan: Component = () => {
  const nav = useNavigate();
  const [form, setForm] = createSignal<CreatePlanPayload>({
    patient_name: '',
    patient_gender: '男',
    patient_age: 30,
    patient_phone: '',
    diagnosis: '',
    treatment_content: '',
    estimated_fee: 0,
    next_visit_date: '',
    remarks: '',
  });
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  const update = (k: keyof CreatePlanPayload, v: any) =>
    setForm((p) => ({ ...p, [k]: v }));

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    const data = form();
    if (!data.patient_name || !data.patient_phone || !data.diagnosis || !data.treatment_content) {
      setError('请完整填写患者信息、诊断和治疗内容');
      return;
    }
    if (data.estimated_fee <= 0) {
      setError('预估费用必须大于 0');
      return;
    }
    setLoading(true);
    try {
      const created = await api.createPlan({
        ...data,
        next_visit_date: data.next_visit_date || undefined,
        remarks: data.remarks || undefined,
      });
      nav(`/plans/${created.id}`);
    } catch (err: any) {
      setError(err.message || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div class="breadcrumb">
        <a href="#" onClick={(e) => { e.preventDefault(); nav('/plans'); }}>治疗计划单</a> / 新建
      </div>
      <div class="card">
        <div class="card-title">新建治疗计划单（仅前台顾问可操作）</div>
        <form onSubmit={submit}>
          <div class="form-row">
            <div class="form-group">
              <label>患者姓名 *</label>
              <input value={form().patient_name} onInput={(e) => update('patient_name', (e.target as HTMLInputElement).value)} required />
            </div>
            <div class="form-group">
              <label>性别 *</label>
              <select value={form().patient_gender} onChange={(e) => update('patient_gender', (e.target as HTMLSelectElement).value)}>
                <option value="男">男</option>
                <option value="女">女</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>年龄 *</label>
              <input type="number" min={0} max={150} value={form().patient_age} onInput={(e) => update('patient_age', Number((e.target as HTMLInputElement).value))} required />
            </div>
            <div class="form-group">
              <label>联系电话 *</label>
              <input value={form().patient_phone} onInput={(e) => update('patient_phone', (e.target as HTMLInputElement).value)} required />
            </div>
          </div>
          <div class="form-group">
            <label>诊断 *</label>
            <input value={form().diagnosis} onInput={(e) => update('diagnosis', (e.target as HTMLInputElement).value)} required placeholder="如：慢性牙周炎" />
          </div>
          <div class="form-group">
            <label>治疗内容 *</label>
            <textarea value={form().treatment_content} onInput={(e) => update('treatment_content', (e.target as HTMLTextAreaElement).value)} required placeholder="详细描述治疗方案" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>预估费用（元）*</label>
              <input type="number" step="0.01" min={0.01} value={form().estimated_fee} onInput={(e) => update('estimated_fee', Number((e.target as HTMLInputElement).value))} required />
            </div>
            <div class="form-group">
              <label>下次复诊日期</label>
              <input type="date" value={form().next_visit_date} onInput={(e) => update('next_visit_date', (e.target as HTMLInputElement).value)} />
            </div>
          </div>
          <div class="form-group">
            <label>备注</label>
            <textarea value={form().remarks} onInput={(e) => update('remarks', (e.target as HTMLTextAreaElement).value)} />
          </div>
          <Show when={error()}><div class="form-error">{error()}</div></Show>
          <div class="btn-row" style={{ marginTop: 16 }}>
            <button type="button" class="btn" onClick={() => nav('/plans')}>取消</button>
            <button type="submit" class="btn btn-primary" disabled={loading()}>{loading() ? '创建中...' : '创建治疗计划单'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreatePlan;

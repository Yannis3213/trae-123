import React, { useState } from 'react';
import { api } from '../api';

export default function CreateModal({ onClose, curUserId, onCreated, showToast }: any) {
  const [form, setForm] = useState({
    patient_name: '',
    patient_id_card: '',
    contact_phone: '',
    initial_diagnosis: '',
    follow_up_plan: '',
    next_follow_up_date: '',
    clinic_area: '南院区中医馆',
  });
  const [atts, setAtts] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const upd = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const addAtt = () => setAtts([...atts, { category: 'APPOINTMENT', file_name: '', file_url: `/uploads/new-att-${Date.now()}` }]);
  const remAtt = (i: number) => { const n = [...atts]; n.splice(i, 1); setAtts(n); };
  const updAtt = (i: number, k: string, v: string) => { const n = [...atts]; (n[i] as any)[k] = v; setAtts(n); };

  const submit = async () => {
    if (!form.patient_name.trim()) { showToast('请填写患者姓名', false); return; }
    if (!form.initial_diagnosis.trim()) { showToast('请填写初诊诊断', false); return; }
    if (!form.follow_up_plan.trim()) { showToast('请填写复诊方案', false); return; }
    if (!form.next_follow_up_date.trim()) { showToast('请填写下次复诊日', false); return; }
    setSubmitting(true);
    const payload: any = { ...form, operator_id: curUserId };
    if (atts.length) {
      payload.attachments = atts.filter((a) => a.file_name.trim());
    }
    try {
      const r = await api.createRecord(payload);
      if (r.code === 0 && r.data) {
        showToast(`新建成功：${(r.data as any).id}`);
        onCreated();
      } else {
        showToast(r.message || '新建失败', false);
      }
    } finally { setSubmitting(false); }
  };

  const row = (label: string, required = true, hint = '') => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>
        {label}{required && <span style={{ color: '#dc2626', marginLeft: 2 }}>*</span>}
        {hint && <span style={{ color: '#94a3b8', fontWeight: 400, marginLeft: 6 }}>{hint}</span>}
      </span>
    </label>
  );

  const inputStyle = {
    padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6,
    fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box' as const,
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: 'min(620px, 94vw)', background: '#fff', borderRadius: 12,
        boxShadow: '0 20px 60px rgba(0,0,0,.25)', overflow: 'hidden',
        display: 'flex', flexDirection: 'column', maxHeight: '90vh',
      }}>
        <div style={{
          padding: '16px 22px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'linear-gradient(135deg,#eff6ff,#eef2ff)',
        }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#1e3a8a' }}>📝 新建复诊登记</div>
          <button onClick={onClose} style={{
            border: 'none', background: 'none', fontSize: 20, cursor: 'pointer', color: '#6b7280',
          }}>✕</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {row('患者姓名')}
            <div><input value={form.patient_name} onChange={(e) => upd('patient_name', e.target.value)} placeholder="请输入" style={inputStyle} /></div>

            {row('身份证号', false)}
            <div><input value={form.patient_id_card} onChange={(e) => upd('patient_id_card', e.target.value)} placeholder="选填" style={inputStyle} /></div>

            {row('联系电话', false)}
            <div><input value={form.contact_phone} onChange={(e) => upd('contact_phone', e.target.value)} placeholder="选填" style={inputStyle} /></div>

            {row('下次复诊日', true, 'YYYY-MM-DD')}
            <div><input type="date" value={form.next_follow_up_date} onChange={(e) => upd('next_follow_up_date', e.target.value)} style={inputStyle} /></div>

            {row('院区', false)}
            <div>
              <select value={form.clinic_area} onChange={(e) => upd('clinic_area', e.target.value)} style={inputStyle}>
                <option>南院区中医馆</option>
                <option>北院区中医馆</option>
                <option>东院区中医馆</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>
              初诊诊断<span style={{ color: '#dc2626' }}>*</span>
            </span>
            <input value={form.initial_diagnosis} onChange={(e) => upd('initial_diagnosis', e.target.value)}
              placeholder="如：高血压复诊、糖尿病随访..." style={inputStyle} />
          </div>

          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>
              复诊方案<span style={{ color: '#dc2626' }}>*</span>
            </span>
            <textarea rows={3} value={form.follow_up_plan} onChange={(e) => upd('follow_up_plan', e.target.value)}
              placeholder="如：调整用药、复查化验检查..."
              style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} />
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>初始附件证据（选填）</span>
              <button onClick={addAtt} style={{
                fontSize: 12, color: '#2563eb', border: '1px dashed #bfdbfe',
                background: '#eff6ff', padding: '4px 10px', borderRadius: 4, cursor: 'pointer',
              }}>+ 添加附件</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {atts.map((a, i) => (
                <div key={i} style={{ display: 'flex', gap: 4 }}>
                  <select value={a.category} onChange={(e) => updAtt(i, 'category', e.target.value)} style={{
                    ...inputStyle, width: 120, padding: '6px 8px',
                  }}>
                    <option value="APPOINTMENT">复诊预约</option>
                    <option value="COURSE">疗程记录</option>
                    <option value="FOLLOWUP_EFFECT">效果回访</option>
                    <option value="PRESCRIPTION">处方笺</option>
                    <option value="MEDICAL">病历摘要</option>
                  </select>
                  <input value={a.file_name} onChange={(e) => updAtt(i, 'file_name', e.target.value)}
                    placeholder="文件名" style={{ ...inputStyle, flex: 1, padding: '6px 8px' }} />
                  <button onClick={() => remAtt(i)} style={{
                    border: 'none', background: 'none', color: '#dc2626',
                    fontSize: 16, cursor: 'pointer', padding: '0 6px',
                  }}>×</button>
                </div>
              ))}
              {atts.length === 0 && <div style={{ fontSize: 12, color: '#cbd5e1', padding: 12, textAlign: 'center', border: '1px dashed #e5e7eb', borderRadius: 6 }}>
                暂未添加附件（提交前可随时补充）
              </div>}
            </div>
          </div>
        </div>
        <div style={{
          padding: '14px 22px', borderTop: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'flex-end', gap: 10, background: '#f9fafb',
        }}>
          <button onClick={onClose} style={{
            padding: '8px 16px', borderRadius: 6, border: '1px solid #d1d5db',
            background: '#fff', color: '#374151', cursor: 'pointer', fontSize: 13,
          }}>取消</button>
          <button onClick={submit} disabled={submitting} style={{
            padding: '8px 20px', borderRadius: 6, border: 'none',
            background: '#2563eb', color: '#fff', cursor: submitting ? 'progress' : 'pointer',
            fontSize: 13, fontWeight: 600, opacity: submitting ? 0.7 : 1,
          }}>{submitting ? '创建中...' : '创建登记'}</button>
        </div>
      </div>
    </div>
  );
}

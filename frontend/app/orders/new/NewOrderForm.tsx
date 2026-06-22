'use client';
import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useOrderRefresh } from '../../../lib/orderRefresh';
import api, { Evidence } from '../../../lib/api';

export default function NewOrderForm() {
  const router = useRouter();
  const { triggerRefresh } = useOrderRefresh();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    guest_name: '', id_card: '', phone: '', room_no: '', room_type: '',
    planned_check_in: '', planned_check_out: '', total_amount: '', paid_amount: '',
  });
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [error, setError] = useState('');

  const upd = (k: keyof typeof form, v: string) => setForm({ ...form, [k]: v });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.guest_name.trim()) { setError('请填写客人姓名'); return; }
    setSubmitting(true);
    try {
      const body: any = {
        ...form,
        total_amount: form.total_amount ? parseFloat(form.total_amount) : 0,
        paid_amount: form.paid_amount ? parseFloat(form.paid_amount) : 0,
        planned_check_in: form.planned_check_in ? new Date(form.planned_check_in).toISOString() : null,
        planned_check_out: form.planned_check_out ? new Date(form.planned_check_out).toISOString() : null,
      };
      if (evidence.length) body.booking_evidence = evidence;
      const r: any = await api.post('/orders', body);
      triggerRefresh();
      router.push(`/orders/${r.data.id}`);
    } catch (err: any) {
      setError(err.message || '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card max-w-4xl mx-auto">
      <div className="card-header">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">发起住客订单</h2>
          <p className="text-xs text-slate-500 mt-0.5">前厅接待 · 住客登记员发起订单入口</p>
        </div>
        <button onClick={() => router.back()} className="btn-outline text-xs">取消</button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="card-body space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="label"><span className="text-red-500">*</span> 客人姓名</label>
              <input className="input" value={form.guest_name} onChange={(e) => upd('guest_name', e.target.value)} required />
            </div>
            <div>
              <label className="label">身份证号</label>
              <input className="input" value={form.id_card} onChange={(e) => upd('id_card', e.target.value)} />
            </div>
            <div>
              <label className="label">联系电话</label>
              <input className="input" value={form.phone} onChange={(e) => upd('phone', e.target.value)} />
            </div>
            <div>
              <label className="label">房型</label>
              <select className="input" value={form.room_type} onChange={(e) => upd('room_type', e.target.value)}>
                <option value="">请选择</option>
                <option>标准大床房</option><option>标准双床房</option>
                <option>豪华大床房</option><option>豪华双床房</option>
                <option>行政套房</option><option>家庭套房</option>
                <option>总统套房</option>
              </select>
            </div>
            <div>
              <label className="label">房号</label>
              <input className="input" value={form.room_no} onChange={(e) => upd('room_no', e.target.value)} placeholder="如：1208" />
            </div>
            <div></div>
            <div>
              <label className="label">计划入住</label>
              <input type="datetime-local" className="input" value={form.planned_check_in} onChange={(e) => upd('planned_check_in', e.target.value)} />
            </div>
            <div>
              <label className="label">计划退房</label>
              <input type="datetime-local" className="input" value={form.planned_check_out} onChange={(e) => upd('planned_check_out', e.target.value)} />
            </div>
            <div></div>
            <div>
              <label className="label">订单总额（元）</label>
              <input type="number" className="input" value={form.total_amount} onChange={(e) => upd('total_amount', e.target.value)} placeholder="0" />
            </div>
            <div>
              <label className="label">已收金额（元）</label>
              <input type="number" className="input" value={form.paid_amount} onChange={(e) => upd('paid_amount', e.target.value)} placeholder="0" />
            </div>
          </div>

          <div>
            <div className="label">预订凭证（可选，发起时可上传）</div>
            <div className="space-y-2">
              {evidence.length === 0 && <div className="text-xs text-slate-400 py-2">暂无凭证（可在办理中补充）</div>}
              {evidence.map((it, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 border border-slate-200 p-2 rounded">
                  <div className="col-span-3">
                    <input className="input !py-1 !text-xs" placeholder="类型" value={it.type}
                      onChange={(e) => { const n = [...evidence]; n[i].type = e.target.value; setEvidence(n); }} />
                  </div>
                  <div className="col-span-4">
                    <input className="input !py-1 !text-xs" placeholder="URL" value={it.url || ''}
                      onChange={(e) => { const n = [...evidence]; n[i].url = e.target.value; setEvidence(n); }} />
                  </div>
                  <div className="col-span-4">
                    <input className="input !py-1 !text-xs" placeholder="备注" value={it.note || ''}
                      onChange={(e) => { const n = [...evidence]; n[i].note = e.target.value; setEvidence(n); }} />
                  </div>
                  <div className="col-span-1 pt-1">
                    <button type="button" onClick={() => setEvidence(evidence.filter((_, idx) => idx !== i))} className="text-red-500 text-xs">删</button>
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setEvidence([...evidence, { type: '', url: '', note: '' }])} className="btn-outline text-xs">+ 添加预订凭证</button>
            </div>
          </div>

          {error && <div className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>}
        </div>
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button type="button" onClick={() => router.back()} className="btn-outline">取消</button>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? '提交中...' : '发起订单'}
          </button>
        </div>
      </form>
    </div>
  );
}

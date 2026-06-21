import { useEffect, useState } from 'react';
import { useAuth, authHeaders, Modal } from './utils.tsx';

interface Props {
  onClose: () => void;
}

export default function OrderForm({ onClose }: Props) {
  const { user } = useAuth();
  const [stores, setStores] = useState<any[]>([]);
  const [form, setForm] = useState({
    order_no: '',
    store_id: '',
    product_name: '',
    product_code: '',
    quantity: '',
    unit: '箱',
    urgency: 'normal',
  });
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetch('/api/stores', { headers: authHeaders(user) })
      .then((r) => r.json())
      .then((list) => {
        setStores(list);
        if (user.storeId) setForm((f) => ({ ...f, store_id: user.storeId! }));
      });
  }, [user]);

  const submit = async () => {
    if (!user) return;
    setError('');
    setErrors([]);
    setLoading(true);
    try {
      const r = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(user) },
        body: JSON.stringify({ ...form, quantity: parseInt(form.quantity) || 0 }),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || '创建失败');
        setErrors(d.errors || []);
        return;
      }
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open title="新建补货申请（补货登记员）" onClose={onClose} width={560}>
      <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 14, background: '#f6ffed', padding: '8px 12px', borderRadius: 4, border: '1px solid #b7eb8f' }}>
        ⚠️ 系统将校验：重复单号、必填字段、版本冲突（覆盖写入拦截）。异常都会被写入审计备注供追溯。
      </div>
      <div className="form-row">
        <label>申请单号（可选，不填自动生成）</label>
        <input className="input" value={form.order_no} onChange={(e) => setForm({ ...form, order_no: e.target.value })} placeholder="如 RP-20260622-001" />
      </div>
      <div className="form-row">
        <label>门店 *</label>
        <select className="select" value={form.store_id} onChange={(e) => setForm({ ...form, store_id: e.target.value })} disabled={!!user?.storeId}>
          <option value="">请选择</option>
          {stores.map((s) => (<option key={s.id} value={s.id}>{s.name} ({s.code})</option>))}
        </select>
      </div>
      <div className="form-row">
        <label>产品名称 *</label>
        <input className="input" value={form.product_name} onChange={(e) => setForm({ ...form, product_name: e.target.value })} placeholder="如 可口可乐 330ml*24" />
      </div>
      <div className="form-row">
        <label>产品编码 *</label>
        <input className="input" value={form.product_code} onChange={(e) => setForm({ ...form, product_code: e.target.value })} placeholder="如 SKU-COKE-001" />
      </div>
      <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label>数量 *</label>
          <input className="input" type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="箱数" />
        </div>
        <div>
          <label>单位</label>
          <select className="select" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
            <option value="箱">箱</option>
            <option value="件">件</option>
            <option value="袋">袋</option>
            <option value="瓶">瓶</option>
          </select>
        </div>
      </div>
      <div className="form-row">
        <label>紧急度</label>
        <select className="select" value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
          <option value="normal">正常</option>
          <option value="high">紧急</option>
          <option value="low">普通</option>
        </select>
      </div>

      {error && <div className="error-box">{error}</div>}
      {errors.length > 0 && (
        <div className="error-box">
          <strong>校验拦截原因：</strong>
          <ul>
            {errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      )}

      <div className="modal-actions">
        <button className="btn" onClick={onClose}>取消</button>
        <button className="btn btn-primary" onClick={submit} disabled={loading}>{loading ? '提交中...' : '创建申请'}</button>
      </div>
    </Modal>
  );
}

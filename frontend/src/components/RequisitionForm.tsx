import { useState, useEffect } from 'react';
import { useApi } from './ApiProvider';
import Modal from './Modal';

export default function RequisitionForm({ open, onClose, onSaved }) {
  const api = useApi();
  const [form, setForm] = useState({
    reagent_name: '', reagent_spec: '', quantity: 1, unit: '',
    purpose: '', responsible_person: '', priority: '普通', deadline: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [inventory, setInventory] = useState([]);

  useEffect(() => {
    if (open) {
      api('/inventory').then(res => setInventory(res.list || [])).catch(() => {});
    }
  }, [open, api]);

  const handleChange = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const selectReagent = (e) => {
    const id = Number(e.target.value);
    if (id) {
      const item = inventory.find(i => i.id === id);
      if (item) {
        setForm(prev => ({
          ...prev,
          reagent_name: item.reagent_name,
          reagent_spec: item.reagent_spec,
          unit: item.unit,
        }));
      }
    }
  };

  const handleSubmit = async () => {
    if (!form.reagent_name || !form.reagent_spec || !form.quantity || !form.unit) {
      setError('请填写必填字段（试剂名称、规格、数量、单位）');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api('/requisitions', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onSaved && onSaved();
      setForm({
        reagent_name: '', reagent_spec: '', quantity: 1, unit: '',
        purpose: '', responsible_person: '', priority: '普通', deadline: '',
      });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%', padding: '8px 12px', border: '1px solid #d1d5db',
    borderRadius: '6px', fontSize: '14px', boxSizing: 'border-box',
  };

  const labelStyle = { display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px', fontWeight: 500 };

  return (
    <Modal open={open} onClose={onClose} title="新建领用单">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <div style={{ padding: '8px 12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '14px' }}>{error}</div>}
        <div>
          <label style={labelStyle}>从库存选择试剂</label>
          <select style={inputStyle} onChange={selectReagent} value="">
            <option value="">— 手动填写或选择 —</option>
            {inventory.map(i => (
              <option key={i.id} value={i.id}>{i.reagent_name} / {i.reagent_spec} (库存{i.stock_quantity}{i.unit})</option>
            ))}
          </select>
        </div>
        <div>
          <label style={labelStyle}>试剂名称 *</label>
          <input style={inputStyle} value={form.reagent_name} onChange={e => handleChange('reagent_name', e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>规格 *</label>
            <input style={inputStyle} value={form.reagent_spec} onChange={e => handleChange('reagent_spec', e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>数量 *</label>
            <input style={inputStyle} type="number" min="0.01" step="0.01" value={form.quantity} onChange={e => handleChange('quantity', Number(e.target.value))} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>单位 *</label>
            <input style={inputStyle} value={form.unit} onChange={e => handleChange('unit', e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>优先级</label>
            <select style={inputStyle} value={form.priority} onChange={e => handleChange('priority', e.target.value)}>
              <option value="紧急">紧急</option>
              <option value="高">高</option>
              <option value="普通">普通</option>
              <option value="低">低</option>
            </select>
          </div>
        </div>
        <div>
          <label style={labelStyle}>用途</label>
          <textarea style={{ ...inputStyle, minHeight: '60px', resize: 'vertical' }} value={form.purpose} onChange={e => handleChange('purpose', e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>责任人</label>
            <input style={inputStyle} value={form.responsible_person} onChange={e => handleChange('responsible_person', e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>截止时间</label>
            <input style={inputStyle} type="date" value={form.deadline} onChange={e => handleChange('deadline', e.target.value)} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
          <button onClick={onClose} style={{ padding: '8px 20px', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: '#fff', cursor: 'pointer', fontSize: '14px' }}>取消</button>
          <button onClick={handleSubmit} disabled={loading} style={{
            padding: '8px 20px', border: 'none', borderRadius: '6px', backgroundColor: '#2563eb',
            color: '#fff', cursor: loading ? 'not-allowed' : 'pointer', fontSize: '14px', opacity: loading ? 0.6 : 1,
          }}>{loading ? '提交中...' : '提交'}</button>
        </div>
      </div>
    </Modal>
  );
}

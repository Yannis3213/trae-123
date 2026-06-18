import { h } from 'preact';
import { useState } from 'preact/hooks';
import { vouchers as voucherApi } from '../api';

const styles = {
  formField: { marginBottom: 14 },
  formLabel: { display: 'block', fontSize: 13, fontWeight: 600, color: '#4a5568', marginBottom: 4 },
  formInput: {
    width: '100%', padding: '8px 12px', fontSize: 13,
    border: '1px solid #e2e8f0', borderRadius: 6, boxSizing: 'border-box', outline: 'none',
  },
  formTextarea: {
    width: '100%', padding: '8px 12px', fontSize: 13,
    border: '1px solid #e2e8f0', borderRadius: 6, boxSizing: 'border-box',
    outline: 'none', height: 60, resize: 'vertical',
  },
  requiredMark: { color: '#e53e3e', marginLeft: 2 },
  btn: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#fff',
    background: '#dd6b20', border: 'none', borderRadius: 6, cursor: 'pointer',
  },
  btnDisabled: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#a0aec0',
    background: '#edf2f7', border: 'none', borderRadius: 6, cursor: 'default',
  },
  error: { color: '#e53e3e', fontSize: 13, marginBottom: 10 },
  success: { color: '#38a169', fontSize: 13, marginBottom: 10 },
};

export default function CorrectionForm({ voucher, currentUser, onSuccess }) {
  const [form, setForm] = useState({
    volunteer_name: voucher.volunteer_name || '',
    volunteer_id_number: voucher.volunteer_id_number || '',
    service_hours: voucher.service_hours || '',
    service_date: voucher.service_date || '',
    correction_note: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setError('');
    setSuccess(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.correction_note.trim()) {
      setError('补正说明为必填项');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await voucherApi.correct(voucher.id, { ...form, corrected_by: currentUser.id });
      setSuccess(true);
      onSuccess && onSuccess();
    } catch (err) {
      setError(err.message || '补正提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && <div style={styles.error}>{error}</div>}
      {success && <div style={styles.success}>补正提交成功</div>}

      <div style={styles.formField}>
        <label style={styles.formLabel}>志愿者姓名</label>
        <input style={styles.formInput} value={form.volunteer_name} onInput={(e) => updateField('volunteer_name', e.target.value)} />
      </div>
      <div style={styles.formField}>
        <label style={styles.formLabel}>身份证号</label>
        <input style={styles.formInput} value={form.volunteer_id_number} onInput={(e) => updateField('volunteer_id_number', e.target.value)} />
      </div>
      <div style={styles.formField}>
        <label style={styles.formLabel}>服务时长</label>
        <input style={styles.formInput} type="number" step="0.5" value={form.service_hours} onInput={(e) => updateField('service_hours', e.target.value)} />
      </div>
      <div style={styles.formField}>
        <label style={styles.formLabel}>服务日期</label>
        <input style={styles.formInput} type="date" value={form.service_date} onInput={(e) => updateField('service_date', e.target.value)} />
      </div>
      <div style={styles.formField}>
        <label style={styles.formLabel}>补正说明<span style={styles.requiredMark}>*</span></label>
        <textarea style={styles.formTextarea} value={form.correction_note} onInput={(e) => updateField('correction_note', e.target.value)} placeholder="请填写补正原因和修改说明" />
      </div>
      <button style={submitting ? styles.btnDisabled : styles.btn} type="submit" disabled={submitting}>
        {submitting ? '提交中...' : '提交补正'}
      </button>
    </form>
  );
}

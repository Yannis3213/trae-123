import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createOrder } from '../api';

export default function CreateOrderForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    order_no: '',
    reporter_name: '',
    reporter_phone: '',
    reporter_address: '',
    report_time: new Date().toISOString().slice(0, 16),
    urgency: 'normal',
    description: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await createOrder({
        ...form,
        source: 'online',
        report_time: form.report_time ? new Date(form.report_time).toISOString().slice(0, 19).replace('T', ' ') : '',
      });
      navigate('/agent');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>新建报修单</h1>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>工单号 *</label>
              <input name="order_no" value={form.order_no} onChange={handleChange} placeholder="如 RQ20240005" required />
            </div>
            <div className="form-group">
              <label>报修时间</label>
              <input type="datetime-local" name="report_time" value={form.report_time} onChange={handleChange} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>报修人姓名 *</label>
              <input name="reporter_name" value={form.reporter_name} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label>联系电话 *</label>
              <input name="reporter_phone" value={form.reporter_phone} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-group">
            <label>报修地址 *</label>
            <input name="reporter_address" value={form.reporter_address} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label>紧急程度</label>
            <select name="urgency" value={form.urgency} onChange={handleChange}>
              <option value="normal">普通</option>
              <option value="urgent">紧急</option>
              <option value="emergency">特急</option>
            </select>
          </div>
          <div className="form-group">
            <label>问题描述</label>
            <textarea name="description" value={form.description} onChange={handleChange} />
          </div>
          <div className="btn-group">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '提交中...' : '提交'}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

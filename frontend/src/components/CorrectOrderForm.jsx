import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrderDetail, correctOrder } from '../api';

export default function CorrectOrderForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [form, setForm] = useState({
    reporter_name: '',
    reporter_phone: '',
    reporter_address: '',
    report_time: '',
    urgency: 'normal',
    description: '',
  });
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [version, setVersion] = useState(1);

  useEffect(() => {
    getOrderDetail(id)
      .then((data) => {
        setOrder(data);
        setForm({
          reporter_name: data.reporter_name || '',
          reporter_phone: data.reporter_phone || '',
          reporter_address: data.reporter_address || '',
          report_time: (data.report_time || '').slice(0, 16),
          urgency: data.urgency || 'normal',
          description: data.description || '',
        });
        setVersion(data.version || 1);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await correctOrder(id, {
        ...form,
        version,
        report_time: form.report_time ? new Date(form.report_time).toISOString().slice(0, 19).replace('T', ' ') : '',
      });
      navigate('/agent');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!order && !error) return <div className="loading">加载中...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>补正报修单 - {order?.order_no || id}</h1>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {order?.correction_reason && (
        <div className="exception-panel">
          <h4>退回补正原因</h4>
          <p>{order.correction_reason}</p>
        </div>
      )}

      <div className="card">
        <form onSubmit={handleSubmit}>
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
          <div className="form-row">
            <div className="form-group">
              <label>报修时间</label>
              <input type="datetime-local" name="report_time" value={form.report_time} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label>紧急程度</label>
              <select name="urgency" value={form.urgency} onChange={handleChange}>
                <option value="normal">普通</option>
                <option value="urgent">紧急</option>
                <option value="emergency">特急</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>问题描述</label>
            <textarea name="description" value={form.description} onChange={handleChange} />
          </div>
          <div className="btn-group">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '提交中...' : '提交补正'}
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

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrderDetail, updateOrder } from '../api';

export default function EditOrderForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    reporter_name: '',
    reporter_phone: '',
    reporter_address: '',
    report_time: '',
    urgency: 'normal',
    description: '',
  });
  const [version, setVersion] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getOrderDetail(id)
      .then((data) => {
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
      await updateOrder(id, {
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

  return (
    <div>
      <div className="page-header">
        <h1>编辑报修单</h1>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <form onSubmit={handleSubmit}>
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
            <label>问题描述</label>
            <textarea name="description" value={form.description} onChange={handleChange} />
          </div>
          <div className="btn-group">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '保存中...' : '保存'}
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

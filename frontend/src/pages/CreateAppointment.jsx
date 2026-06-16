import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appointmentAPI } from '../api';
import { showToast } from '../components/Toast';
import dayjs from 'dayjs';

export default function CreateAppointment() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    car_model: '',
    car_vin: '',
    car_price: '',
    viewing_date: dayjs().add(3, 'day').format('YYYY-MM-DDTHH:mm'),
    viewing_location: '',
    due_date: dayjs().add(7, 'day').format('YYYY-MM-DD')
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.customer_name || !form.customer_phone || !form.car_model || !form.viewing_date || !form.viewing_location || !form.due_date) {
      showToast('请填写必填字段', 'warning');
      return;
    }
    setLoading(true);
    try {
      await appointmentAPI.create({
        ...form,
        car_price: form.car_price ? parseFloat(form.car_price) : null,
        viewing_date: new Date(form.viewing_date).toISOString(),
        due_date: new Date(form.due_date).toISOString()
      });
      showToast('预约单创建成功', 'success');
      navigate('/appointments');
    } catch (e) {
      showToast(e.response?.data?.error || '创建失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">新建预约单</h2>
        <button className="default" onClick={() => navigate('/appointments')}>← 返回列表</button>
      </div>

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="detail-grid">
            <div className="form-group">
              <label>客户姓名 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <input
                type="text"
                name="customer_name"
                value={form.customer_name}
                onChange={handleChange}
                placeholder="请输入客户姓名"
                required
              />
            </div>
            <div className="form-group">
              <label>联系电话 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <input
                type="tel"
                name="customer_phone"
                value={form.customer_phone}
                onChange={handleChange}
                placeholder="请输入联系电话"
                required
              />
            </div>
            <div className="form-group">
              <label>意向车型 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <input
                type="text"
                name="car_model"
                value={form.car_model}
                onChange={handleChange}
                placeholder="如：宝马5系 2023款"
                required
              />
            </div>
            <div className="form-group">
              <label>车辆VIN码</label>
              <input
                type="text"
                name="car_vin"
                value={form.car_vin}
                onChange={handleChange}
                placeholder="17位车架号"
              />
            </div>
            <div className="form-group">
              <label>车辆报价（元）</label>
              <input
                type="number"
                name="car_price"
                value={form.car_price}
                onChange={handleChange}
                placeholder="请输入报价"
              />
            </div>
            <div className="form-group">
              <label>看车日期时间 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <input
                type="datetime-local"
                name="viewing_date"
                value={form.viewing_date}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>看车地点 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <input
                type="text"
                name="viewing_location"
                value={form.viewing_location}
                onChange={handleChange}
                placeholder="如：北京朝阳门店"
                required
              />
            </div>
            <div className="form-group">
              <label>处理到期日 <span style={{ color: '#ff4d4f' }}>*</span></label>
              <input
                type="date"
                name="due_date"
                value={form.due_date}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="btn-group" style={{ marginTop: '24px', justifyContent: 'flex-end' }}>
            <button type="button" className="default" onClick={() => navigate('/appointments')}>取消</button>
            <button type="submit" className="primary" disabled={loading}>
              {loading ? '创建中...' : '创建预约单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

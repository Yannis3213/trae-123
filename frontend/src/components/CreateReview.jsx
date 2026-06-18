import { useState } from 'react'
import { api } from '../api.js'

export default function CreateReview({ onClose, user, onCreated }) {
  const [form, setForm] = useState({
    driver_id: '',
    driver_name: '',
    phone: '',
    id_card_no: '',
    vehicle_plate: '',
    due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  })
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.driver_id || !form.driver_name) {
      alert('请填写司机档案号和姓名')
      return
    }
    setSubmitting(true)
    try {
      await api.createReview({
        ...form,
        created_by: user.name,
        created_role: user.role,
        handler_name: '调度主管-李四',
        handler_role: 'dispatcher',
      })
      onCreated()
    } catch (err) {
      alert(err.response?.data?.error || '创建失败')
    }
    setSubmitting(false)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>新建司机审核单</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label>司机档案号 *</label>
              <input
                type="text"
                value={form.driver_id}
                onChange={(e) => setForm({ ...form, driver_id: e.target.value })}
                placeholder="如：DRV008"
              />
            </div>
            <div className="form-group">
              <label>司机姓名 *</label>
              <input
                type="text"
                value={form.driver_name}
                onChange={(e) => setForm({ ...form, driver_name: e.target.value })}
                placeholder="请输入司机姓名"
              />
            </div>
            <div className="form-group">
              <label>身份证号</label>
              <input
                type="text"
                value={form.id_card_no}
                onChange={(e) => setForm({ ...form, id_card_no: e.target.value })}
                placeholder="请输入身份证号"
              />
            </div>
            <div className="form-group">
              <label>联系电话</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="请输入联系电话"
              />
            </div>
            <div className="form-group">
              <label>车牌号</label>
              <input
                type="text"
                value={form.vehicle_plate}
                onChange={(e) => setForm({ ...form, vehicle_plate: e.target.value })}
                placeholder="如：京A12345"
              />
            </div>
            <div className="form-group">
              <label>审核截止日期</label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </div>
            <div className="demo-tip">
              提交后将自动流转至调度主管进行过程核验
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
            <button type="submit" className="btn btn-primary" style={{ width: 'auto' }} disabled={submitting}>
              {submitting ? '提交中...' : '提交审核单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

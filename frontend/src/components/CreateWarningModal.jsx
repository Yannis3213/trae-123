import { useState } from 'react'
import { getRoleApi } from '../api/client'

function CreateWarningModal({ role, onClose, onCreated }) {
  const api = getRoleApi(role)
  const [form, setForm] = useState({
    customer_name: '',
    warning_type: '',
    warning_level: 'medium',
    evidence: '',
    batch_no: '',
    source: 'manual',
  })

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async () => {
    if (!form.customer_name || !form.warning_type) {
      alert('请填写客户名称和预警类型')
      return
    }
    try {
      await api.createWarning(form)
      onCreated?.()
    } catch (e) {
      alert('创建失败')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: '500px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>新建风险预警单</h3>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">
          <div className="form-row">
            <div className="form-group">
              <label>客户名称 *</label>
              <input
                type="text"
                name="customer_name"
                value={form.customer_name}
                onChange={handleChange}
                placeholder="请输入客户名称"
              />
            </div>
            <div className="form-group">
              <label>预警类型 *</label>
              <select
                name="warning_type"
                value={form.warning_type}
                onChange={handleChange}
              >
                <option value="">请选择</option>
                <option value="应收账款逾期预警">应收账款逾期预警</option>
                <option value="存货质押率超标">存货质押率超标</option>
                <option value="客户资质变更预警">客户资质变更预警</option>
                <option value="授信额度使用率超标">授信额度使用率超标</option>
                <option value="交易对手风险预警">交易对手风险预警</option>
                <option value="担保物价值波动">担保物价值波动</option>
                <option value="经营异常预警">经营异常预警</option>
                <option value="财务指标恶化预警">财务指标恶化预警</option>
                <option value="关联交易异常">关联交易异常</option>
                <option value="项目进度滞后预警">项目进度滞后预警</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>预警级别</label>
              <select
                name="warning_level"
                value={form.warning_level}
                onChange={handleChange}
              >
                <option value="low">低</option>
                <option value="medium">中</option>
                <option value="high">高</option>
              </select>
            </div>
            <div className="form-group">
              <label>来源</label>
              <select
                name="source"
                value={form.source}
                onChange={handleChange}
              >
                <option value="manual">手工补录</option>
                <option value="customer_ops">客户运营补录</option>
                <option value="batch_import">批量导入</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>批次号</label>
            <input
              type="text"
              name="batch_no"
              value={form.batch_no}
              onChange={handleChange}
              placeholder="选填，批量导入时填写批次号"
            />
          </div>

          <div className="form-group">
            <label>证据描述</label>
            <textarea
              name="evidence"
              value={form.evidence}
              onChange={handleChange}
              placeholder="请详细描述预警证据..."
              rows={4}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={handleSubmit}>创建预警单</button>
        </div>
      </div>
    </div>
  )
}

export default CreateWarningModal

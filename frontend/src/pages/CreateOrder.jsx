import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { serviceOrderAPI, studentAPI } from '../services/api';

function CreateOrder() {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [formData, setFormData] = useState({
    student_id: '',
    type: '',
    description: '',
    evidence: '',
  });
  const [duplicateCheck, setDuplicateCheck] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const orderTypes = [
    '课程调课申请',
    '退费申请',
    '补课安排',
    '课程投诉',
    '转班申请',
    '休学申请',
    '教材补发',
    '成绩复核',
    '其他',
  ];

  useEffect(() => {
    loadStudents();
  }, []);

  useEffect(() => {
    if (formData.student_id && formData.type) {
      checkDuplicate();
    } else {
      setDuplicateCheck(null);
    }
  }, [formData.student_id, formData.type]);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const response = await studentAPI.getStudents();
      setStudents(response.data);
    } catch (err) {
      console.error('加载学员失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const checkDuplicate = async () => {
    try {
      const response = await serviceOrderAPI.checkDuplicate({
        student_id: formData.student_id,
        type: formData.type,
      });
      setDuplicateCheck(response.data);
    } catch (err) {
      console.error('重复检查失败:', err);
    }
  };

  const handleChange = (field, value) => {
    setFormData(f => ({ ...f, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.student_id || !formData.type) {
      alert('请填写学员和类型');
      return;
    }

    if (duplicateCheck?.is_duplicate) {
      const confirm = window.confirm(
        '检测到存在同类型未完成服务单，是否仍要创建？\n\n' +
        '注意：重复补录可能导致数据混乱，建议先处理现有服务单。'
      );
      if (!confirm) return;
    }

    setSubmitting(true);
    try {
      const response = await serviceOrderAPI.createOrder({
        ...formData,
        student_id: parseInt(formData.student_id),
      });
      alert('创建成功！');
      navigate(`/service-orders/${response.data.id}`);
    } catch (err) {
      alert(err.response?.data?.error || '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h2 className="page-title">登记课程服务单</h2>

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>学员 <span style={{ color: '#f5222d' }}>*</span></label>
              <select
                value={formData.student_id}
                onChange={(e) => handleChange('student_id', e.target.value)}
                required
              >
                <option value="">请选择学员</option>
                {students.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}（{s.student_no} - {s.grade}）
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>类型 <span style={{ color: '#f5222d' }}>*</span></label>
              <select
                value={formData.type}
                onChange={(e) => handleChange('type', e.target.value)}
                required
              >
                <option value="">请选择类型</option>
                {orderTypes.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          {duplicateCheck?.is_duplicate && (
            <div className="alert alert-warning">
              <strong>⚠️ 重复补录拦截提示：</strong>
              <p style={{ marginTop: '8px' }}>{duplicateCheck.reason}</p>
              {duplicateCheck.existing_order && (
                <p style={{ marginTop: '4px' }}>
                  现有服务单：{duplicateCheck.existing_order.order_no}
                  （状态：{duplicateCheck.existing_order.status}，
                  阶段：{duplicateCheck.existing_order.current_stage}）
                </p>
              )}
              <p style={{ marginTop: '8px', fontSize: '12px' }}>
                系统检测到该学员存在同类型未完成服务单。
                为防止重复补录或覆盖写入，建议先处理现有服务单。
                如确需创建，请在提交时确认。
              </p>
            </div>
          )}

          <div className="form-group">
            <label>描述</label>
            <textarea
              value={formData.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="请详细描述服务单内容"
            />
          </div>

          <div className="form-group">
            <label>证据材料</label>
            <textarea
              value={formData.evidence}
              onChange={(e) => handleChange('evidence', e.target.value)}
              placeholder="请上传或描述相关证据材料（文本描述）"
            />
          </div>

          <div style={{ marginTop: '24px', display: 'flex', gap: '12px' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? '提交中...' : '提交登记'}
            </button>
            <button type="button" className="btn btn-default" onClick={() => navigate('/service-orders')}>
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateOrder;

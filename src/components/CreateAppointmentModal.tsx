import React, { useState } from 'react';
import { X, Calendar, CircleCheckBig } from 'lucide-react';
import { api } from '@/utils/api';

interface CreateAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CreateAppointmentModal: React.FC<CreateAppointmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('');
  const [deadline, setDeadline] = useState('');
  const [scheduleEvidenceName, setScheduleEvidenceName] = useState('预约排班表.png');
  const [remark, setRemark] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setError('');
    if (!patientName.trim()) {
      setError('请输入患者姓名');
      return;
    }
    if (!patientPhone.trim()) {
      setError('请输入患者电话');
      return;
    }
    if (!appointmentTime) {
      setError('请选择预约时间');
      return;
    }
    if (!scheduleEvidenceName.trim()) {
      setError('请输入预约排班证据名称');
      return;
    }

    setLoading(true);
    try {
      await api.createAppointment({
        patient_name: patientName.trim(),
        patient_phone: patientPhone.trim(),
        appointment_time: appointmentTime,
        deadline: deadline || undefined,
        schedule_evidence_name: scheduleEvidenceName.trim(),
        remark: remark.trim() || undefined,
      });
      setPatientName('');
      setPatientPhone('');
      setAppointmentTime('');
      setDeadline('');
      setScheduleEvidenceName('预约排班表.png');
      setRemark('');
      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e.message || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 animate-fade-in">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-50 rounded-xl flex items-center justify-center">
              <Calendar className="w-5 h-5 text-primary-500" />
            </div>
            <h3 className="text-lg font-bold text-gray-800">新建预约记录</h3>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">患者姓名 *</label>
            <input
              className="input-field w-full"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="请输入患者姓名"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">联系电话 *</label>
            <input
              className="input-field w-full"
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="请输入联系电话"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">预约时间 *</label>
              <input
                type="datetime-local"
                className="input-field w-full"
                value={appointmentTime}
                onChange={(e) => setAppointmentTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">截止时间</label>
              <input
                type="datetime-local"
                className="input-field w-full"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                placeholder="默认预约时间+7天"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              <CircleCheckBig className="w-4 h-4 inline mr-1 text-primary-500" />
              预约排班证据名称 *
            </label>
            <input
              className="input-field w-full"
              value={scheduleEvidenceName}
              onChange={(e) => setScheduleEvidenceName(e.target.value)}
              placeholder="如：预约排班表.png"
            />
            <p className="text-xs text-gray-400 mt-1">创建记录时必须携带排班证据</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
            <textarea
              className="input-field w-full h-20 resize-none"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="录入说明（可选）"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-100">
          <button onClick={onClose} className="btn-secondary">取消</button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="btn-primary flex items-center gap-2"
          >
            {loading && <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />}
            创建记录
          </button>
        </div>
      </div>
    </div>
  );
};

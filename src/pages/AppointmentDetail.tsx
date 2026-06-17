import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, Paperclip, FileText, Upload, CircleCheckBig, Pencil } from 'lucide-react';
import { api } from '@/utils/api';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/store/authStore';
import { Appointment, AppointmentTrack, Evidence, ExceptionLog, STATUS_LABELS, EVIDENCE_TYPE_LABELS, ROLE_LABELS, EvidenceType } from '@/types';
import { StatusTag } from '@/components/StatusTag';
import { WarningDot } from '@/components/WarningDot';
import { Timeline } from '@/components/Timeline';
import { StatusActionModal } from '@/components/StatusActionModal';

interface AppointmentDetailData extends Appointment {
  tracks: AppointmentTrack[];
  evidences: Evidence[];
}

export const AppointmentDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { getStatusPermission } = usePermission();
  const { user } = useAuthStore();
  const [appointment, setAppointment] = useState<AppointmentDetailData | null>(null);
  const [exceptions, setExceptions] = useState<ExceptionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'tracks' | 'evidences' | 'exceptions'>(
    (searchParams.get('tab') as any) || 'tracks'
  );
  const [showExceptions, setShowExceptions] = useState(false);
  const evidenceTypeParam = searchParams.get('evidenceType');

  useEffect(() => {
    if (activeTab === 'evidences' && evidenceTypeParam && appointment) {
      setTimeout(() => {
        const element = document.getElementById(`evidence-group-${evidenceTypeParam}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
          element.classList.add('ring-2', 'ring-primary-400', 'ring-offset-2');
          setTimeout(() => {
            element.classList.remove('ring-2', 'ring-primary-400', 'ring-offset-2');
          }, 2000);
        }
      }, 100);
    }
  }, [activeTab, evidenceTypeParam, appointment]);

  const [uploadType, setUploadType] = useState<EvidenceType>('schedule');
  const [uploadName, setUploadName] = useState('');
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');

  const loadData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [aptData, excData] = await Promise.all([
        api.getAppointmentDetail(id) as Promise<AppointmentDetailData>,
        api.getExceptions(id) as Promise<ExceptionLog[]>,
      ]);
      setAppointment(aptData);
      setExceptions(excData);
    } catch (e) {
      console.error('Failed to load appointment detail:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleUploadEvidence = async () => {
    if (!id || !uploadName.trim()) {
      setUploadError('请输入证据名称');
      return;
    }
    setUploadLoading(true);
    setUploadError('');
    try {
      await api.uploadEvidence(id, uploadType, uploadName.trim());
      setUploadName('');
      loadData();
    } catch (e: any) {
      setUploadError(e.message || '上传失败');
    } finally {
      setUploadLoading(false);
    }
  };

  const handleStartEdit = () => {
    if (!appointment) return;
    setEditName(appointment.patientName);
    setEditPhone(appointment.patientPhone);
    setEditTime(appointment.appointmentTime.replace(' ', 'T').slice(0, 16));
    setEditDeadline(appointment.deadline.replace(' ', 'T').slice(0, 16));
    setEditMode(true);
    setEditError('');
  };

  const handleSaveEdit = async () => {
    if (!id || !appointment) return;
    setEditLoading(true);
    setEditError('');

    const originalTime = appointment.appointmentTime.replace(' ', 'T').slice(0, 16);
    const originalDeadline = appointment.deadline.replace(' ', 'T').slice(0, 16);

    const payload: Record<string, any> = { version: appointment.version };

    if (editName !== appointment.patientName) {
      payload.patient_name = editName;
    }
    if (editPhone !== appointment.patientPhone) {
      payload.patient_phone = editPhone;
    }
    if (editTime !== originalTime) {
      payload.appointment_time = editTime.replace('T', ' ');
    }
    if (editDeadline !== originalDeadline) {
      payload.deadline = editDeadline.replace('T', ' ');
    }

    try {
      const result = await api.updateAppointment(id, payload);
      setEditMode(false);
      if (result.updated && result.appointment) {
        setAppointment(prev => prev ? { ...prev, ...result.appointment, tracks: prev.tracks } : null);
      }
      await loadData();
      window.dispatchEvent(new CustomEvent('appointment-updated', { detail: { id, appointment: result.appointment } }));
    } catch (e: any) {
      setEditError(e.message || '保存失败');
    } finally {
      setEditLoading(false);
    }
  };

  if (loading || !appointment) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-73px)]">
        <div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const permission = getStatusPermission(appointment.status);

  const allowedUploadTypes: EvidenceType[] = (() => {
    if (!user) return [];
    if (user.role === 'front_desk') return ['schedule', 'arrival', 'no_show', 'other'];
    if (user.role === 'dentist') return ['arrival', 'no_show', 'other'];
    if (user.role === 'director') return ['other'];
    return [];
  })();

  const canEdit = user?.role === 'front_desk' && appointment.status === 'pending_assign';

  const scheduleEvidences = appointment.evidences.filter(e => e.type === 'schedule');
  const arrivalEvidences = appointment.evidences.filter(e => e.type === 'arrival');
  const noShowEvidences = appointment.evidences.filter(e => e.type === 'no_show');
  const otherEvidences = appointment.evidences.filter(e => e.type === 'other');

  return (
    <div className="h-[calc(100vh-73px)] flex flex-col overflow-hidden">
      <div className="bg-white border-b border-gray-100 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-gray-800">
                  预约记录详情
                </h2>
                <span className="font-mono text-sm text-gray-500">
                  {appointment.id}
                </span>
                <StatusTag status={appointment.status} />
                <WarningDot level={appointment.warningLevel} showLabel />
              </div>
              {editMode ? (
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <input
                    className="input-field text-sm py-1 w-32"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="患者姓名"
                  />
                  <input
                    className="input-field text-sm py-1 w-36"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="电话"
                  />
                  <div>
                    <label className="text-xs text-gray-500 mr-1">预约</label>
                    <input
                      type="datetime-local"
                      className="input-field text-sm py-1"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 mr-1">截止</label>
                    <input
                      type="datetime-local"
                      className="input-field text-sm py-1"
                      value={editDeadline}
                      onChange={(e) => setEditDeadline(e.target.value)}
                    />
                  </div>
                  <button onClick={handleSaveEdit} disabled={editLoading} className="btn-primary text-xs py-1 px-3">
                    保存
                  </button>
                  <button onClick={() => setEditMode(false)} className="btn-secondary text-xs py-1 px-3">
                    取消
                  </button>
                  {editError && <span className="text-xs text-red-500">{editError}</span>}
                </div>
              ) : (
                <div className="text-sm text-gray-500 mt-1 flex items-center gap-2">
                  <span>患者：{appointment.patientName} | 电话：{appointment.patientPhone} | 预约时间：{new Date(appointment.appointmentTime).toLocaleString('zh-CN')}</span>
                  {canEdit && (
                    <button onClick={handleStartEdit} className="p-1 hover:bg-gray-100 rounded">
                      <Pencil className="w-3.5 h-3.5 text-gray-400" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {exceptions.length > 0 && (
              <button
                onClick={() => setShowExceptions(!showExceptions)}
                className={`px-4 py-2 rounded-lg flex items-center gap-2 transition-colors ${
                  showExceptions
                    ? 'bg-orange-100 text-orange-600'
                    : 'bg-orange-50 text-orange-500 hover:bg-orange-100'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                异常日志 ({exceptions.length})
              </button>
            )}
            {permission.canUpdate && permission.nextStatus && (
              <button
                onClick={() => setModalOpen(true)}
                className="btn-primary"
              >
                {STATUS_LABELS[permission.nextStatus]}
              </button>
            )}
            {!permission.canUpdate && permission.disabledReason && (
              <div className="px-4 py-2 bg-gray-100 text-gray-500 rounded-lg text-sm">
                {permission.disabledReason}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex border-b border-gray-100 bg-white">
            {[
              { key: 'tracks', label: '处理轨迹', icon: <FileText className="w-4 h-4" /> },
              { key: 'evidences', label: `证据附件 (${appointment.evidences.length})`, icon: <Paperclip className="w-4 h-4" /> },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`px-6 py-4 flex items-center gap-2 font-medium transition-colors ${
                  activeTab === tab.key
                    ? 'text-primary-500 border-b-2 border-primary-500'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
            {activeTab === 'tracks' && (
              <div className="animate-fade-in">
                <h3 className="font-bold text-gray-800 mb-6">处理时序轨迹</h3>
                {appointment.tracks.length > 0 ? (
                  <Timeline tracks={appointment.tracks} />
                ) : (
                  <div className="text-center py-12 text-gray-400">
                    暂无处理轨迹
                  </div>
                )}
              </div>
            )}

            {activeTab === 'evidences' && (
              <div className="animate-fade-in">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="font-bold text-gray-800">证据附件</h3>
                </div>

                {allowedUploadTypes.length > 0 && (
                  <div className="card p-4 mb-6 bg-primary-50/50 border-primary-100">
                    <h4 className="font-medium text-gray-700 mb-3 flex items-center gap-2">
                      <Upload className="w-4 h-4 text-primary-500" />
                      上传证据
                    </h4>
                    <div className="flex items-end gap-3">
                      <div className="flex-1">
                        <label className="block text-xs text-gray-500 mb-1">证据类型</label>
                        <select
                          className="input-field w-full"
                          value={uploadType}
                          onChange={(e) => setUploadType(e.target.value as EvidenceType)}
                        >
                          {allowedUploadTypes.map(t => (
                            <option key={t} value={t}>{EVIDENCE_TYPE_LABELS[t]}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex-[2]">
                        <label className="block text-xs text-gray-500 mb-1">证据名称</label>
                        <input
                          className="input-field w-full"
                          value={uploadName}
                          onChange={(e) => setUploadName(e.target.value)}
                          placeholder="如：到诊确认单.png"
                        />
                      </div>
                      <button
                        onClick={handleUploadEvidence}
                        disabled={uploadLoading || !uploadName.trim()}
                        className="btn-primary flex items-center gap-2 shrink-0"
                      >
                        {uploadLoading ? (
                          <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                        ) : (
                          <Upload className="w-4 h-4" />
                        )}
                        上传
                      </button>
                    </div>
                    {uploadError && (
                      <div className="mt-2 text-xs text-red-500">{uploadError}</div>
                    )}
                    <p className="text-xs text-gray-400 mt-2">
                      当前角色可上传：{allowedUploadTypes.map(t => EVIDENCE_TYPE_LABELS[t]).join('、')}
                    </p>
                  </div>
                )}

                {[
                  { label: '预约排班', items: scheduleEvidences, type: 'schedule' },
                  { label: '到诊确认', items: arrivalEvidences, type: 'arrival' },
                  { label: '爽约处理', items: noShowEvidences, type: 'no_show' },
                  { label: '其他', items: otherEvidences, type: 'other' },
                ].filter(group => group.items.length > 0).map(group => (
                  <div key={group.type} id={`evidence-group-${group.type}`} className="mb-6 transition-all duration-300">
                    <h4 className="font-medium text-gray-700 mb-3 flex items-center gap-2">
                      <CircleCheckBig className="w-4 h-4 text-primary-500" />
                      {group.label} ({group.items.length})
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {group.items.map((ev) => (
                        <div key={ev.id} className="card p-4">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 bg-primary-50 rounded-lg flex items-center justify-center">
                              <Paperclip className="w-5 h-5 text-primary-500" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-sm truncate">
                                {ev.name}
                              </div>
                              <div className="text-xs text-gray-500">
                                {EVIDENCE_TYPE_LABELS[ev.type]}
                              </div>
                            </div>
                          </div>
                          <div className="text-xs text-gray-400 flex items-center justify-between">
                            <span>上传人：{ev.uploadedBy}</span>
                            <span>{new Date(ev.createdAt).toLocaleDateString('zh-CN')}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {appointment.evidences.length === 0 && (
                  <div className="text-center py-12 text-gray-400">
                    暂无证据附件
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {showExceptions && (
          <div className="w-96 bg-white border-l border-gray-100 flex flex-col overflow-hidden animate-slide-in-right">
            <div className="p-4 border-b border-gray-100">
              <h3 className="font-bold text-orange-600 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                异常日志（仅作证据展示）
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                异常日志仅记录操作异常，不替代真实处理结果
              </p>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {exceptions.map((exc) => (
                <div key={exc.id} className="card p-4 bg-orange-50 border-orange-100">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-orange-600">
                      {exc.errorType}
                    </span>
                    <span className="text-xs text-gray-400">
                      {new Date(exc.createdAt).toLocaleString('zh-CN')}
                    </span>
                  </div>
                  <div className="text-sm text-gray-700 mb-2">
                    {exc.errorMessage}
                  </div>
                  <div className="text-xs text-gray-500">
                    操作人：{exc.operatorName}
                  </div>
                  {exc.requestData && (
                    <div className="mt-2 pt-2 border-t border-orange-100">
                      <div className="text-xs text-gray-400 mb-1">请求数据：</div>
                      <pre className="text-xs bg-white/50 p-2 rounded overflow-x-auto">
                        {exc.requestData}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="w-72 bg-white border-l border-gray-100 p-4 overflow-y-auto">
          <div className="card p-4 mb-4">
            <h4 className="font-bold text-gray-800 mb-3">基本信息</h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">记录ID</span>
                <span className="font-mono">{appointment.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">当前状态</span>
                <StatusTag status={appointment.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">当前处理人</span>
                <span>{appointment.currentHandler}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">到期预警</span>
                <WarningDot level={appointment.warningLevel} showLabel />
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">截止时间</span>
                <span>{new Date(appointment.deadline).toLocaleDateString('zh-CN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">版本号</span>
                <span>v{appointment.version}</span>
              </div>
            </div>
          </div>

          <div className="card p-4 mb-4">
            <h4 className="font-bold text-gray-800 mb-3">证据统计</h4>
            <div className="space-y-2">
              {[
                { label: '预约排班', count: scheduleEvidences.length, color: 'bg-blue-500' },
                { label: '到诊确认', count: arrivalEvidences.length, color: 'bg-green-500' },
                { label: '爽约处理', count: noShowEvidences.length, color: 'bg-orange-500' },
                { label: '其他', count: otherEvidences.length, color: 'bg-gray-400' },
              ].map(item => (
                <div key={item.label} className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${item.color}`} />
                  <span className="text-sm text-gray-600 flex-1">{item.label}</span>
                  <span className="text-sm font-medium">{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <h4 className="font-bold text-gray-800 mb-3">处理进度</h4>
            <div className="space-y-3">
              {appointment.tracks.map((track, idx) => (
                <div key={track.id} className="flex items-center gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    idx === appointment.tracks.length - 1
                      ? 'bg-primary-500 text-white'
                      : 'bg-gray-200 text-gray-600'
                  }`}>
                    {idx + 1}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium">
                      {ROLE_LABELS[track.operatorRole]} - {track.operatorName}
                    </div>
                    <div className="text-xs text-gray-500">
                      {track.action}{track.toStatus ? ` → ${STATUS_LABELS[track.toStatus]}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <StatusActionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        appointmentId={appointment.id}
        currentStatus={appointment.status}
        targetStatus={permission.nextStatus!}
        version={appointment.version}
        onSuccess={loadData}
      />
    </div>
  );
};

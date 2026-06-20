import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { followUpApi, appealApi, evidenceApi } from '../api';
import type { FollowUpDetailResponse } from '../api';
import type { FollowUpEvidence } from '../types';
import { STATUS_MAP, APPEAL_STATUS_MAP, ROLE_MAP } from '../types';
import { useAuth } from '../store/auth';
import dayjs from 'dayjs';

export default function FollowUpDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [detail, setDetail] = useState<FollowUpDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showActionModal, setShowActionModal] = useState(false);
  const [actionType, setActionType] = useState('');
  const [remark, setRemark] = useState('');
  const [followUpResult, setFollowUpResult] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [evidenceReason, setEvidenceReason] = useState('');
  const [overdueReason, setOverdueReason] = useState('');
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [showEvidenceModal, setShowEvidenceModal] = useState(false);
  const [evidenceType, setEvidenceType] = useState('call_recording');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [evidenceDescription, setEvidenceDescription] = useState('');
  const [activeTab, setActiveTab] = useState('basic');

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await followUpApi.getDetail(id);
      setDetail(data);
    } catch (err) {
      console.error('Failed to load detail', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const handleAction = async () => {
    if (!id || !detail || !user) return;

    try {
      let status = '';

      if (actionType === 'accept') {
        status = 'accepted';
      } else if (actionType === 'complete') {
        status = 'completed';
      } else if (actionType === 'return') {
        status = 'returned';
      } else if (actionType === 'mark_evidence_missing') {
        status = 'evidence_missing';
      } else if (actionType === 'mark_overdue') {
        status = 'overdue';
      } else if (actionType === 'submit_doctor') {
        status = 'accepted';
      } else if (actionType === 'submit_director') {
        status = 'reviewing';
      }

      await followUpApi.updateStatus(id, {
        status,
        handler: '',
        handler_name: '',
        remark,
        follow_up_result: followUpResult,
        reject_reason: rejectReason,
        evidence_reason: evidenceReason,
        overdue_reason: overdueReason,
        operator: user.id,
        operator_name: user.name,
        operator_role: user.role,
        version: detail.record.version,
      });

      setShowActionModal(false);
      setActionType('');
      setRemark('');
      setFollowUpResult('');
      setRejectReason('');
      setEvidenceReason('');
      setOverdueReason('');
      loadDetail();
    } catch (err: any) {
      if (err.response?.status === 409) {
        alert(err.response.data.error || '并发冲突，请刷新后重试');
        loadDetail();
      } else {
        console.error('Action failed', err);
        alert('操作失败');
      }
    }
  };

  const handleCreateAppeal = async () => {
    if (!id || !detail || !user) return;

    try {
      await appealApi.create({
        follow_up_id: id,
        patient_name: detail.record.patient_name,
        appeal_reason: appealReason,
        submitter: user.id,
        submitter_name: user.name,
      });

      setShowAppealModal(false);
      setAppealReason('');
      loadDetail();
      alert('申诉提交成功');
    } catch (err) {
      console.error('Failed to create appeal', err);
      alert('申诉提交失败');
    }
  };

  const handleUploadEvidence = async () => {
    if (!id || !user) return;

    try {
      await evidenceApi.upload({
        follow_up_id: id,
        evidence_type: evidenceType,
        evidence_url: evidenceUrl,
        description: evidenceDescription,
        uploaded_by: user.id,
        uploaded_by_name: user.name,
      });

      setShowEvidenceModal(false);
      setEvidenceType('call_recording');
      setEvidenceUrl('');
      setEvidenceDescription('');
      loadDetail();
      alert('证据上传成功');
    } catch (err) {
      console.error('Failed to upload evidence', err);
      alert('证据上传失败');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="text-center py-12 text-gray-500">
        记录不存在
        <div className="mt-4">
          <button
            onClick={() => navigate('/followup')}
            className="text-blue-600 hover:text-blue-800"
          >
            返回列表
          </button>
        </div>
      </div>
    );
  }

  const { record, appointment, triage, evidences, audit_logs, appeal } = detail;

  const canAccept =
    user?.role === 'general_doctor' &&
    ['pending', 'evidence_missing', 'returned', 'overdue'].includes(record.status);
  const canSubmitToDirector =
    user?.role === 'general_doctor' && record.status === 'accepted';
  const canComplete =
    user?.role === 'medical_director' &&
    ['reviewing', 'overdue'].includes(record.status);
  const canReturn =
    (user?.role === 'general_doctor' &&
      ['pending', 'accepted'].includes(record.status)) ||
    (user?.role === 'medical_director' && record.status === 'reviewing');
  const canMarkEvidenceMissing =
    user?.role === 'general_doctor' &&
    ['pending', 'accepted'].includes(record.status);
  const canSubmitToDoctor =
    user?.role === 'guide_nurse' &&
    ['evidence_missing', 'returned'].includes(record.status);
  const canMarkOverdue =
    user?.role === 'general_doctor' &&
    ['pending', 'accepted'].includes(record.status);
  const canCreateAppeal =
    user?.role === 'guide_nurse' &&
    ['returned', 'evidence_missing'].includes(record.status) &&
    (!appeal || appeal.status === 'rejected');

  const evidenceTypeMap: Record<string, string> = {
    call_recording: '通话录音',
    laboratory_report: '化验报告',
    image_report: '影像报告',
    visit_record: '就诊记录',
    other: '其他',
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/followup')}
            className="text-gray-600 hover:text-gray-800"
          >
            ← 返回列表
          </button>
          <h2 className="text-2xl font-bold text-gray-900">随访记录详情</h2>
          <div className="flex items-center space-x-2">
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                STATUS_MAP[record.status]?.color ||
                'bg-gray-100 text-gray-800'
              }`}
            >
              {STATUS_MAP[record.status]?.label || record.status}
            </span>
            {record.evidence_missing && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                缺证据
              </span>
            )}
            {record.is_overdue && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                已逾期
              </span>
            )}
          </div>
        </div>
        <div className="flex space-x-3">
          {user?.role === 'guide_nurse' && (
            <button
              onClick={() => setShowEvidenceModal(true)}
              className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700"
            >
              上传证据
            </button>
          )}
          {canCreateAppeal && (
            <button
              onClick={() => setShowAppealModal(true)}
              className="px-4 py-2 bg-orange-600 text-white rounded-md text-sm hover:bg-orange-700"
            >
              异常申诉
            </button>
          )}
          {(canAccept ||
            canSubmitToDirector ||
            canComplete ||
            canReturn ||
            canMarkEvidenceMissing ||
            canSubmitToDoctor ||
            canMarkOverdue) && (
            <button
              onClick={() => setShowActionModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
            >
              办理操作
            </button>
          )}
        </div>
      </div>

      {record.overdue_reason && (
        <div className={record.status === 'overdue' ? "bg-red-50 border border-red-200 rounded-lg p-4" : "bg-red-50 border border-red-100 rounded-lg p-4"}>
          <div className="flex">
            <div className="flex-shrink-0">
              <span className="text-red-500">
                {record.status === 'overdue' ? "[!]" : "[H]"}
              </span>
            </div>
            <div className="ml-3">
              <h3 className={record.status === 'overdue' ? "text-sm font-medium text-red-800" : "text-sm font-medium text-red-700"}>
                {record.status === 'overdue' ? "逾期原因（待处理）" : "历史逾期追溯记录"}
              </h3>
              <p className={record.status === 'overdue' ? "text-sm mt-0.5 text-red-700" : "text-sm mt-0.5 text-red-600"}>
                {record.overdue_reason}
              </p>
              {record.status === 'overdue' && (
                <p className="text-sm mt-0.5 text-red-600">
                  请尽快联系患者完成随访或标记为已接单处理。
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {record.evidence_reason && (
        <div className={record.status === 'evidence_missing' ? "bg-red-50 border border-red-200 rounded-lg p-4" : "bg-amber-50 border border-amber-200 rounded-lg p-4"}>
          <div className="flex">
            <div className="flex-shrink-0">
              <span className={record.status === 'evidence_missing' ? "text-red-500" : "text-amber-500"}>
                {record.status === 'evidence_missing' ? "⚠️" : "📋"}
              </span>
            </div>
            <div className="ml-3">
              <h3 className={record.status === 'evidence_missing' ? "text-sm font-medium text-red-800" : "text-sm font-medium text-amber-800"}>
                {record.status === 'evidence_missing' ? "随访回访证据缺失（待补充）" : "历史缺料追溯记录"}
              </h3>
              <p className={record.status === 'evidence_missing' ? "text-sm mt-0.5 text-red-700" : "text-sm mt-0.5 text-amber-700"}>
                {record.evidence_reason}
              </p>
              {record.status === 'evidence_missing' && (
                <p className="text-sm mt-0.5 text-red-600">
                  请补充相关证据材料后再提交处理。
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {record.reject_reason && (
        <div className={record.status === 'returned' ? "bg-orange-50 border border-orange-200 rounded-lg p-4" : "bg-orange-50 border border-orange-100 rounded-lg p-4"}>
          <div className="flex">
            <div className="flex-shrink-0">
              <span className="text-orange-500">
                {record.status === 'returned' ? "🔙" : "📌"}
              </span>
            </div>
            <div className="ml-3">
              <h3 className={record.status === 'returned' ? "text-sm font-medium text-orange-800" : "text-sm font-medium text-orange-700"}>
                {record.status === 'returned' ? "退回原因（待补充）" : "历史退回追溯记录"}
              </h3>
              <p className={record.status === 'returned' ? "text-sm mt-0.5 text-orange-700" : "text-sm mt-0.5 text-orange-600"}>
                {record.reject_reason}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6" aria-label="Tabs">
            {[
              { id: 'basic', label: '基本信息' },
              { id: 'appointment', label: '预约登记' },
              { id: 'triage', label: '就诊分诊' },
              { id: 'evidence', label: '随访证据' },
              { id: 'appeal', label: '申诉记录' },
              { id: 'audit', label: '操作日志' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6">
          {activeTab === 'basic' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  患者信息
                </h3>
                <div className="space-y-3">
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-24">姓名：</span>
                    <span className="text-sm text-gray-900">
                      {record.patient_name}
                    </span>
                  </div>
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-24">
                      身份证号：
                    </span>
                    <span className="text-sm text-gray-900">
                      {record.patient_id_card}
                    </span>
                  </div>
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-24">
                      联系电话：
                    </span>
                    <span className="text-sm text-gray-900">
                      {record.patient_phone}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  就诊信息
                </h3>
                <div className="space-y-3">
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-24">
                      就诊日期：
                    </span>
                    <span className="text-sm text-gray-900">
                      {dayjs(record.visit_date).format('YYYY-MM-DD')}
                    </span>
                  </div>
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-24">科室：</span>
                    <span className="text-sm text-gray-900">
                      {record.department}
                    </span>
                  </div>
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-24">
                      主治医生：
                    </span>
                    <span className="text-sm text-gray-900">
                      {record.doctor_name}
                    </span>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  诊断信息
                </h3>
                <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                  <div>
                    <span className="text-sm text-gray-500">诊断：</span>
                    <span className="text-sm text-gray-900">
                      {record.diagnosis}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm text-gray-500">处方：</span>
                    <span className="text-sm text-gray-900">
                      {record.prescription}
                    </span>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  随访信息
                </h3>
                <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                  <div className="flex">
                    <span className="text-sm text-gray-500 w-32">
                      预期随访日期：
                    </span>
                    <span className="text-sm text-gray-900">
                      {dayjs(record.expected_follow_up_date).format(
                        'YYYY-MM-DD'
                      )}
                    </span>
                  </div>
                  {record.actual_follow_up_date && (
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-32">
                        实际随访日期：
                      </span>
                      <span className="text-sm text-gray-900">
                        {dayjs(record.actual_follow_up_date).format(
                          'YYYY-MM-DD HH:mm'
                        )}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-sm text-gray-500">随访内容：</span>
                    <p className="text-sm text-gray-900 mt-1">
                      {record.follow_up_content}
                    </p>
                  </div>
                  {record.follow_up_result && (
                    <div>
                      <span className="text-sm text-gray-500">随访结果：</span>
                      <p className="text-sm text-gray-900 mt-1">
                        {record.follow_up_result}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="md:col-span-2">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  流程信息
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500">创建人</div>
                    <div className="text-sm font-medium text-gray-900 mt-1">
                      {record.created_by_name}
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500">当前处理人</div>
                    <div className="text-sm font-medium text-gray-900 mt-1">
                      {record.current_handler_name}
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500">版本</div>
                    <div className="text-sm font-medium text-gray-900 mt-1">
                      v{record.version}
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="text-sm text-gray-500">更新时间</div>
                    <div className="text-sm font-medium text-gray-900 mt-1">
                      {dayjs(record.updated_at).format('YYYY-MM-DD HH:mm')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'appointment' && (
            <div>
              {appointment && appointment.id ? (
                <div className="bg-gray-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    预约登记信息
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-24">
                        预约日期：
                      </span>
                      <span className="text-sm text-gray-900">
                        {dayjs(appointment.appointment_date).format(
                          'YYYY-MM-DD HH:mm'
                        )}
                      </span>
                    </div>
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-24">科室：</span>
                      <span className="text-sm text-gray-900">
                        {appointment.department}
                      </span>
                    </div>
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-24">
                        状态：
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          appointment.status === 'confirmed'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {appointment.status === 'confirmed' ? '已确认' : '待确认'}
                      </span>
                    </div>
                    <div className="md:col-span-2">
                      <span className="text-sm text-gray-500">备注：</span>
                      <span className="text-sm text-gray-900">
                        {appointment.remark}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  暂无预约登记信息
                </div>
              )}
            </div>
          )}

          {activeTab === 'triage' && (
            <div>
              {triage && triage.id ? (
                <div className="bg-gray-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    就诊分诊信息
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-24">
                        分诊时间：
                      </span>
                      <span className="text-sm text-gray-900">
                        {dayjs(triage.triage_time).format('YYYY-MM-DD HH:mm')}
                      </span>
                    </div>
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-24">
                        接诊医生：
                      </span>
                      <span className="text-sm text-gray-900">
                        {triage.doctor_name}
                      </span>
                    </div>
                    <div className="flex">
                      <span className="text-sm text-gray-500 w-24">科室：</span>
                      <span className="text-sm text-gray-900">
                        {triage.department}
                      </span>
                    </div>
                    <div className="md:col-span-2">
                      <span className="text-sm text-gray-500">生命体征：</span>
                      <span className="text-sm text-gray-900">
                        {triage.vital_signs}
                      </span>
                    </div>
                    <div className="md:col-span-2">
                      <span className="text-sm text-gray-500">主诉症状：</span>
                      <span className="text-sm text-gray-900">
                        {triage.symptoms}
                      </span>
                    </div>
                    <div className="md:col-span-2">
                      <span className="text-sm text-gray-500">备注：</span>
                      <span className="text-sm text-gray-900">
                        {triage.remark}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  暂无就诊分诊信息
                </div>
              )}
            </div>
          )}

          {activeTab === 'evidence' && (
            <div>
              {evidences.length > 0 ? (
                <div className="space-y-4">
                  {evidences.map((ev: FollowUpEvidence) => (
                    <div
                      key={ev.id}
                      className="bg-gray-50 rounded-lg p-4 flex items-start justify-between"
                    >
                      <div className="flex-1">
                        <div className="flex items-center space-x-3">
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {evidenceTypeMap[ev.evidence_type] ||
                              ev.evidence_type}
                          </span>
                          <span className="text-sm text-gray-500">
                            上传人：{ev.uploaded_by_name}
                          </span>
                          <span className="text-sm text-gray-500">
                            {dayjs(ev.created_at).format('YYYY-MM-DD HH:mm')}
                          </span>
                        </div>
                        <p className="text-sm text-gray-900 mt-2">
                          {ev.description}
                        </p>
                        {ev.evidence_url && (
                          <a
                            href={ev.evidence_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-blue-600 hover:text-blue-800 mt-2 inline-block"
                          >
                            查看证据
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  暂无随访证据
                </div>
              )}
            </div>
          )}

          {activeTab === 'appeal' && (
            <div>
              {appeal && appeal.id ? (
                <div className="bg-gray-50 rounded-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">
                      申诉记录
                    </h3>
                    <Link
                      to={`/appeal/${appeal.id}`}
                      className="text-sm text-blue-600 hover:text-blue-800"
                    >
                      查看申诉详情
                    </Link>
                  </div>
                  <div className="space-y-4">
                    <div className="flex items-center space-x-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          APPEAL_STATUS_MAP[appeal.status]?.color ||
                          'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {APPEAL_STATUS_MAP[appeal.status]?.label ||
                          appeal.status}
                      </span>
                      <span className="text-sm text-gray-500">
                        提交人：{appeal.submitter_name}
                      </span>
                      <span className="text-sm text-gray-500">
                        {appeal.resubmit_count > 0
                          ? `已补正 ${appeal.resubmit_count} 次`
                          : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-sm text-gray-500">申诉原因：</span>
                      <p className="text-sm text-gray-900 mt-1">
                        {appeal.appeal_reason}
                      </p>
                    </div>
                    {appeal.reject_reason && (
                      <div>
                        <span className="text-sm text-red-500">
                          驳回原因：
                        </span>
                        <p className="text-sm text-red-700 mt-1">
                          {appeal.reject_reason}
                        </p>
                      </div>
                    )}
                    {appeal.supplement_content && (
                      <div>
                        <span className="text-sm text-gray-500">
                          补正内容：
                        </span>
                        <p className="text-sm text-gray-900 mt-1">
                          {appeal.supplement_content}
                        </p>
                      </div>
                    )}
                    {appeal.handler_name && (
                      <div className="text-sm text-gray-500">
                        处理人：{appeal.handler_name}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  暂无申诉记录
                </div>
              )}
            </div>
          )}

          {activeTab === 'audit' && (
            <div>
              {audit_logs.length > 0 ? (
                <div className="space-y-4">
                  {audit_logs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-gray-50 rounded-lg p-4"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <span className="text-sm font-medium text-gray-900">
                            {log.operator_name}
                          </span>
                          <span className="text-sm text-gray-500">
                            {log.action === 'create'
                              ? '创建记录'
                              : log.action === 'accept'
                              ? '接单'
                              : log.action === 'status_update'
                              ? '更新状态'
                              : log.action === 'batch_update'
                              ? '批量更新'
                              : log.action === 'submit_for_review'
                              ? '提交主任验收'
                              : log.action === 'appeal_submit'
                              ? '提交申诉'
                              : log.action === 'appeal_process'
                              ? '处理申诉'
                              : log.action === 'appeal_approved'
                              ? '申诉通过'
                              : log.action === 'appeal_rejected'
                              ? '申诉驳回'
                              : log.action}
                          </span>
                          {log.old_status && (
                            <span className="text-sm text-gray-500">
                              {STATUS_MAP[log.old_status]?.label ||
                                log.old_status}{' '}
                              →{' '}
                              {STATUS_MAP[log.new_status!]?.label ||
                                log.new_status}
                            </span>
                          )}
                        </div>
                        <span className="text-sm text-gray-500">
                          {dayjs(log.created_at).format('YYYY-MM-DD HH:mm:ss')}
                        </span>
                      </div>
                      {log.remark && (
                        <p className="text-sm text-gray-600 mt-2">
                          {log.remark}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  暂无操作日志
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showActionModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              办理操作
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  选择操作
                </label>
                <select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                >
                  <option value="">请选择操作</option>
                  {canAccept && (
                    <option value="accept">接单处理</option>
                  )}
                  {canSubmitToDoctor && (
                    <option value="submit_doctor">提交给医生处理</option>
                  )}
                  {canSubmitToDirector && (
                    <option value="submit_director">提交给主任验收</option>
                  )}
                  {canComplete && (
                    <option value="complete">验收通过</option>
                  )}
                  {canReturn && (
                    <option value="return">退回导诊</option>
                  )}
                  {canMarkEvidenceMissing && (
                    <option value="mark_evidence_missing">标记为缺证据</option>
                  )}
                  {canMarkOverdue && (
                    <option value="mark_overdue">标记为逾期</option>
                  )}
                </select>
              </div>

              {actionType === 'complete' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    随访结果
                  </label>
                  <textarea
                    value={followUpResult}
                    onChange={(e) => setFollowUpResult(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请输入随访结果"
                  />
                </div>
              )}

              {actionType === 'return' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    退回原因
                  </label>
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请输入退回原因"
                  />
                </div>
              )}

              {actionType === 'mark_evidence_missing' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    证据缺失说明
                  </label>
                  <textarea
                    value={evidenceReason}
                    onChange={(e) => setEvidenceReason(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请详细说明缺失的证据类型和原因"
                  />
                </div>
              )}

              {actionType === 'mark_overdue' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    逾期原因说明
                  </label>
                  <textarea
                    value={overdueReason}
                    onChange={(e) => setOverdueReason(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请详细说明逾期原因，如患者未到诊、无法联系等"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  备注
                </label>
                <textarea
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  rows={2}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                  placeholder="请输入备注信息（可选）"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowActionModal(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                取消
              </button>
              <button
                onClick={handleAction}
                disabled={!actionType}
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}

      {showAppealModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              提交异常申诉
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  申诉原因
                </label>
                <textarea
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  rows={4}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                  placeholder="请详细说明申诉原因"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowAppealModal(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                取消
              </button>
              <button
                onClick={handleCreateAppeal}
                disabled={!appealReason}
                className="px-4 py-2 bg-orange-600 text-white rounded-md text-sm hover:bg-orange-700 disabled:opacity-50"
              >
                提交申诉
              </button>
            </div>
          </div>
        </div>
      )}

      {showEvidenceModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              上传随访证据
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  证据类型
                </label>
                <select
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                >
                  <option value="call_recording">通话录音</option>
                  <option value="laboratory_report">化验报告</option>
                  <option value="image_report">影像报告</option>
                  <option value="visit_record">就诊记录</option>
                  <option value="other">其他</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  证据链接
                </label>
                <input
                  type="text"
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                  placeholder="请输入证据文件访问链接"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  证据描述
                </label>
                <textarea
                  value={evidenceDescription}
                  onChange={(e) => setEvidenceDescription(e.target.value)}
                  rows={3}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                  placeholder="请简要描述证据内容"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowEvidenceModal(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                取消
              </button>
              <button
                onClick={handleUploadEvidence}
                disabled={!evidenceUrl || !evidenceDescription}
                className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 disabled:opacity-50"
              >
                上传
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Save, Send, CheckCircle, XCircle, Archive,
  AlertCircle, User, FileText, Hash, Calendar, Tag,
  RefreshCw
} from 'lucide-react';
import { complaintAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import PhaseSteps from '../components/PhaseSteps';
import AuditTimeline from '../components/AuditTimeline';

export default function ComplaintDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflictError, setConflictError] = useState(null);
  const [complaint, setComplaint] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [currentPhase, setCurrentPhase] = useState('analysis');
  const [formData, setFormData] = useState({});
  const [remark, setRemark] = useState('');
  const [showRemarkDialog, setShowRemarkDialog] = useState(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setConflictError(null);
      const [detailRes, logsRes] = await Promise.all([
        complaintAPI.getDetail(id),
        complaintAPI.getAuditLogs(id),
      ]);
      const data = detailRes.data.data || detailRes.data;
      const logs = logsRes.data.data || logsRes.data || [];
      setComplaint(data);
      setAuditLogs(logs);
      setCurrentPhase(data.phase || 'analysis');
      setFormData({
        complaintSource: data.complaintSource || '',
        problemDescription: data.problemDescription || '',
        preliminaryAnalysis: data.preliminaryAnalysis || '',
        d1Team: data.d1Team || '',
        d2Problem: data.d2Problem || '',
        d3Containment: data.d3Containment || '',
        d4RootCause: data.d4RootCause || '',
        d5Corrective: data.d5Corrective || '',
        d6Verification: data.d6Verification || '',
        d7Prevention: data.d7Prevention || '',
        d8Closure: data.d8Closure || '',
        verificationCycle: data.verificationCycle || '',
        verificationResult: data.verificationResult || '',
        verificationConclusion: data.verificationConclusion || '',
        version: data.version || 1,
      });
    } catch (error) {
      console.error('加载详情失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const handleFormChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setConflictError(null);
      const updateData = {
        ...formData,
        version: complaint.version,
      };
      const response = await complaintAPI.update(id, updateData);
      setComplaint(response.data.data || response.data);
      alert('保存成功');
      fetchData();
    } catch (error) {
      if (error.response?.data?.error?.includes('状态冲突')) {
        setConflictError('数据已被其他用户修改，请刷新页面后重试');
      } else {
        alert('保存失败: ' + (error.response?.data?.error || error.message));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (actionType) => {
    try {
      setSaving(true);
      setConflictError(null);
      let response;
      switch (actionType) {
        case 'submit':
          response = await complaintAPI.submit(id);
          break;
        case 'approve':
          response = await complaintAPI.approve(id, remark);
          break;
        case 'reject':
          response = await complaintAPI.reject(id, remark);
          break;
        case 'archive':
          response = await complaintAPI.archive(id, remark);
          break;
      }
      setComplaint(response.data.data || response.data);
      fetchData();
      setShowRemarkDialog(null);
      setRemark('');
      alert('操作成功');
    } catch (error) {
      if (error.response?.data?.error?.includes('状态冲突')) {
        setConflictError('数据已被其他用户修改，请刷新页面后重试');
      } else {
        alert('操作失败: ' + (error.response?.data?.error || error.message));
      }
    } finally {
      setSaving(false);
    }
  };

  const canEdit = () => {
    if (!user || !complaint) return false;
    if (complaint.status === 'completed') return false;
    if (user.role === 'registrar' && complaint.status === 'pending_correction') return true;
    if (user.role === 'material' && complaint.currentHandler === user.name) return true;
    if (user.role === 'quality' && complaint.currentHandler === user.name) return true;
    if (user.role === 'production' && complaint.currentHandler === user.name) return true;
    if (user.role === 'supervisor' && complaint.status === 'under_review') return true;
    if (user.role === 'manager' && complaint.status === 'pending_archive') return true;
    return false;
  };

  const showActionButtons = () => {
    if (!user || !complaint) return {};
    const buttons = {};
    if (user.role === 'registrar') {
      if (complaint.status === 'pending_correction') {
        buttons.submit = { label: '提交审核', icon: Send, className: 'btn-primary' };
      }
    }
    if (user.role === 'supervisor') {
      if (complaint.status === 'under_review') {
        buttons.approve = { label: '审核通过', icon: CheckCircle, className: 'btn-success' };
        buttons.reject = { label: '退回补正', icon: XCircle, className: 'btn-danger' };
      }
    }
    if (user.role === 'manager') {
      if (complaint.status === 'pending_archive') {
        buttons.archive = { label: '归档办结', icon: Archive, className: 'btn-primary' };
      }
      if (complaint.status === 'pending_archive') {
        buttons.reject = { label: '退回补正', icon: XCircle, className: 'btn-danger' };
      }
    }
    return buttons;
  };

  const isFormDisabled = !canEdit() || saving;
  const actionButtons = showActionButtons();

  const getCompletedPhases = () => {
    const phases = [];
    if (complaint?.phase === '8d_correction' || complaint?.phase === 'recurrence_verification') {
      phases.push('analysis');
    }
    if (complaint?.phase === 'recurrence_verification') {
      phases.push('8d_correction');
    }
    if (complaint?.status === 'completed') {
      phases.push('analysis', '8d_correction', 'recurrence_verification');
    }
    return phases;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('zh-CN');
  };

  const renderPhaseForm = () => {
    switch (currentPhase) {
      case 'analysis':
        return (
          <div className="space-y-6 animate-fadeIn">
            <h3 className="text-lg font-semibold text-gray-800 border-b pb-2 flex items-center gap-2">
              <FileText size={20} className="text-primary-600" />
              客诉分析
            </h3>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="label">客诉来源 <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.complaintSource || ''}
                  onChange={(e) => handleFormChange('complaintSource', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="如：客户A-华为终端"
                />
              </div>
              <div>
                <label className="label">问题描述 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={4}
                  value={formData.problemDescription || ''}
                  onChange={(e) => handleFormChange('problemDescription', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="请详细描述客诉问题..."
                />
              </div>
              <div>
                <label className="label">初步分析 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={4}
                  value={formData.preliminaryAnalysis || ''}
                  onChange={(e) => handleFormChange('preliminaryAnalysis', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="请分析问题的初步原因..."
                />
              </div>
            </div>
          </div>
        );

      case '8d_correction':
        return (
          <div className="space-y-6 animate-fadeIn">
            <h3 className="text-lg font-semibold text-gray-800 border-b pb-2 flex items-center gap-2">
              <FileText size={20} className="text-primary-600" />
              8D整改报告 (D1-D8)
            </h3>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="label">D1 - 团队组成 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d1Team || ''}
                  onChange={(e) => handleFormChange('d1Team', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述团队成员及分工..."
                />
              </div>
              <div>
                <label className="label">D2 - 问题描述 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d2Problem || ''}
                  onChange={(e) => handleFormChange('d2Problem', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="详细描述问题..."
                />
              </div>
              <div>
                <label className="label">D3 - 围堵措施 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d3Containment || ''}
                  onChange={(e) => handleFormChange('d3Containment', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述临时遏制措施..."
                />
              </div>
              <div>
                <label className="label">D4 - 根本原因 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d4RootCause || ''}
                  onChange={(e) => handleFormChange('d4RootCause', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述根本原因及验证方法..."
                />
              </div>
              <div>
                <label className="label">D5 - 纠正措施 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d5Corrective || ''}
                  onChange={(e) => handleFormChange('d5Corrective', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述永久纠正措施..."
                />
              </div>
              <div>
                <label className="label">D6 - 效果验证</label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d6Verification || ''}
                  onChange={(e) => handleFormChange('d6Verification', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述实施过程及验证结果..."
                />
              </div>
              <div>
                <label className="label">D7 - 预防措施</label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d7Prevention || ''}
                  onChange={(e) => handleFormChange('d7Prevention', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述预防措施..."
                />
              </div>
              <div>
                <label className="label">D8 - 闭环确认</label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={formData.d8Closure || ''}
                  onChange={(e) => handleFormChange('d8Closure', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述团队贡献及认可..."
                />
              </div>
            </div>
          </div>
        );

      case 'recurrence_verification':
        return (
          <div className="space-y-6 animate-fadeIn">
            <h3 className="text-lg font-semibold text-gray-800 border-b pb-2 flex items-center gap-2">
              <CheckCircle size={20} className="text-primary-600" />
              复发验证
            </h3>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="label">验证周期 <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.verificationCycle || ''}
                  onChange={(e) => handleFormChange('verificationCycle', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="如：3个月、连续10批次"
                />
              </div>
              <div>
                <label className="label">验证结果 <span className="text-red-500">*</span></label>
                <textarea
                  className="textarea-field"
                  rows={4}
                  value={formData.verificationResult || ''}
                  onChange={(e) => handleFormChange('verificationResult', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述整改效果的验证结果..."
                />
              </div>
              <div>
                <label className="label">验证结论</label>
                <textarea
                  className="textarea-field"
                  rows={3}
                  value={formData.verificationConclusion || ''}
                  onChange={(e) => handleFormChange('verificationConclusion', e.target.value)}
                  disabled={isFormDisabled}
                  placeholder="描述问题闭环的条件和标准..."
                />
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-10 h-10 border-3 border-primary-600 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-gray-500">加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/complaints')}
              className="btn-secondary flex items-center gap-2"
            >
              <ArrowLeft size={18} />
              返回列表
            </button>
            <h1 className="text-2xl font-bold text-gray-800">
              客诉整改单详情
            </h1>
          </div>
          {complaint && (
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-500 flex items-center gap-1">
                <Hash size={14} />
                版本 v{complaint.version || 1}
              </span>
              <StatusBadge status={complaint.status} />
            </div>
          )}
        </div>

        {conflictError && (
          <div className="card p-4 mb-6 bg-red-50 border-red-200 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-700">
                <AlertCircle size={20} />
                <span>{conflictError}</span>
              </div>
              <button
                onClick={fetchData}
                className="btn-danger text-sm flex items-center gap-1"
              >
                <RefreshCw size={14} />
                刷新数据
              </button>
            </div>
          </div>
        )}

        {complaint && (
          <div className="card p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wider">客诉编号</label>
                <p className="font-medium text-gray-800 flex items-center gap-1 font-mono">
                  <Hash size={14} className="text-primary-600" />
                  {complaint.complaintNo || complaint.id}
                </p>
              </div>
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wider">产品型号</label>
                <p className="font-medium text-gray-800 flex items-center gap-1">
                  <Tag size={14} className="text-primary-600" />
                  {complaint.productModel || '-'}
                </p>
              </div>
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wider">处理人</label>
                <p className="font-medium text-gray-800 flex items-center gap-1">
                  <User size={14} className="text-primary-600" />
                  {complaint.currentHandler || '-'}
                </p>
              </div>
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wider">到期日</label>
                <p className={`font-medium flex items-center gap-1 ${complaint.isOverdue ? 'text-red-600' : 'text-gray-800'}`}>
                  <Calendar size={14} className="text-primary-600" />
                  {formatDate(complaint.dueDate)}
                  {complaint.isOverdue && <span className="text-xs text-red-500 ml-1">(逾期)</span>}
                </p>
              </div>
            </div>
            {complaint.batchNo && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wider">批次号</label>
                    <p className="font-medium text-gray-800">{complaint.batchNo}</p>
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wider">来源类型</label>
                    <p className="font-medium text-gray-800">{complaint.sourceType || '-'}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="card p-6 mb-6">
          <PhaseSteps
            currentPhase={currentPhase}
            completedPhases={getCompletedPhases()}
            onPhaseChange={setCurrentPhase}
            disabled={false}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div className="card p-6">
              {renderPhaseForm()}

              <div className="flex justify-end items-center mt-8 pt-6 border-t border-gray-200">
                <button
                  onClick={handleSave}
                  disabled={isFormDisabled}
                  className="btn-primary flex items-center gap-2"
                >
                  {saving ? (
                    <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                  ) : (
                    <Save size={16} />
                  )}
                  保存
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <Send size={20} className="text-primary-600" />
                操作面板
              </h3>

              {Object.keys(actionButtons).length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-4">
                  当前状态无可用操作
                </p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(actionButtons).map(([key, btn]) => (
                    <button
                      key={key}
                      onClick={() => {
                        if (key === 'approve' || key === 'reject' || key === 'archive') {
                          setShowRemarkDialog(key);
                        } else {
                          handleAction(key);
                        }
                      }}
                      disabled={saving}
                      className={`w-full ${btn.className} flex items-center justify-center gap-2`}
                    >
                      <btn.icon size={16} />
                      {btn.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <FileText size={20} className="text-primary-600" />
                审计轨迹
              </h3>
              <div className="max-h-96 overflow-y-auto">
                <AuditTimeline logs={auditLogs} loading={loading} />
              </div>
            </div>
          </div>
        </div>

        {showRemarkDialog && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4 animate-fadeIn">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                {showRemarkDialog === 'approve' && '审核通过'}
                {showRemarkDialog === 'reject' && '退回补正'}
                {showRemarkDialog === 'archive' && '归档办结'}
              </h3>
              <div className="mb-4">
                <label className="label">备注</label>
                <textarea
                  className="textarea-field"
                  rows={3}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="请输入备注信息..."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowRemarkDialog(null)}
                  className="btn-secondary"
                >
                  取消
                </button>
                <button
                  onClick={() => handleAction(showRemarkDialog)}
                  disabled={saving}
                  className={`${
                    showRemarkDialog === 'approve' ? 'btn-success' :
                    showRemarkDialog === 'reject' ? 'btn-danger' : 'btn-primary'
                  } flex items-center gap-2`}
                >
                  {saving ? (
                    <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                  ) : null}
                  确认
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

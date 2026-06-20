import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { appealApi } from '../api';
import type { Appeal } from '../types';
import { APPEAL_STATUS_MAP, STATUS_MAP, ROLE_MAP } from '../types';
import { useAuth } from '../store/auth';
import dayjs from 'dayjs';

export default function AppealDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [detail, setDetail] = useState<{
    appeal: Appeal;
    followUp: any;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [processAction, setProcessAction] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [supplementContent, setSupplementContent] = useState('');
  const [remark, setRemark] = useState('');

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await appealApi.getDetail(id);
      setDetail(data);
    } catch (err) {
      console.error('Failed to load appeal detail', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const handleProcess = async () => {
    if (!id || !detail || !user) return;

    try {
      let status = '';
      if (processAction === 'accept') {
        status = 'accepted';
      } else if (processAction === 'reject') {
        status = 'rejected';
      } else if (processAction === 'approve') {
        status = 'approved';
      } else if (processAction === 'resubmit') {
        status = 'resubmitted';
      }

      await appealApi.process(id, {
        status,
        handler: user.id,
        handler_name: user.name,
        reject_reason: rejectReason,
        supplement_content: supplementContent,
        operator: user.id,
        operator_name: user.name,
      });

      setShowProcessModal(false);
      setProcessAction('');
      setRejectReason('');
      setSupplementContent('');
      setRemark('');
      loadDetail();
    } catch (err) {
      console.error('Process failed', err);
      alert('操作失败');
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
        申诉记录不存在
        <div className="mt-4">
          <button
            onClick={() => navigate('/appeal')}
            className="text-blue-600 hover:text-blue-800"
          >
            返回列表
          </button>
        </div>
      </div>
    );
  }

  const { appeal, followUp } = detail;

  const canAccept =
    user?.role === 'medical_director' && appeal.status === 'submitted';
  const canReject =
    user?.role === 'medical_director' &&
    ['submitted', 'accepted', 'resubmitted'].includes(appeal.status);
  const canApprove =
    user?.role === 'medical_director' &&
    ['accepted', 'resubmitted'].includes(appeal.status);
  const canResubmit =
    user?.role === 'guide_nurse' && appeal.status === 'rejected';

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/appeal')}
            className="text-gray-600 hover:text-gray-800"
          >
            ← 返回列表
          </button>
          <h2 className="text-2xl font-bold text-gray-900">申诉详情</h2>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
              APPEAL_STATUS_MAP[appeal.status]?.color ||
              'bg-gray-100 text-gray-800'
            }`}
          >
            {APPEAL_STATUS_MAP[appeal.status]?.label || appeal.status}
          </span>
        </div>
        {(canAccept || canReject || canApprove || canResubmit) && (
          <button
            onClick={() => setShowProcessModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
          >
            处理申诉
          </button>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          申诉基本信息
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="flex">
              <span className="text-sm text-gray-500 w-24">患者姓名：</span>
              <span className="text-sm text-gray-900">
                {appeal.patient_name}
              </span>
            </div>
            <div className="flex">
              <span className="text-sm text-gray-500 w-24">提交人：</span>
              <span className="text-sm text-gray-900">
                {appeal.submitter_name}
              </span>
            </div>
            <div className="flex">
              <span className="text-sm text-gray-500 w-24">提交时间：</span>
              <span className="text-sm text-gray-900">
                {dayjs(appeal.created_at).format('YYYY-MM-DD HH:mm')}
              </span>
            </div>
            <div className="flex">
              <span className="text-sm text-gray-500 w-24">更新时间：</span>
              <span className="text-sm text-gray-900">
                {dayjs(appeal.updated_at).format('YYYY-MM-DD HH:mm')}
              </span>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex">
              <span className="text-sm text-gray-500 w-24">处理人：</span>
              <span className="text-sm text-gray-900">
                {appeal.handler_name || '-'}
              </span>
            </div>
            <div className="flex">
              <span className="text-sm text-gray-500 w-24">补正次数：</span>
              <span className="text-sm text-gray-900">
                {appeal.resubmit_count} 次
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-gray-200">
          <div>
            <span className="text-sm font-medium text-gray-700">
              申诉原因
            </span>
            <p className="mt-2 text-sm text-gray-900 bg-gray-50 rounded-lg p-4">
              {appeal.appeal_reason}
            </p>
          </div>
        </div>

        {appeal.reject_reason && (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <div>
              <span className="text-sm font-medium text-red-700">
                驳回原因
              </span>
              <p className="mt-2 text-sm text-red-900 bg-red-50 rounded-lg p-4">
                {appeal.reject_reason}
              </p>
            </div>
          </div>
        )}

        {appeal.supplement_content && (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <div>
              <span className="text-sm font-medium text-purple-700">
                补正内容
              </span>
              <p className="mt-2 text-sm text-purple-900 bg-purple-50 rounded-lg p-4">
                {appeal.supplement_content}
              </p>
            </div>
          </div>
        )}
      </div>

      {followUp && (
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              关联随访记录
            </h3>
            <Link
              to={`/followup/${followUp.id}`}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              查看随访详情
            </Link>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <span className="text-sm text-gray-500">患者：</span>
                <span className="text-sm text-gray-900">
                  {followUp.patient_name}
                </span>
              </div>
              <div>
                <span className="text-sm text-gray-500">诊断：</span>
                <span className="text-sm text-gray-900">
                  {followUp.diagnosis}
                </span>
              </div>
              <div>
                <span className="text-sm text-gray-500">当前状态：</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    STATUS_MAP[followUp.status]?.color ||
                    'bg-gray-100 text-gray-800'
                  }`}
                >
                  {STATUS_MAP[followUp.status]?.label || followUp.status}
                </span>
              </div>
            </div>
            <div className="mt-4">
              <span className="text-sm text-gray-500">随访内容：</span>
              <p className="mt-1 text-sm text-gray-900">
                {followUp.follow_up_content}
              </p>
            </div>
            {followUp.evidence_reason && (
              <div className="mt-4">
                <span className="text-sm text-red-500">证据缺失说明：</span>
                <p className="mt-1 text-sm text-red-700">
                  {followUp.evidence_reason}
                </p>
              </div>
            )}
            {followUp.reject_reason && (
              <div className="mt-4">
                <span className="text-sm text-orange-500">退回原因：</span>
                <p className="mt-1 text-sm text-orange-700">
                  {followUp.reject_reason}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          申诉处理流程
        </h3>
        <div className="space-y-4">
          <div className="flex items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-white ${
                ['submitted', 'accepted', 'rejected', 'resubmitted', 'approved'].includes(
                  appeal.status
                )
                  ? 'bg-blue-500'
                  : 'bg-gray-300'
              }`}
            >
              1
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-900">提交申诉</p>
              <p className="text-sm text-gray-500">
                {appeal.submitter_name} 于{' '}
                {dayjs(appeal.created_at).format('YYYY-MM-DD HH:mm')} 提交
              </p>
            </div>
          </div>

          <div className="w-0.5 h-8 bg-gray-200 ml-4"></div>

          <div className="flex items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-white ${
                ['accepted', 'rejected', 'resubmitted', 'approved'].includes(
                  appeal.status
                )
                  ? 'bg-blue-500'
                  : 'bg-gray-300'
              }`}
            >
              2
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-900">受理</p>
              <p className="text-sm text-gray-500">
                {appeal.status === 'submitted'
                  ? '等待医务科主任受理'
                  : appeal.handler_name
                  ? `${appeal.handler_name} 已受理`
                  : '等待受理'}
              </p>
            </div>
          </div>

          {appeal.status === 'rejected' && (
            <>
              <div className="w-0.5 h-8 bg-red-200 ml-4"></div>
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-white bg-red-500">
                  ✕
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-red-700">
                    驳回补正
                  </p>
                  <p className="text-sm text-red-500">
                    需要补充材料后再次提交
                  </p>
                </div>
              </div>
            </>
          )}

          {appeal.status === 'resubmitted' && (
            <>
              <div className="w-0.5 h-8 bg-purple-200 ml-4"></div>
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-white bg-purple-500">
                  ↻
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-purple-700">
                    再次提交
                  </p>
                  <p className="text-sm text-purple-500">
                    已补充材料，等待重新审核
                  </p>
                </div>
              </div>
            </>
          )}

          {appeal.status === 'approved' && (
            <>
              <div className="w-0.5 h-8 bg-green-200 ml-4"></div>
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-white bg-green-500">
                  ✓
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-green-700">
                    申诉通过
                  </p>
                  <p className="text-sm text-green-500">
                    随访记录状态已同步更新
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {showProcessModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              处理申诉
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  选择操作
                </label>
                <select
                  value={processAction}
                  onChange={(e) => setProcessAction(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                >
                  <option value="">请选择操作</option>
                  {canAccept && (
                    <option value="accept">受理申诉</option>
                  )}
                  {canReject && (
                    <option value="reject">驳回补正</option>
                  )}
                  {canApprove && (
                    <option value="approve">申诉通过</option>
                  )}
                  {canResubmit && (
                    <option value="resubmit">再次提交</option>
                  )}
                </select>
              </div>

              {processAction === 'reject' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    驳回原因
                  </label>
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请说明驳回原因和需要补正的内容"
                  />
                </div>
              )}

              {processAction === 'resubmit' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    补正内容
                  </label>
                  <textarea
                    value={supplementContent}
                    onChange={(e) => setSupplementContent(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请填写补充的材料和说明"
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
                onClick={() => setShowProcessModal(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                取消
              </button>
              <button
                onClick={handleProcess}
                disabled={!processAction}
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

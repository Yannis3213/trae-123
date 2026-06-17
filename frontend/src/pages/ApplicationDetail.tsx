import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, User, Phone, Calendar, Clock, Car, FileText,
  AlertTriangle, CheckCircle2, Plus, Send
} from 'lucide-react';
import { useApplicationStore } from '../store/applicationStore';
import { useAuthStore } from '../store/authStore';
import { StatusBadge } from '../components/StatusBadge';
import { EvidenceIcon } from '../components/EvidenceIcon';
import { EVIDENCE_TYPE_LABELS, STATUS_LABELS } from '../types';

export function ApplicationDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { fetchApplication, selectedApplication, loading, updateStatus, addAuditNote } = useApplicationStore();

  const [newNote, setNewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (id) {
      fetchApplication(id);
    }
  }, [id]);

  const app = selectedApplication;

  if (loading && !app) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-500">加载中...</p>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <p className="text-gray-500 mb-4">试驾申请不存在</p>
          <Link to="/dashboard" className="text-primary-600 hover:underline">
            返回工作台
          </Link>
        </div>
      </div>
    );
  }

  const handleUpdateStatus = async (targetStatus: string) => {
    if (!app) return;
    try {
      await updateStatus(app.id, {
        status: targetStatus,
        currentVersion: app.version,
        remark: `由${user?.name}在详情页操作`,
      });
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim() || !app || !user) return;
    setSubmitting(true);
    try {
      await addAuditNote(app.id, {
        applicationId: app.id,
        author: user.name,
        content: newNote.trim(),
      });
      setNewNote('');
    } catch (e: any) {
      alert(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const canReview = app.status === 'pending_review' && (user?.role === 'technician' || user?.role === 'manager');
  const canSync = app.status === 'review_passed' && user?.role === 'manager';

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-primary-900 text-white shadow-lg">
        <div className="px-6 py-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-primary-200 hover:text-white transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            返回工作台
          </button>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold">试驾申请详情</h1>
              <p className="text-primary-300 text-sm mt-1">ID: {app.id}</p>
            </div>
            <StatusBadge status={app.status} />
          </div>
        </div>
      </header>

      <main className="p-6 max-w-7xl mx-auto">
        {app.exceptionReason && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5" />
              <div>
                <h4 className="font-medium text-red-800">异常原因</h4>
                <p className="text-sm text-red-700 mt-1">{app.exceptionReason}</p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <User className="w-5 h-5 text-primary-600" />
                基本信息
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider">客户姓名</label>
                  <p className="font-medium text-gray-900">{app.customerName}</p>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider">联系电话</label>
                  <p className="font-medium text-gray-900">{app.phone}</p>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider">身份证号</label>
                  <p className="font-medium text-gray-900">{app.idCard}</p>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider">意向车型</label>
                  <p className="font-medium text-gray-900">{app.carModel}</p>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    试驾日期
                  </label>
                  <p className="font-medium text-gray-900">{app.testDriveDate}</p>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    试驾时间
                  </label>
                  <p className="font-medium text-gray-900">{app.testDriveTime}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-600" />
                证据附件
              </h2>
              {app.evidences.length === 0 ? (
                <p className="text-gray-400 text-sm py-4 text-center">暂无证据附件</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {app.evidences.map((e) => (
                    <div key={e.id} className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                      <div className="flex items-center gap-2 mb-2">
                        <EvidenceIcon type={e.type} />
                        <span className="text-xs font-medium text-gray-600">
                          {EVIDENCE_TYPE_LABELS[e.type]}
                        </span>
                      </div>
                      <p className="text-sm text-gray-900 font-medium truncate">{e.name}</p>
                      <p className="text-xs text-gray-400 mt-1">{e.uploadedAt}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-primary-600" />
                处理记录
              </h2>
              <div className="space-y-4">
                {app.processRecords.map((record, index) => (
                  <div key={record.id} className="relative pl-6">
                    {index < app.processRecords.length - 1 && (
                      <div className="absolute left-2.5 top-6 bottom-0 w-0.5 bg-gray-200" />
                    )}
                    <div className="absolute left-0 top-1.5 w-5 h-5 bg-primary-500 rounded-full border-2 border-white shadow" />
                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-gray-900">{record.action}</span>
                        <span className="text-xs text-gray-400">{record.createdAt}</span>
                      </div>
                      <div className="text-sm text-gray-600 mb-2">
                        操作人: {record.operator} ({record.operatorRole})
                      </div>
                      {record.fromStatus && record.toStatus && (
                        <div className="text-sm text-gray-500 flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs">
                            {STATUS_LABELS[record.fromStatus as any]}
                          </span>
                          <span>→</span>
                          <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs">
                            {STATUS_LABELS[record.toStatus as any]}
                          </span>
                        </div>
                      )}
                      {record.remark && (
                        <p className="text-sm text-gray-600 mt-2 bg-white p-2 rounded border border-gray-100">
                          备注: {record.remark}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Plus className="w-5 h-5 text-primary-600" />
                审计备注
              </h2>
              <div className="space-y-3 mb-4">
                {app.auditNotes.length === 0 ? (
                  <p className="text-gray-400 text-sm py-4 text-center">暂无审计备注</p>
                ) : (
                  app.auditNotes.map((note) => (
                    <div key={note.id} className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-blue-900">{note.author}</span>
                        <span className="text-xs text-blue-400">{note.createdAt}</span>
                      </div>
                      <p className="text-sm text-blue-800">{note.content}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="添加审计备注..."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  onKeyDown={(e) => e.key === 'Enter' && handleAddNote()}
                />
                <button
                  onClick={handleAddNote}
                  disabled={submitting || !newNote.trim()}
                  className="px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? '发送中' : '发送'}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="font-semibold text-gray-900 mb-4">状态流转</h2>
              <div className="space-y-2">
                <div className={`p-3 rounded-lg border ${
                  app.status === 'pending_review' ? 'bg-yellow-50 border-yellow-300' : 'bg-gray-50 border-gray-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">待审核</span>
                    {app.status === 'pending_review' && <span className="text-xs bg-yellow-500 text-white px-2 py-0.5 rounded">当前</span>}
                    {['review_passed', 'synced'].includes(app.status) && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                  </div>
                </div>
                <div className={`p-3 rounded-lg border ${
                  app.status === 'review_passed' ? 'bg-green-50 border-green-300' : 'bg-gray-50 border-gray-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">审核通过</span>
                    {app.status === 'review_passed' && <span className="text-xs bg-green-500 text-white px-2 py-0.5 rounded">当前</span>}
                    {app.status === 'synced' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                  </div>
                </div>
                <div className={`p-3 rounded-lg border ${
                  app.status === 'synced' ? 'bg-blue-50 border-blue-300' : 'bg-gray-50 border-gray-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">已同步</span>
                    {app.status === 'synced' && <span className="text-xs bg-blue-500 text-white px-2 py-0.5 rounded">当前</span>}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {canReview && (
                  <button
                    onClick={() => handleUpdateStatus('review_passed')}
                    disabled={loading}
                    className="w-full py-2.5 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    确认客户信息通过
                  </button>
                )}
                {canSync && (
                  <button
                    onClick={() => handleUpdateStatus('synced')}
                    disabled={loading}
                    className="w-full py-2.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    风险告知复核通过
                  </button>
                )}
              </div>
            </div>

            {app.exceptionReasons.length > 0 && (
              <div className="bg-white rounded-xl border border-red-200 shadow-sm p-6">
                <h2 className="font-semibold text-red-800 mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5" />
                  异常原因记录
                </h2>
                <div className="space-y-3">
                  {app.exceptionReasons.map((ex) => (
                    <div key={ex.id} className="p-3 bg-red-50 rounded-lg border border-red-100">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-red-600 px-2 py-0.5 bg-red-200 rounded">
                          {ex.reasonCode}
                        </span>
                        <span className="text-xs text-red-400">{ex.createdAt}</span>
                      </div>
                      <p className="text-sm text-red-800">{ex.reasonDetail}</p>
                      <p className="text-xs text-red-500 mt-1">报告人: {ex.reportedBy}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {app.rectificationNote && (
              <div className="bg-white rounded-xl border border-accent-200 shadow-sm p-6">
                <h2 className="font-semibold text-accent-800 mb-2">补正说明</h2>
                <p className="text-sm text-accent-700">{app.rectificationNote}</p>
              </div>
            )}

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="font-semibold text-gray-900 mb-4">版本信息</h2>
              <div className="text-sm text-gray-600 space-y-2">
                <div className="flex justify-between">
                  <span>当前版本</span>
                  <span className="font-mono">v{app.version}</span>
                </div>
                <div className="flex justify-between">
                  <span>创建时间</span>
                  <span>{app.createdAt}</span>
                </div>
                <div className="flex justify-between">
                  <span>更新时间</span>
                  <span>{app.updatedAt}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

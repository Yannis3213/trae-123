import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, CheckCircle2, XCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { Header } from '../components/Header';
import { QueueSidebar } from '../components/QueueSidebar';
import { ApplicationCard } from '../components/ApplicationCard';
import { NewApplicationModal } from '../components/NewApplicationModal';
import { RectifyModal } from '../components/RectifyModal';
import { BatchResultModal } from '../components/BatchResultModal';
import { MonthlyBoard } from '../components/MonthlyBoard';
import { useApplicationStore } from '../store/applicationStore';
import { useAuthStore } from '../store/authStore';
import { TestDriveApplication, ApplicationStatus, UserRole } from '../types';

export function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    applications,
    fetchApplications,
    fetchQueueStats,
    fetchMonthlyBoard,
    updateStatus,
    batchProcess,
    toggleSelected,
    clearSelected,
    selectAll,
    selectedIds,
    loading,
    error,
    clearError,
  } = useApplicationStore();

  const [activeQueue, setActiveQueue] = useState<string | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [rectifyApp, setRectifyApp] = useState<TestDriveApplication | null>(null);
  const [batchProcessing, setBatchProcessing] = useState(false);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    loadData();
  }, [user, activeQueue]);

  const loadData = () => {
    fetchApplications(activeQueue || undefined);
    fetchQueueStats();
    fetchMonthlyBoard();
  };

  const pendingReviewApps = applications.filter((a) => a.status === 'pending_review');
  const reviewPassedApps = applications.filter((a) => a.status === 'review_passed');
  const syncedApps = applications.filter((a) => a.status === 'synced');

  const canAdvanceStatus = (app: TestDriveApplication, targetStatus: ApplicationStatus): boolean => {
    if (!user) return false;
    const permissionMatrix: Record<ApplicationStatus, UserRole[]> = {
      pending_review: ['technician', 'manager'],
      review_passed: ['manager'],
      synced: ['manager'],
    };
    return permissionMatrix[targetStatus]?.includes(user.role as UserRole) || false;
  };

  const handleAdvanceStatus = async (app: TestDriveApplication, targetStatus: ApplicationStatus) => {
    try {
      await updateStatus(app.id, {
        status: targetStatus,
        currentVersion: app.version,
        remark: `由${user?.name}操作`,
      });
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleBatchProcess = async (targetStatus: ApplicationStatus) => {
    if (selectedIds.size === 0) return;

    const items = applications
      .filter((a) => selectedIds.has(a.id))
      .map((a) => ({ id: a.id, currentVersion: a.version }));

    setBatchProcessing(true);
    try {
      await batchProcess({
        items,
        targetStatus,
        remark: `批量${targetStatus === 'review_passed' ? '审核通过' : '同步'}`,
      });
      clearSelected();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setBatchProcessing(false);
    }
  };

  const reviewPassedSelectedIds = applications
    .filter((a) => a.status === 'review_passed' && selectedIds.has(a.id))
    .map((a) => a.id);

  const pendingSelectedIds = applications
    .filter((a) => a.status === 'pending_review' && selectedIds.has(a.id))
    .map((a) => a.id);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Header />

      <div className="flex flex-1 overflow-hidden">
        <QueueSidebar activeQueue={activeQueue} onQueueChange={setActiveQueue} />

        <main className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {error}
              </span>
              <button onClick={clearError} className="text-red-500 hover:text-red-700">
                <XCircle className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-gray-900">主工作区</h2>
              <p className="text-gray-500">
                {activeQueue ? `当前筛选：${activeQueue === 'advisor' ? '服务顾问建单' : activeQueue === 'technician' ? '维修技师推进' : '售后经理复核'}` : '显示全部试驾申请'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={loadData}
                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:bg-white hover:border rounded-lg transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                刷新
              </button>
              {user?.role === 'advisor' && (
                <button
                  onClick={() => setIsNewModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  新增试驾申请
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-yellow-50 border-b border-yellow-100">
                <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                  <span className="w-3 h-3 bg-yellow-500 rounded-full"></span>
                  试驾预约
                  <span className="text-sm font-normal text-gray-500">({pendingReviewApps.length})</span>
                </h3>
                <p className="text-xs text-gray-500 mt-1">待审核状态，等待客户信息确认</p>
              </div>
              <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
                {pendingReviewApps.length === 0 ? (
                  <p className="text-center text-gray-400 py-8 text-sm">暂无待审核申请</p>
                ) : (
                  pendingReviewApps.map((app) => (
                    <div key={app.id}>
                      <ApplicationCard
                        application={app}
                        selectable={user?.role === 'technician' || user?.role === 'manager'}
                        selected={selectedIds.has(app.id)}
                        onSelect={() => toggleSelected(app.id)}
                        onClick={() => navigate(`/applications/${app.id}`)}
                        showRectifyButton={!!app.exceptionReason}
                        onRectify={() => setRectifyApp(app)}
                      />
                      {user?.role === 'technician' && !app.exceptionReason && (
                        <div className="mt-2 flex justify-end">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAdvanceStatus(app, 'review_passed');
                            }}
                            disabled={loading}
                            className="px-3 py-1.5 text-sm bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            确认通过
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
              {user?.role === 'technician' && pendingSelectedIds.length > 0 && (
                <div className="px-4 py-3 bg-gray-50 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">已选择 {pendingSelectedIds.length} 项</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => clearSelected()}
                        className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-200 rounded transition-colors"
                      >
                        取消
                      </button>
                      <button
                        onClick={() => {
                          const allIds = pendingReviewApps.map((a) => a.id);
                          selectAll(allIds);
                        }}
                        className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-200 rounded transition-colors"
                      >
                        全选
                      </button>
                      <button
                        onClick={() => handleBatchProcess('review_passed')}
                        disabled={batchProcessing}
                        className="px-4 py-1.5 text-sm bg-green-500 text-white rounded hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center gap-1"
                      >
                        {batchProcessing ? '处理中...' : '批量通过'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-green-50 border-b border-green-100">
                <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                  <span className="w-3 h-3 bg-green-500 rounded-full"></span>
                  客户确认
                  <span className="text-sm font-normal text-gray-500">({reviewPassedApps.length})</span>
                </h3>
                <p className="text-xs text-gray-500 mt-1">审核通过状态，等待风险告知复核</p>
              </div>
              <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
                {reviewPassedApps.length === 0 ? (
                  <p className="text-center text-gray-400 py-8 text-sm">暂无审核通过申请</p>
                ) : (
                  reviewPassedApps.map((app) => (
                    <div key={app.id}>
                      <ApplicationCard
                        application={app}
                        selectable={user?.role === 'manager'}
                        selected={selectedIds.has(app.id)}
                        onSelect={() => toggleSelected(app.id)}
                        onClick={() => navigate(`/applications/${app.id}`)}
                        showRectifyButton={!!app.exceptionReason}
                        onRectify={() => setRectifyApp(app)}
                      />
                      {user?.role === 'manager' && (
                        <div className="mt-2 flex justify-end">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAdvanceStatus(app, 'synced');
                            }}
                            disabled={loading}
                            className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            风险告知复核
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-blue-50 border-b border-blue-100">
                <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                  <span className="w-3 h-3 bg-blue-500 rounded-full"></span>
                  风险告知
                  <span className="text-sm font-normal text-gray-500">({syncedApps.length})</span>
                </h3>
                <p className="text-xs text-gray-500 mt-1">已同步状态，流程完成</p>
              </div>
              <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
                {syncedApps.length === 0 ? (
                  <p className="text-center text-gray-400 py-8 text-sm">暂无已同步申请</p>
                ) : (
                  syncedApps.map((app) => (
                    <ApplicationCard
                      key={app.id}
                      application={app}
                      onClick={() => navigate(`/applications/${app.id}`)}
                    />
                  ))
                )}
              </div>
              {user?.role === 'manager' && reviewPassedSelectedIds.length > 0 && (
                <div className="px-4 py-3 bg-gray-50 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">客户确认区已选 {reviewPassedSelectedIds.length} 项</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => clearSelected()}
                        className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-200 rounded transition-colors"
                      >
                        取消
                      </button>
                      <button
                        onClick={() => handleBatchProcess('synced')}
                        disabled={batchProcessing}
                        className="px-4 py-1.5 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors disabled:opacity-50 flex items-center gap-1"
                      >
                        {batchProcessing ? '处理中...' : '批量同步'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <MonthlyBoard />
        </main>
      </div>

      <NewApplicationModal isOpen={isNewModalOpen} onClose={() => setIsNewModalOpen(false)} />
      <RectifyModal isOpen={!!rectifyApp} onClose={() => setRectifyApp(null)} application={rectifyApp} />
      <BatchResultModal />
    </div>
  );
}

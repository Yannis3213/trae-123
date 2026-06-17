import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, RefreshCw, ChevronRight, BarChart3, Plus, AlertTriangle, Clock, User, FileText, Paperclip } from 'lucide-react';
import { api } from '@/utils/api';
import { usePermission } from '@/hooks/usePermission';
import { Appointment, AppointmentStatus, STATUS_LABELS, BatchResult, Statistics, ROLE_LABELS, EVIDENCE_TYPE_LABELS } from '@/types';
import { StatusTag } from '@/components/StatusTag';
import { WarningDot } from '@/components/WarningDot';
import { EvidenceCard } from '@/components/EvidenceCard';
import { StatusActionModal } from '@/components/StatusActionModal';
import { BatchResultToast } from '@/components/BatchResultToast';
import { CreateAppointmentModal } from '@/components/CreateAppointmentModal';

interface FilterState {
  statusFilter: string;
  searchText: string;
}

const STORAGE_KEY = 'appointment_list_filters';
const BATCH_RESULT_KEY = 'appointment_batch_results';

export const AppointmentList: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getStatusPermission, canBatchProcess, userRole } = usePermission();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || localStorage.getItem(`${STORAGE_KEY}_status`) || '');
  const [searchText, setSearchText] = useState<string>(searchParams.get('q') || localStorage.getItem(`${STORAGE_KEY}_search`) || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(
    localStorage.getItem(BATCH_RESULT_KEY) ? JSON.parse(localStorage.getItem(BATCH_RESULT_KEY)!) : null
  );
  const [batchLoading, setBatchLoading] = useState(false);
  const [activeSidebar, setActiveSidebar] = useState<'evidence' | 'statistics'>('evidence');

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_status`, statusFilter);
    localStorage.setItem(`${STORAGE_KEY}_search`, searchText);
    const params: Record<string, string> = {};
    if (statusFilter) params.status = statusFilter;
    if (searchText) params.q = searchText;
    setSearchParams(params, { replace: true });
  }, [statusFilter, searchText, setSearchParams]);

  const loadStatistics = useCallback(async () => {
    try {
      const statData = await api.getStatistics() as Statistics;
      setStatistics(statData);
    } catch (e) {
      console.error('Failed to load statistics:', e);
    }
  }, []);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const params = statusFilter ? { status: statusFilter } : undefined;
      const [aptData, statData] = await Promise.all([
        api.getAppointments(params) as Promise<Appointment[]>,
        api.getStatistics() as Promise<Statistics>,
      ]);
      setAppointments(aptData);
      setStatistics(statData);
    } catch (e) {
      console.error('Failed to load appointments:', e);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  useEffect(() => {
    const handleAppointmentUpdated = (e: Event) => {
      const customEvent = e as CustomEvent;
      const { id, appointment } = customEvent.detail || {};
      
      if (appointment) {
        setAppointments(prev => 
          prev.map(apt => apt.id === id ? { ...apt, ...appointment } : apt)
        );
        setBatchResults(prev => {
          if (!prev) return null;
          const updated = prev.map(r => 
            r.appointmentId === id ? { ...r, success: true, errorCode: undefined, errorMessage: undefined } : r
          );
          localStorage.setItem(BATCH_RESULT_KEY, JSON.stringify(updated));
          return updated;
        });
      } else {
        loadAppointments();
      }
      loadStatistics();
    };
    window.addEventListener('appointment-updated', handleAppointmentUpdated);
    return () => window.removeEventListener('appointment-updated', handleAppointmentUpdated);
  }, [loadAppointments, loadStatistics]);

  const filteredAppointments = appointments.filter(
    (apt) =>
      apt.patientName.includes(searchText) ||
      apt.patientPhone.includes(searchText) ||
      apt.id.includes(searchText)
  );

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const processable = filteredAppointments.filter((apt) =>
        canBatchProcess(apt.status)
      );
      setSelectedIds(processable.map((apt) => apt.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    }
  };

  const handleBatchAction = async (targetStatus: AppointmentStatus) => {
    if (selectedIds.length === 0) return;
    setBatchLoading(true);
    try {
      const items = appointments
        .filter(a => selectedIds.includes(a.id))
        .map(a => ({ id: a.id, version: a.version }));

      const results = await api.batchUpdateStatus(
        items,
        targetStatus,
        '批量处理'
      ) as BatchResult[];

      setBatchResults(results);
      localStorage.setItem(BATCH_RESULT_KEY, JSON.stringify(results));
      setSelectedIds([]);
      loadAppointments();
    } catch (e) {
      console.error('Batch action failed:', e);
    } finally {
      setBatchLoading(false);
    }
  };

  const handleOpenModal = (apt: Appointment) => {
    setSelectedAppointment(apt);
    setModalOpen(true);
  };

  const handleCloseBatchResults = () => {
    setBatchResults(null);
    localStorage.removeItem(BATCH_RESULT_KEY);
  };

  const batchTargetStatus = userRole === 'dentist' ? 'transferred' : userRole === 'director' ? 'followed_up' : null;

  const scheduleTotal = appointments.filter(a => (a.scheduleEvidence?.count ?? 0) > 0).length;
  const arrivalTotal = appointments.filter(a => (a.arrivalEvidence?.count ?? 0) > 0).length;
  const noShowTotal = appointments.filter(a => (a.noShowEvidence?.count ?? 0) > 0).length;

  const handleEvidenceCardClick = (type: string) => {
    const firstApt = appointments.find(a => {
      if (type === 'schedule') return (a.scheduleEvidence?.count ?? 0) > 0;
      if (type === 'arrival') return (a.arrivalEvidence?.count ?? 0) > 0;
      if (type === 'no_show') return (a.noShowEvidence?.count ?? 0) > 0;
      return false;
    });
    if (firstApt) {
      navigate(`/appointment/${firstApt.id}?tab=evidences&evidenceType=${type}`);
    }
  };

  return (
    <div className="flex h-[calc(100vh-73px)]">
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="bg-white border-b border-gray-100 p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  className="input-field pl-10 w-64"
                  placeholder="搜索患者姓名、电话或记录ID"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              </div>
              <select
                className="input-field w-40"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">全部状态</option>
                <option value="pending_assign">待分派</option>
                <option value="transferred">已转办</option>
                <option value="followed_up">已回访</option>
              </select>
              <button
                onClick={loadAppointments}
                className="btn-secondary flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                刷新
              </button>
            </div>

            <div className="flex items-center gap-2">
              {userRole === 'front_desk' && (
                <button
                  onClick={() => setCreateModalOpen(true)}
                  className="btn-primary flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  新建预约
                </button>
              )}
              {selectedIds.length > 0 && batchTargetStatus && (
                <button
                  onClick={() => handleBatchAction(batchTargetStatus)}
                  disabled={batchLoading}
                  className="btn-primary flex items-center gap-2"
                >
                  <BarChart3 className="w-4 h-4" />
                  批量{STATUS_LABELS[batchTargetStatus]} ({selectedIds.length})
                </button>
              )}
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 bg-primary-50 rounded-lg text-sm text-primary-600">
              已选择 {selectedIds.length} 条记录
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full" />
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-12">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === filteredAppointments.filter(a => canBatchProcess(a.status)).length && filteredAppointments.filter(a => canBatchProcess(a.status)).length > 0}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="rounded"
                    />
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    预警
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    记录ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    患者信息
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    预约时间
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    状态
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    当前处理人
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    截止时间
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredAppointments.map((apt, index) => {
                  const permission = getStatusPermission(apt.status);
                  return (
                    <tr
                      key={apt.id}
                      className="hover:bg-gray-50 transition-colors animate-stagger"
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(apt.id)}
                          onChange={(e) => handleSelect(apt.id, e.target.checked)}
                          disabled={!canBatchProcess(apt.status)}
                          className="rounded disabled:opacity-30"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <WarningDot level={apt.warningLevel} />
                      </td>
                      <td className="px-4 py-3 font-mono text-sm text-gray-600">
                        {apt.id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-800">
                          {apt.patientName}
                        </div>
                        <div className="text-xs text-gray-500">
                          {apt.patientPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {new Date(apt.appointmentTime).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={apt.status} />
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {apt.currentHandler}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-gray-600">
                          {new Date(apt.deadline).toLocaleDateString('zh-CN')}
                        </div>
                        <WarningDot level={apt.warningLevel} showLabel />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {permission.canUpdate && (
                            <button
                              onClick={() => handleOpenModal(apt)}
                              className="btn-primary text-xs py-1.5 px-3"
                            >
                              处理
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/appointment/${apt.id}`)}
                            className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
                          >
                            详情
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="w-80 bg-white border-l border-gray-100 flex flex-col overflow-hidden">
        <div className="flex border-b border-gray-100">
          <button
            onClick={() => setActiveSidebar('evidence')}
            className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              activeSidebar === 'evidence'
                ? 'text-primary-500 border-b-2 border-primary-500'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Paperclip className="w-4 h-4 inline mr-1" />
            证据摘要
          </button>
          <button
            onClick={() => setActiveSidebar('statistics')}
            className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              activeSidebar === 'statistics'
                ? 'text-primary-500 border-b-2 border-primary-500'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <BarChart3 className="w-4 h-4 inline mr-1" />
            统计分析
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {activeSidebar === 'evidence' && (
            <div className="space-y-3">
              <EvidenceCard
                type="schedule"
                summary={{
                  count: scheduleTotal,
                  lastUpdated: '',
                  hasRequired: scheduleTotal > 0,
                }}
                onClick={() => handleEvidenceCardClick('schedule')}
              />
              <EvidenceCard
                type="arrival"
                summary={{
                  count: arrivalTotal,
                  lastUpdated: '',
                  hasRequired: arrivalTotal > 0,
                }}
                onClick={() => handleEvidenceCardClick('arrival')}
              />
              <EvidenceCard
                type="no_show"
                summary={{
                  count: noShowTotal,
                  lastUpdated: '',
                  hasRequired: noShowTotal > 0,
                }}
                onClick={() => handleEvidenceCardClick('no_show')}
              />

              <div className="mt-6">
                <h3 className="font-bold text-gray-800 mb-3">快速统计</h3>
                <div className="grid grid-cols-3 gap-2">
                  {(['pending_assign', 'transferred', 'followed_up'] as AppointmentStatus[]).map((status) => (
                    <div
                      key={status}
                      className="card p-3 text-center cursor-pointer"
                      onClick={() => setStatusFilter(status)}
                    >
                      <div className="text-2xl font-bold text-primary-500">
                        {appointments.filter(a => a.status === status).length}
                      </div>
                      <div className="text-xs text-gray-500">
                        {STATUS_LABELS[status]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSidebar === 'statistics' && statistics && (
            <div className="space-y-4">
              <div className="card p-4">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-orange-500" />
                  到期预警
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-green-500" />
                      正常
                    </span>
                    <span className="font-medium">{statistics.warningCounts.normal}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-yellow-500" />
                      临期
                    </span>
                    <span className="font-medium">{statistics.warningCounts.approaching}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-500" />
                      逾期
                    </span>
                    <span className="font-medium">{statistics.warningCounts.overdue}</span>
                  </div>
                </div>
              </div>

              <div className="card p-4">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <User className="w-4 h-4 text-primary-500" />
                  超时责任归属
                </h3>
                {Object.keys(statistics.timeoutResponsibilities).length === 0 ? (
                  <div className="text-sm text-gray-400 text-center py-2">暂无超时记录</div>
                ) : (
                  <div className="space-y-2">
                    {Object.entries(statistics.timeoutResponsibilities).map(([name, info]) => (
                      <div key={name} className="p-2 bg-orange-50 rounded-lg">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-gray-800">{name}</span>
                          <span className="text-xs text-gray-500">{ROLE_LABELS[info.role]}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs">
                          <span className="text-yellow-600">临期 {info.approaching}</span>
                          <span className="text-red-600">逾期 {info.overdue}</span>
                          <span className="text-gray-500">共 {info.count} 条</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card p-4">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-500" />
                  处理动作统计
                </h3>
                <div className="space-y-2">
                  {Object.entries(statistics.actionCounts).map(([action, count]) => (
                    <div key={action} className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">{action}</span>
                      <span className="font-medium">{count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card p-4">
                <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-green-500" />
                  证据类型统计
                </h3>
                <div className="space-y-2">
                  {Object.entries(statistics.evidenceCounts).map(([type, count]) => (
                    <div key={type} className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">{EVIDENCE_TYPE_LABELS[type as keyof typeof EVIDENCE_TYPE_LABELS] || type}</span>
                      <span className="font-medium">{count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {Object.keys(statistics.exceptionCounts).length > 0 && (
                <div className="card p-4 bg-orange-50 border-orange-100">
                  <h3 className="font-bold text-orange-600 mb-3 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    异常记录
                  </h3>
                  <div className="space-y-2">
                    {Object.entries(statistics.exceptionCounts).map(([type, count]) => (
                      <div key={type} className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">{type}</span>
                        <span className="font-medium text-orange-600">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {selectedAppointment && (
        <StatusActionModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          appointmentId={selectedAppointment.id}
          currentStatus={selectedAppointment.status}
          targetStatus={getStatusPermission(selectedAppointment.status).nextStatus!}
          version={selectedAppointment.version}
          onSuccess={loadAppointments}
        />
      )}

      {batchResults && (
        <BatchResultToast
          results={batchResults}
          onClose={handleCloseBatchResults}
        />
      )}

      <CreateAppointmentModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={loadAppointments}
      />
    </div>
  );
};

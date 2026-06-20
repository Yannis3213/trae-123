import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { followUpApi } from '../api';
import type { Statistics, FollowUpRecord } from '../types';
import { STATUS_MAP } from '../types';
import { useAuth } from '../store/auth';
import dayjs from 'dayjs';

type SummaryItem = {
  id: string;
  follow_up_id: string;
  patient_name: string;
  type: string;
  title: string;
  status: string;
  created_at: string;
  description: string;
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [pendingList, setPendingList] = useState<FollowUpRecord[]>([]);
  const [summary, setSummary] = useState<{
    appointments: SummaryItem[];
    triages: SummaryItem[];
    evidences: SummaryItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSummaryTab, setActiveSummaryTab] = useState<'appointments' | 'triages' | 'evidences'>('appointments');

  useEffect(() => {
    const loadData = async () => {
      try {
        const [stats, pending, summaryData] = await Promise.all([
          followUpApi.getStatistics(),
          followUpApi.getPendingList(user?.id),
          followUpApi.getDashboardSummary(),
        ]);
        setStatistics(stats);
        setPendingList(pending);
        setSummary(summaryData);
      } catch (err) {
        console.error('Failed to load data', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [user?.id]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const statCards = statistics
    ? [
        { label: '总记录数', value: statistics.total, color: 'bg-blue-500' },
        { label: '待接单', value: statistics.pending, color: 'bg-yellow-500' },
        { label: '已接单', value: statistics.accepted, color: 'bg-blue-400' },
        { label: '待主任验收', value: statistics.reviewing, color: 'bg-indigo-500' },
        { label: '验收通过', value: statistics.completed, color: 'bg-green-500' },
        { label: '已逾期', value: statistics.overdue, color: 'bg-red-500' },
        { label: '缺证据', value: statistics.evidence_missing, color: 'bg-amber-500' },
        { label: '已退回', value: statistics.returned, color: 'bg-orange-500' },
      ]
    : [];

  const getReasonDisplay = (record: FollowUpRecord) => {
    if (record.overdue_reason) {
      const isHistorical = record.status !== 'overdue';
      const prefix = isHistorical ? '[历史逾期] ' : '[已逾期] ';
      return { text: prefix + record.overdue_reason, color: isHistorical ? 'text-red-500' : 'text-red-600', icon: '[O]' };
    }
    if (record.evidence_reason) {
      const isHistorical = record.status !== 'evidence_missing';
      const prefix = isHistorical ? '[历史缺料] ' : '[缺证据] ';
      return { text: prefix + record.evidence_reason, color: isHistorical ? 'text-amber-700' : 'text-red-600', icon: isHistorical ? '[H]' : '[E]' };
    }
    if (record.reject_reason) {
      const isHistorical = record.status !== 'returned';
      const prefix = isHistorical ? '[历史退回] ' : '[已退回] ';
      return { text: prefix + record.reject_reason, color: isHistorical ? 'text-orange-600' : 'text-orange-700', icon: isHistorical ? '[H]' : '[R]' };
    }
    return null;
  };

  const summaryTabs = [
    { id: 'appointments' as const, label: '预约登记', icon: '[A]', count: summary?.appointments.length || 0 },
    { id: 'triages' as const, label: '就诊分诊', icon: '[T]', count: summary?.triages.length || 0 },
    { id: 'evidences' as const, label: '随访证据', icon: '[Ev]', count: summary?.evidences.length || 0 },
  ];

  const currentSummaryList =
    activeSummaryTab === 'appointments'
      ? summary?.appointments || []
      : activeSummaryTab === 'triages'
      ? summary?.triages || []
      : summary?.evidences || [];

  const statusColorMap: Record<string, string> = {
    confirmed: 'bg-green-100 text-green-800',
    pending: 'bg-yellow-100 text-yellow-800',
    completed: 'bg-blue-100 text-blue-800',
    missed: 'bg-red-100 text-red-800',
    已完成: 'bg-blue-100 text-blue-800',
    已上传: 'bg-green-100 text-green-800',
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">随访记录队列</h2>
        <p className="mt-1 text-sm text-gray-500">
          欢迎使用历史记录追溯随访记录系统
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-lg shadow p-4 border border-gray-100"
          >
            <div className={`w-3 h-3 rounded-full ${card.color} mb-3`}></div>
            <div className="text-2xl font-bold text-gray-900">{card.value}</div>
            <div className="text-sm text-gray-500">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-gray-900">待处理随访记录</h3>
            <Link
              to="/followup"
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              查看全部
            </Link>
          </div>
          <div className="divide-y divide-gray-100">
            {pendingList.length === 0 ? (
              <div className="px-6 py-12 text-center text-gray-500">
                暂无待处理记录
              </div>
            ) : (
              pendingList.slice(0, 5).map((record) => {
                const reason = getReasonDisplay(record);
                return (
                  <div key={record.id}>
                    <Link
                      to={`/followup/${record.id}`}
                      className="px-6 py-4 hover:bg-gray-50 flex items-center justify-between"
                    >
                      <div className="flex-1">
                        <div className="flex items-center space-x-3">
                          <span className="font-medium text-gray-900">
                            {record.patient_name}
                          </span>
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
                        <div className="mt-1 text-sm text-gray-500">
                          {record.diagnosis} · 主治：{record.doctor_name}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm text-gray-900">
                          {record.current_handler_name}
                        </div>
                        <div className="text-xs text-gray-500">
                          {dayjs(record.created_at).format('YYYY-MM-DD HH:mm')}
                        </div>
                      </div>
                    </Link>
                    {reason && (
                      <div className={`px-6 pb-3 text-xs ${reason.color} flex items-start`}>
                        <span className="mr-1">{reason.icon}</span>
                        <span className="flex-1">{reason.text}</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900">业务摘要</h3>
            </div>
            <div className="border-b border-gray-100">
              <nav className="flex">
                {summaryTabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveSummaryTab(tab.id)}
                    className={`flex-1 py-3 px-2 text-sm font-medium text-center border-b-2 transition-colors ${
                      activeSummaryTab === tab.id
                        ? 'border-blue-500 text-blue-600 bg-blue-50'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>{tab.icon}</span>
                      <span>{tab.label}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                        {tab.count}
                      </span>
                    </div>
                  </button>
                ))}
              </nav>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
              {currentSummaryList.length === 0 ? (
                <div className="px-6 py-8 text-center text-gray-500 text-sm">
                  暂无数据
                </div>
              ) : (
                currentSummaryList.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => navigate(`/followup/${item.follow_up_id}`)}
                    className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-medium text-sm text-gray-900 truncate">
                            {item.title}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${
                              statusColorMap[item.status] ||
                              'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        {item.patient_name && (
                          <div className="text-xs text-gray-500 mt-0.5">
                            患者：{item.patient_name}
                          </div>
                        )}
                        {item.description && (
                          <div className="text-xs text-gray-600 mt-1 line-clamp-2">
                            {item.description}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-gray-400 mt-1">{item.created_at}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900">快捷入口</h3>
            </div>
            <div className="p-4 space-y-3">
              <Link
                to="/followup"
                className="flex items-center p-3 bg-blue-50 rounded-lg hover:bg-blue-100 transition"
              >
                <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center text-white mr-3">
                  [Hist]
                </div>
                <div>
                  <div className="font-medium text-gray-900">随访记录</div>
                  <div className="text-sm text-gray-500">查看和处理随访记录</div>
                </div>
              </Link>
              <Link
                to="/appeal"
                className="flex items-center p-3 bg-orange-50 rounded-lg hover:bg-orange-100 transition"
              >
                <div className="w-10 h-10 bg-orange-500 rounded-lg flex items-center justify-center text-white mr-3">
                  [!]
                </div>
                <div>
                  <div className="font-medium text-gray-900">异常申诉</div>
                  <div className="text-sm text-gray-500">提交和处理异常申诉</div>
                </div>
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900">处理说明</h3>
            </div>
            <div className="p-4 text-sm text-gray-600 space-y-2">
              <p>
                <strong>缺证据：</strong>
                导诊护士提交的随访记录若缺少回访证据（如通话录音、化验单等），需说明原因并补充材料。
              </p>
              <p>
                <strong>逾期处理：</strong>
                超过预期随访日期未处理的记录将自动标记为逾期，继续保留在待处理列表中。
              </p>
              <p>
                <strong>异常申诉：</strong>
                对退回或驳回有异议可提交申诉，走提交→受理→驳回补正→再次提交流程。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

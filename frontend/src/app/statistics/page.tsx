'use client';

import { useEffect, useState } from 'react';
import {
  FileText,
  AlertTriangle,
  TrendingDown,
  Clock,
  Paperclip,
} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import ProtectedRoute from '@/components/ProtectedRoute';
import { api } from '@/lib/api';
import type { StatisticsData } from '@/lib/types';

const statusLabels: Record<string, string> = {
  draft: '草稿',
  submitted: '已提交',
  under_review: '审核中',
  reviewed: '已审核',
  under_archive: '归档中',
  archived: '已归档',
  returned: '已退回',
};

const statusColors: Record<string, string> = {
  draft: 'bg-gray-500',
  submitted: 'bg-blue-500',
  under_review: 'bg-orange-500',
  reviewed: 'bg-green-500',
  under_archive: 'bg-purple-500',
  archived: 'bg-green-700',
  returned: 'bg-red-500',
};

export default function StatisticsPage() {
  const [data, setData] = useState<StatisticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<StatisticsData>('/api/statistics')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <ProtectedRoute allowedRoles={['archiver']}>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 ml-60 p-6 flex items-center justify-center">
            <div className="text-gray-500">加载中...</div>
          </main>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['archiver']}>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 ml-60 p-6">
          <h1 className="text-xl font-bold text-gray-800 mb-6">统计概览</h1>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                  <FileText size={20} className="text-blue-600" />
                </div>
                <div>
                  <div className="text-sm text-gray-500">客诉总数</div>
                  <div className="text-2xl font-bold text-gray-800">{data?.total ?? '-'}</div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center">
                  <Clock size={20} className="text-orange-600" />
                </div>
                <div>
                  <div className="text-sm text-gray-500">逾期数量</div>
                  <div className="text-2xl font-bold text-gray-800">{data?.overdue_count ?? '-'}</div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                  <TrendingDown size={20} className="text-red-600" />
                </div>
                <div>
                  <div className="text-sm text-gray-500">退回率</div>
                  <div className="text-2xl font-bold text-gray-800">
                    {data ? `${data.return_rate.toFixed(1)}%` : '-'}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                  <Paperclip size={20} className="text-green-600" />
                </div>
                <div>
                  <div className="text-sm text-gray-500">附件总数</div>
                  <div className="text-2xl font-bold text-gray-800">{data?.attachment_stats?.total ?? '-'}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-4">各状态分布</h3>
              {data?.by_status ? (
                <div className="space-y-3">
                  {Object.entries(data.by_status).map(([status, count]) => {
                    const percentage = data.total > 0 ? (count / data.total) * 100 : 0;
                    return (
                      <div key={status}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-600">{statusLabels[status] || status}</span>
                          <span className="text-gray-800 font-medium">{count}</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${statusColors[status] || 'bg-gray-400'}`}
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-gray-400">暂无数据</p>
              )}
            </div>

            <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
              <h3 className="font-semibold text-gray-800 mb-4">失败原因统计（来源：audit_trail）</h3>
              {data?.failure_reasons && data.failure_reasons.length > 0 ? (
                <div className="space-y-3">
                  {data.failure_reasons.map((item, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-xs text-red-600 font-medium">
                        {i + 1}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-600">{item.reason}</span>
                          <span className="text-gray-800 font-medium">{item.count} 次</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2">
                          <div
                            className="h-2 rounded-full bg-red-500"
                            style={{ width: `${(item.count / Math.max(...data.failure_reasons.map((r) => r.count))) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-gray-400">
                  <AlertTriangle size={16} />
                  <span className="text-sm">暂无失败原因数据</span>
                </div>
              )}
              {data?.blocked_counts && Object.keys(data.blocked_counts).length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">拦截次数统计</h4>
                  <div className="space-y-2">
                    {Object.entries(data.blocked_counts).map(([action, count]) => {
                      const labels: Record<string, string> = {
                        submit_blocked: '提交拦截',
                        approve_blocked: '审批拦截',
                        archive_blocked: '归档拦截',
                        process_blocked: '处理拦截',
                        review_blocked: '复核拦截',
                        reject_blocked: '退回拦截',
                        overdue_blocked: '超时拦截',
                      };
                      return (
                        <div key={action} className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">{labels[action] || action}</span>
                          <span className="text-orange-600 font-medium">{count} 次</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
            <h3 className="font-semibold text-gray-800 mb-4">附件统计</h3>
            {data?.attachment_stats ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <div className="text-sm text-gray-500">附件总数</div>
                  <div className="text-xl font-bold text-gray-800">{data.attachment_stats.total}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-500">总大小</div>
                  <div className="text-xl font-bold text-gray-800">
                    {(data.attachment_stats.total_size / 1024 / 1024).toFixed(2)} MB
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-sm text-gray-500 mb-2">按分类统计</div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(data.attachment_stats.by_category || {}).map(([cat, cnt]) => (
                      <span key={cat} className="text-xs px-2 py-1 bg-gray-100 rounded text-gray-700">
                        {cat}: {cnt}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400">暂无数据</p>
            )}
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}

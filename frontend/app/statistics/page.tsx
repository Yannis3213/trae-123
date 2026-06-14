'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import MainLayout from '@/components/MainLayout';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { StatisticsResponse, STATUS_MAP } from '@/types';

export default function StatisticsPage() {
  const { user } = useAuth();
  const [statistics, setStatistics] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<StatisticsResponse>('/orders/statistics');
      setStatistics(res.data);
    } catch (err: any) {
      console.error('Failed to fetch statistics:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-gray-900">统计概览</h1>

        {/* 主统计卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link href="/" className="card hover:shadow-md transition-shadow">
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0 w-12 h-12 flex items-center justify-center bg-blue-100 rounded-lg">
                  <span className="text-2xl">⏳</span>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">待确认</dt>
                    <dd className="text-3xl font-bold text-blue-600">{statistics?.to_confirm || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/" className="card hover:shadow-md transition-shadow">
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0 w-12 h-12 flex items-center justify-center bg-orange-100 rounded-lg">
                  <span className="text-2xl">⚠️</span>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">异常</dt>
                    <dd className="text-3xl font-bold text-orange-600">{statistics?.abnormal || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/" className="card hover:shadow-md transition-shadow">
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0 w-12 h-12 flex items-center justify-center bg-green-100 rounded-lg">
                  <span className="text-2xl">✅</span>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">已复查</dt>
                    <dd className="text-3xl font-bold text-green-600">{statistics?.rechecked || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </Link>
        </div>

        {/* 到期预警统计 */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-semibold">到期预警分布</h3>
          </div>
          <div className="card-body">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link href="/warnings" className="p-6 bg-green-50 rounded-lg hover:bg-green-100 transition-colors">
                <div className="text-sm font-medium text-green-600">正常</div>
                <div className="mt-2 text-4xl font-bold text-green-600">{statistics?.normal || 0}</div>
                <div className="mt-2 text-sm text-green-500">7天以上到期</div>
              </Link>

              <Link href="/warnings" className="p-6 bg-yellow-50 rounded-lg hover:bg-yellow-100 transition-colors">
                <div className="text-sm font-medium text-yellow-600">临期</div>
                <div className="mt-2 text-4xl font-bold text-yellow-600">{statistics?.near_due || 0}</div>
                <div className="mt-2 text-sm text-yellow-500">7天内到期</div>
              </Link>

              <Link href="/warnings" className="p-6 bg-red-50 rounded-lg hover:bg-red-100 transition-colors">
                <div className="text-sm font-medium text-red-600">逾期</div>
                <div className="mt-2 text-4xl font-bold text-red-600">{statistics?.overdue || 0}</div>
                <div className="mt-2 text-sm text-red-500">已超过到期日期</div>
              </Link>
            </div>

            {/* 进度条展示 */}
            <div className="mt-8">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-500">到期预警分布</span>
                <span className="text-gray-500">
                  总计: {(statistics?.normal || 0) + (statistics?.near_due || 0) + (statistics?.overdue || 0)} 单
                </span>
              </div>
              <div className="h-4 bg-gray-200 rounded-full overflow-hidden flex">
                {statistics && (statistics.normal + statistics.near_due + statistics.overdue) > 0 && (
                  <>
                    <div
                      className="bg-green-500 h-full transition-all"
                      style={{
                        width: `${(statistics.normal / (statistics.normal + statistics.near_due + statistics.overdue)) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-yellow-500 h-full transition-all"
                      style={{
                        width: `${(statistics.near_due / (statistics.normal + statistics.near_due + statistics.overdue)) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-red-500 h-full transition-all"
                      style={{
                        width: `${(statistics.overdue / (statistics.normal + statistics.near_due + statistics.overdue)) * 100}%`,
                      }}
                    />
                  </>
                )}
              </div>
              <div className="flex justify-between text-xs mt-2 text-gray-500">
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-green-500 rounded-full mr-1"></span>
                  正常 {statistics?.normal || 0}
                </span>
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-yellow-500 rounded-full mr-1"></span>
                  临期 {statistics?.near_due || 0}
                </span>
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-red-500 rounded-full mr-1"></span>
                  逾期 {statistics?.overdue || 0}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 状态分布 */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-semibold">状态分布说明</h3>
          </div>
          <div className="card-body">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { key: 'draft', label: '草稿', desc: '编辑中，未提交' },
                { key: 'pending_review', label: '待审核', desc: '登记员提交，待主管审核' },
                { key: 'rectifying', label: '整改中', desc: '发现异常，整改中' },
                { key: 'pending_confirm', label: '待确认', desc: '整改完成，待运营中心确认' },
                { key: 'rejected', label: '已退回', desc: '需要补正材料' },
                { key: 'confirmed', label: '已确认', desc: '运营中心确认通过' },
                { key: 'closed', label: '已归档', desc: '流程完成' },
              ].map((item) => (
                <div key={item.key} className="p-3 border border-gray-200 rounded-lg">
                  <div className="flex items-center">
                    <span className={`status-badge status-${item.key} mr-2`}>
                      {item.label}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-2">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 角色权限说明 */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-semibold">角色权限说明</h3>
          </div>
          <div className="card-body">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-4 bg-blue-50 rounded-lg">
                <h4 className="font-semibold text-blue-800">线路巡检登记员</h4>
                <ul className="mt-3 space-y-2 text-sm text-blue-700">
                  <li>• 创建线路巡检单</li>
                  <li>• 提交审核</li>
                  <li>• 添加巡检记录</li>
                  <li>• 异常上报</li>
                  <li>• 整改跟踪记录</li>
                  <li>• 退回补正后重新提交</li>
                </ul>
              </div>
              <div className="p-4 bg-yellow-50 rounded-lg">
                <h4 className="font-semibold text-yellow-800">线路巡检审核主管</h4>
                <ul className="mt-3 space-y-2 text-sm text-yellow-700">
                  <li>• 审核巡检单</li>
                  <li>• 审核通过 / 退回补正</li>
                  <li>• 发现异常标记</li>
                  <li>• 监督整改过程</li>
                </ul>
              </div>
              <div className="p-4 bg-green-50 rounded-lg">
                <h4 className="font-semibold text-green-800">城市公交公司复核负责人</h4>
                <ul className="mt-3 space-y-2 text-sm text-green-700">
                  <li>• 最终确认归档</li>
                  <li>• 确认通过 / 退回补正</li>
                  <li>• 查看所有单据</li>
                  <li>• 月底集中处理</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

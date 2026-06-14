'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import MainLayout from '@/components/MainLayout';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import {
  DeadlineWarningItem,
  StatisticsResponse,
  STATUS_MAP,
  WARNING_LEVEL_MAP,
} from '@/types';

export default function WarningsPage() {
  const { user } = useAuth();
  const [warnings, setWarnings] = useState<DeadlineWarningItem[]>([]);
  const [statistics, setStatistics] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedLevel, setSelectedLevel] = useState<string>('all');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [warningsRes, statsRes] = await Promise.all([
        api.get<DeadlineWarningItem[]>('/orders/warnings'),
        api.get<StatisticsResponse>('/orders/statistics'),
      ]);
      setWarnings(warningsRes.data);
      setStatistics(statsRes.data);
    } catch (err: any) {
      console.error('Failed to fetch data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const getWarningClass = (level: string) => {
    return `status-badge warning-${level}`;
  };

  const getFilteredWarnings = () => {
    if (selectedLevel === 'all') return warnings;
    return warnings.filter(w => w.warning_level === selectedLevel);
  };

  const filteredWarnings = getFilteredWarnings();

  const groupedByLevel = {
    normal: warnings.filter(w => w.warning_level === 'normal'),
    near_due: warnings.filter(w => w.warning_level === 'near_due'),
    overdue: warnings.filter(w => w.warning_level === 'overdue'),
  };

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
        {/* 预警统计卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div 
            className={`card cursor-pointer transition-all ${selectedLevel === 'normal' ? 'ring-2 ring-green-500' : ''}`}
            onClick={() => setSelectedLevel(selectedLevel === 'normal' ? 'all' : 'normal')}
          >
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0 text-3xl">✅</div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">正常</dt>
                    <dd className="text-2xl font-semibold text-green-600">{statistics?.normal || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div 
            className={`card cursor-pointer transition-all ${selectedLevel === 'near_due' ? 'ring-2 ring-yellow-500' : ''}`}
            onClick={() => setSelectedLevel(selectedLevel === 'near_due' ? 'all' : 'near_due')}
          >
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0 text-3xl">⚠️</div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">临期（7天内）</dt>
                    <dd className="text-2xl font-semibold text-yellow-600">{statistics?.near_due || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div 
            className={`card cursor-pointer transition-all ${selectedLevel === 'overdue' ? 'ring-2 ring-red-500' : ''}`}
            onClick={() => setSelectedLevel(selectedLevel === 'overdue' ? 'all' : 'overdue')}
          >
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0 text-3xl">🚨</div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">逾期</dt>
                    <dd className="text-2xl font-semibold text-red-600">{statistics?.overdue || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 分组展示 */}
        {selectedLevel === 'all' ? (
          <>
            {(['overdue', 'near_due', 'normal'] as const).map((level) => (
              groupedByLevel[level].length > 0 && (
                <div key={level} className="card">
                  <div className="card-header">
                    <h3 className="text-lg font-semibold flex items-center">
                      <span className={`status-badge warning-${level} mr-2`}>
                        {WARNING_LEVEL_MAP[level]}
                      </span>
                      {WARNING_LEVEL_MAP[level]}单据
                      <span className="ml-2 text-sm font-normal text-gray-500">
                        ({groupedByLevel[level].length} 条)
                      </span>
                    </h3>
                  </div>
                  <div className="card-body p-0">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>单据编号</th>
                          <th>线路名称</th>
                          <th>状态</th>
                          <th>到期日期</th>
                          <th>剩余天数</th>
                          <th>当前处理人</th>
                          <th>责任人</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {groupedByLevel[level].map((item) => (
                          <tr key={item.id} className={level === 'overdue' ? 'bg-red-50' : level === 'near_due' ? 'bg-yellow-50' : ''}>
                            <td className="font-mono text-sm">{item.order_no}</td>
                            <td>{item.line_name}</td>
                            <td>
                              <span className={`status-badge status-${item.status}`}>
                                {STATUS_MAP[item.status]}
                              </span>
                            </td>
                            <td>{item.due_date}</td>
                            <td>
                              <span className={level === 'overdue' ? 'text-red-600 font-medium' : level === 'near_due' ? 'text-yellow-600 font-medium' : 'text-green-600'}>
                                {item.days_remaining >= 0 ? `${item.days_remaining} 天` : `逾期 ${Math.abs(item.days_remaining)} 天`}
                              </span>
                            </td>
                            <td>{item.current_handler}</td>
                            <td>
                              <span className="text-sm text-gray-500">{item.current_handler}</span>
                            </td>
                            <td>
                              <Link
                                href={`/orders/${item.id}`}
                                className="text-primary-600 hover:text-primary-900 font-medium"
                              >
                                办理
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            ))}
          </>
        ) : (
          <div className="card">
            <div className="card-header">
              <h3 className="text-lg font-semibold">
                {WARNING_LEVEL_MAP[selectedLevel as keyof typeof WARNING_LEVEL_MAP]}单据列表
              </h3>
            </div>
            <div className="card-body p-0">
              {filteredWarnings.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  暂无数据
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>单据编号</th>
                      <th>线路名称</th>
                      <th>状态</th>
                      <th>到期日期</th>
                      <th>剩余天数</th>
                      <th>当前处理人</th>
                      <th>责任人</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredWarnings.map((item) => (
                      <tr key={item.id} className={selectedLevel === 'overdue' ? 'bg-red-50' : selectedLevel === 'near_due' ? 'bg-yellow-50' : ''}>
                        <td className="font-mono text-sm">{item.order_no}</td>
                        <td>{item.line_name}</td>
                        <td>
                          <span className={`status-badge status-${item.status}`}>
                            {STATUS_MAP[item.status]}
                          </span>
                        </td>
                        <td>{item.due_date}</td>
                        <td>
                          <span className={selectedLevel === 'overdue' ? 'text-red-600 font-medium' : selectedLevel === 'near_due' ? 'text-yellow-600 font-medium' : 'text-green-600'}>
                            {item.days_remaining >= 0 ? `${item.days_remaining} 天` : `逾期 ${Math.abs(item.days_remaining)} 天`}
                          </span>
                        </td>
                        <td>{item.current_handler}</td>
                        <td>
                          <span className="text-sm text-gray-500">{item.current_handler}</span>
                        </td>
                        <td>
                          <Link
                            href={`/orders/${item.id}`}
                            className="text-primary-600 hover:text-primary-900 font-medium"
                          >
                            办理
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
}

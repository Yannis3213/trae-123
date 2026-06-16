'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BatchResponse } from '@/lib/types';
import AuthLayout from '@/components/AuthLayout';

interface FailureCategory {
  code: string;
  label: string;
  color: string;
  bgColor: string;
  items: { id: string; error: string }[];
}

const failureCategories: FailureCategory[] = [
  { code: '缺材料', label: '缺材料', color: 'text-red-700', bgColor: 'bg-red-100', items: [] },
  { code: '逾期', label: '逾期', color: 'text-orange-700', bgColor: 'bg-orange-100', items: [] },
  { code: '退回', label: '退回', color: 'text-yellow-700', bgColor: 'bg-yellow-100', items: [] },
  { code: '并发冲突', label: '并发冲突', color: 'text-purple-700', bgColor: 'bg-purple-100', items: [] },
  { code: '无权限', label: '无权限', color: 'text-gray-700', bgColor: 'bg-gray-100', items: [] },
  { code: '状态不允许', label: '状态不允许', color: 'text-blue-700', bgColor: 'bg-blue-100', items: [] },
  { code: '其他', label: '其他错误', color: 'text-gray-700', bgColor: 'bg-gray-100', items: [] },
];

function categorizeFailures(failures: { id: string; error?: string }[]): FailureCategory[] {
  const cats = failureCategories.map((c) => ({ ...c, items: [] as { id: string; error: string }[] }));
  const other = cats.find((c) => c.code === '其他')!;

  for (const f of failures) {
    const error = f.error || '未知错误';
    let categorized = false;
    for (const cat of cats) {
      if (cat.code === '其他') continue;
      if (error.startsWith(cat.code)) {
        cat.items.push({ id: f.id, error });
        categorized = true;
        break;
      }
    }
    if (!categorized) {
      other.items.push({ id: f.id, error });
    }
  }

  return cats.filter((c) => c.items.length > 0);
}

export default function BatchResultPage() {
  const router = useRouter();
  const [result, setResult] = useState<BatchResponse | null>(null);

  useEffect(() => {
    const data = sessionStorage.getItem('batchResult');
    if (data) {
      try {
        setResult(JSON.parse(data));
      } catch {
        // ignore
      }
      sessionStorage.removeItem('batchResult');
    }
  }, []);

  const successCount = result?.results?.filter((r) => r.success).length || 0;
  const failureCount = result?.results?.filter((r) => !r.success).length || 0;
  const failures = result?.results?.filter((r) => !r.success) || [];
  const categorized = categorizeFailures(failures);

  return (
    <AuthLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/appointment-forms"
            className="text-sm text-[#2b6cb0] hover:underline"
          >
            ← 返回列表
          </Link>
          <h2 className="text-xl font-semibold text-gray-900">批量处理结果</h2>
        </div>

        {!result ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
            暂无批量处理结果
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div className="bg-white rounded-lg border border-green-200 p-6">
                <h3 className="text-base font-semibold text-green-700 mb-2">成功</h3>
                <p className="text-3xl font-bold text-green-600">{successCount}</p>
              </div>
              <div className="bg-white rounded-lg border border-red-200 p-6">
                <h3 className="text-base font-semibold text-red-700 mb-2">失败</h3>
                <p className="text-3xl font-bold text-red-600">{failureCount}</p>
              </div>
            </div>

            {result.results && result.results.length > 0 && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-base font-semibold text-gray-900 mb-4">处理结果明细</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="px-4 py-2 text-left font-medium text-gray-700">ID</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-700">状态</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-700">说明</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.results.map((r) => (
                        <tr key={r.id} className="border-b border-gray-100">
                          <td className="px-4 py-2 font-mono">{r.id}</td>
                          <td className="px-4 py-2">
                            {r.success ? (
                              <span className="inline-block px-2 py-0.5 text-xs bg-green-100 text-green-700 rounded font-medium">
                                成功
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 text-xs bg-red-100 text-red-700 rounded font-medium">
                                失败
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-gray-600">
                            {r.success ? '处理成功' : r.error}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {categorized.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900">失败原因分类</h3>
                {categorized.map((cat) => (
                  <div key={cat.code} className={`bg-white rounded-lg border ${cat.bgColor.replace('100', '200')} p-6`}>
                    <div className="flex items-center gap-3 mb-4">
                      <span className={`inline-block px-3 py-1 text-xs font-medium rounded ${cat.bgColor} ${cat.color}`}>
                        {cat.label}
                      </span>
                      <span className={`text-lg font-bold ${cat.color}`}>
                        {cat.items.length} 条
                      </span>
                    </div>
                    <div className="space-y-2">
                      {cat.items.map((item) => (
                        <div key={item.id} className="flex items-start gap-3 p-2 bg-white rounded-lg">
                          <span className="font-mono text-sm text-gray-700 min-w-[200px]">{item.id}</span>
                          <span className="text-sm text-gray-600">{item.error}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <h4 className="text-sm font-medium text-gray-700 mb-2">失败原因说明</h4>
              <ul className="text-xs text-gray-500 space-y-1">
                <li><span className="font-medium text-red-600">缺材料：</span>办理单缺少必要材料，或批量退回时未填写退回原因</li>
                <li><span className="font-medium text-orange-600">逾期：</span>办理单已超过截止时间，无法签收</li>
                <li><span className="font-medium text-yellow-600">退回：</span>当前状态不允许执行该操作（如已确认的单子无法再签收）</li>
                <li><span className="font-medium text-purple-600">并发冲突：</span>数据已被其他人修改，请刷新后重试</li>
                <li><span className="font-medium text-gray-600">无权限：</span>当前角色不允许执行该操作</li>
                <li><span className="font-medium text-blue-600">状态不允许：</span>当前单据状态不在允许的流转路径中</li>
              </ul>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => router.push('/appointment-forms')}
                className="px-6 py-2.5 text-sm bg-[#1a365d] text-white rounded-lg hover:bg-[#2b6cb0] transition-colors"
              >
                返回列表
              </button>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}

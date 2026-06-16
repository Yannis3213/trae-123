'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BatchResponse } from '@/lib/types';
import AuthLayout from '@/components/AuthLayout';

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

  return (
    <AuthLayout>
      <div className="max-w-3xl mx-auto space-y-6">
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

            {failures.length > 0 && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-base font-semibold text-gray-900 mb-4">失败详情</h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="px-4 py-2 text-left font-medium text-gray-700">ID</th>
                      <th className="px-4 py-2 text-left font-medium text-gray-700">失败原因</th>
                    </tr>
                  </thead>
                  <tbody>
                    {failures.map((f) => (
                      <tr key={f.id} className="border-b border-gray-100">
                        <td className="px-4 py-2 font-mono">{f.id}</td>
                        <td className="px-4 py-2">
                          <span className="inline-block px-2 py-0.5 text-xs bg-red-100 text-red-700 rounded">
                            {f.error || '未知错误'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500">
                    常见失败原因：缺材料（退回时未填写原因）、逾期（已超过截止时间）、退回（状态不允许操作）、并发冲突(409)（数据已被其他人修改）
                  </p>
                </div>
              </div>
            )}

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

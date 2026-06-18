'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import AppLayout from '@/components/AppLayout'
import {
  BatchImportDetail,
  apiRequest,
  IMPORT_STATUS_COLORS,
} from '@/lib/api'

export default function ImportDetailPage() {
  const params = useParams()
  const importId = params?.id as string

  const [importData, setImportData] = useState<BatchImportDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'success' | 'failed'>('all')

  const fetchData = useCallback(async () => {
    if (!importId) return
    setLoading(true)
    setError('')
    try {
      const response = await apiRequest<BatchImportDetail>(`/api/imports/${importId}`)
      setImportData(response.data)
    } catch (err: any) {
      setError(err.message || '获取导入详情失败')
    } finally {
      setLoading(false)
    }
  }, [importId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center py-24">
          <div className="text-gray-500">加载中...</div>
        </div>
      </AppLayout>
    )
  }

  if (error || !importData) {
    return (
      <AppLayout>
        <div className="max-w-2xl mx-auto">
          <Link href="/imports" className="text-blue-600 hover:text-blue-800 text-sm">
            ← 返回批量导入列表
          </Link>
          <div className="mt-6 bg-red-50 border border-red-200 text-red-700 px-6 py-8 rounded-xl text-center">
            <div className="text-lg font-medium mb-2">无法访问该导入记录</div>
            <div className="text-sm">{error || '记录不存在'}</div>
          </div>
        </div>
      </AppLayout>
    )
  }

  const filteredDetails = importData.details.filter((d) => {
    if (filter === 'success') return d.success
    if (filter === 'failed') return !d.success
    return true
  })

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <Link href="/imports" className="text-blue-600 hover:text-blue-800 text-sm">
            ← 返回批量导入列表
          </Link>
          <div className="mt-2 flex items-center gap-3">
            <h2 className="text-2xl font-bold text-gray-900">批量导入审计详情</h2>
            <span className="font-mono text-sm text-gray-500">{importData.batch_no}</span>
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${IMPORT_STATUS_COLORS[importData.status]}`}
            >
              {importData.status}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <p className="text-sm text-gray-500">导入文件</p>
            <p className="text-lg font-semibold text-gray-900 mt-1 truncate" title={importData.file_name}>
              {importData.file_name}
            </p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <p className="text-sm text-gray-500">总计</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{importData.total_count}</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <p className="text-sm text-green-600">成功</p>
            <p className="text-3xl font-bold text-green-700 mt-1">{importData.success_count}</p>
          </div>
          <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <p className="text-sm text-red-600">失败</p>
            <p className="text-3xl font-bold text-red-700 mt-1">{importData.failed_count}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900">导入明细</h3>
              <p className="text-sm text-gray-500 mt-1">
                共 {importData.details.length} 条记录，当前显示 {filteredDetails.length} 条
              </p>
            </div>
            <div className="flex gap-2">
              {[
                { key: 'all', label: '全部' },
                { key: 'success', label: '成功' },
                { key: 'failed', label: '失败' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key as any)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                    filter === f.key
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-20">
                    行号
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    退货入库单号
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-24">
                    状态
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    失败原因
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-44">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredDetails.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  filteredDetails.map((d) => (
                    <tr key={d.id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3 text-sm text-gray-600 font-mono">
                        第 {d.row_number} 行
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-sm font-medium text-gray-900">
                          {d.order_no || <span className="text-red-500">（空）</span>}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {d.success ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 border border-green-300">
                            ✓ 成功
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 border border-red-300">
                            ✗ 失败
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {d.error_message ? (
                          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">
                            {d.error_message}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <Link
                            href={`/imports/details/${d.id}`}
                            className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900 font-medium"
                          >
                            <span>🔍</span>
                            行详情
                          </Link>
                          {d.order_id && (
                            <Link
                              href={`/complaints/${d.order_id}`}
                              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium"
                            >
                              <span>📄</span>
                              单据详情
                            </Link>
                          )}
                          {d.corrected_by_name && !d.success && (
                            <span className="text-xs text-emerald-600 font-medium mt-1">
                              ✓ 已补正
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
          <div className="text-sm text-gray-600">
            <span className="font-medium">导入人：</span>
            {importData.imported_by_name}
            <span className="mx-3 text-gray-300">|</span>
            <span className="font-medium">导入时间：</span>
            {new Date(importData.imported_at).toLocaleString('zh-CN')}
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import type { ImportBatchDetail } from '@/types'
import { ArrowLeft, CheckCircle, XCircle, AlertTriangle, Loader2 } from 'lucide-react'

export function BatchResultPage() {
  const { batchId } = useParams<{ batchId: string }>()
  const navigate = useNavigate()
  const [data, setData] = useState<ImportBatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    if (!batchId) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.getImportBatch(batchId)
      setData(res)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [batchId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-slate-400" size={24} />
        <span className="ml-2 text-slate-500">加载中...</span>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-400">
        未找到该批次数据
      </div>
    )
  }

  const { batch, results } = data

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/replacement-orders')}
          className="flex items-center gap-1 text-slate-500 hover:text-slate-700 transition"
        >
          <ArrowLeft size={18} /> 返回列表
        </button>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
        <h2 className="text-xl font-bold text-slate-800 mb-4">导入批次详情</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="text-xs text-slate-500">批次号</label>
            <p className="text-sm font-mono font-medium text-slate-800">{batch.batch_no}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">导入来源</label>
            <p className="text-sm text-slate-800">{batch.source}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">导入时间</label>
            <p className="text-sm text-slate-800">{batch.imported_at}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">导入人</label>
            <p className="text-sm text-slate-800">{batch.imported_by}</p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-6">
          <div className="bg-slate-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-slate-800">{batch.total}</div>
            <div className="text-xs text-slate-500 mt-1">总计</div>
          </div>
          <div className="bg-emerald-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-emerald-600">{batch.success_count}</div>
            <div className="text-xs text-emerald-600 mt-1">成功</div>
          </div>
          <div className="bg-red-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-red-600">{batch.fail_count}</div>
            <div className="text-xs text-red-600 mt-1">失败</div>
          </div>
          <div className="bg-amber-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-amber-600">{batch.conflict_count}</div>
            <div className="text-xs text-amber-600 mt-1">冲突</div>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500">行号</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500">单据编号</th>
                <th className="text-center px-4 py-3 text-xs font-medium text-slate-500">结果</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500">冲突类型</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500">错误信息</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500">差异</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr
                  key={r.id}
                  className={`border-b border-slate-100 ${
                    r.success === 0 ? 'bg-red-50/50' : ''
                  }`}
                >
                  <td className="px-4 py-3 text-sm text-slate-600">{r.row_index + 1}</td>
                  <td className="px-4 py-3 text-sm font-mono text-slate-800">{r.order_no}</td>
                  <td className="px-4 py-3 text-center">
                    {r.success === 1 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 text-xs">
                        <CheckCircle size={14} /> 成功
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-600 text-xs">
                        <XCircle size={14} /> 失败
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {r.conflict_type ? (
                      <span className="inline-flex items-center gap-1 text-amber-600 text-xs">
                        <AlertTriangle size={12} /> {r.conflict_type}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-red-500">{r.error || '-'}</td>
                  <td className="px-4 py-3 text-sm text-amber-600">{r.differences || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

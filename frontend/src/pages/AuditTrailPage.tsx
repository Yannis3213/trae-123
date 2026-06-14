import { useEffect, useState, useCallback } from 'react'
import { api } from '@/api/client'
import type { ProcessRecord } from '@/types'
import { User, Wrench, Shield, Search, Loader2, Filter } from 'lucide-react'

function getRoleIcon(role: string) {
  switch (role) {
    case 'inspector': return User
    case 'engineer': return Wrench
    case 'manager': return Shield
    default: return User
  }
}

function getRoleColor(role: string) {
  switch (role) {
    case 'inspector': return 'text-blue-600 bg-blue-50 border-blue-200'
    case 'engineer': return 'text-amber-600 bg-amber-50 border-amber-200'
    case 'manager': return 'text-emerald-600 bg-emerald-50 border-emerald-200'
    default: return 'text-slate-600 bg-slate-50 border-slate-200'
  }
}

const actionLabels: Record<string, string> = {
  create: '创建',
  approve: '审核通过',
  return: '退回',
  sync: '归档同步',
  resubmit: '重新提交',
}

export function AuditTrailPage() {
  const [records, setRecords] = useState<ProcessRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [filterOrderId, setFilterOrderId] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [filterAction, setFilterAction] = useState('')
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')

  const pageSize = 20

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.getAuditTrail({
        order_id: filterOrderId || undefined,
        role: filterRole || undefined,
        action: filterAction || undefined,
        start_date: filterStartDate || undefined,
        end_date: filterEndDate || undefined,
        page,
        page_size: pageSize,
      })
      setRecords(res.data)
      setTotal(res.total)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [filterOrderId, filterRole, filterAction, filterStartDate, filterEndDate, page])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="p-6">
      <h2 className="text-xl font-bold text-slate-800 mb-6">审计轨迹</h2>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">×</button>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Filter size={16} className="text-slate-400" />
          <span className="text-sm font-medium text-slate-700">筛选条件</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              placeholder="订单 ID"
              value={filterOrderId}
              onChange={(e) => { setFilterOrderId(e.target.value); setPage(1) }}
              className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>
          <select
            value={filterRole}
            onChange={(e) => { setFilterRole(e.target.value); setPage(1) }}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          >
            <option value="">全部角色</option>
            <option value="inspector">巡检员</option>
            <option value="engineer">工程师</option>
            <option value="manager">负责人</option>
          </select>
          <select
            value={filterAction}
            onChange={(e) => { setFilterAction(e.target.value); setPage(1) }}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          >
            <option value="">全部操作</option>
            <option value="create">创建</option>
            <option value="approve">审核通过</option>
            <option value="return">退回</option>
            <option value="sync">归档同步</option>
            <option value="resubmit">重新提交</option>
          </select>
          <input
            type="date"
            value={filterStartDate}
            onChange={(e) => { setFilterStartDate(e.target.value); setPage(1) }}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          />
          <input
            type="date"
            value={filterEndDate}
            onChange={(e) => { setFilterEndDate(e.target.value); setPage(1) }}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-slate-400" size={24} />
          <span className="ml-2 text-slate-500">加载中...</span>
        </div>
      ) : records.length === 0 ? (
        <div className="flex items-center justify-center py-20 text-slate-400">暂无数据</div>
      ) : (
        <div className="space-y-3">
          {records.map((record) => {
            const RoleIcon = getRoleIcon(record.role)
            const colorClass = getRoleColor(record.role)
            return (
              <div
                key={record.id}
                className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex items-start gap-4"
              >
                <div className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${colorClass}`}>
                  <RoleIcon size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-slate-800">{record.handler}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colorClass}`}>
                      {actionLabels[record.action] || record.action}
                    </span>
                  </div>
                  {record.remark && (
                    <p className="text-sm text-slate-500 mb-1">{record.remark}</p>
                  )}
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span>
                      {record.from_status || '-'} → {record.to_status}
                    </span>
                    <span>v{record.version_from} → v{record.version_to}</span>
                  </div>
                </div>
                <div className="text-xs text-slate-400 shrink-0">{record.created_at}</div>
              </div>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-6">
          <span className="text-sm text-slate-500">
            共 {total} 条记录，第 {page}/{totalPages} 页
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 border border-slate-300 rounded text-sm disabled:opacity-40 hover:bg-slate-50"
            >
              上一页
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 border border-slate-300 rounded text-sm disabled:opacity-40 hover:bg-slate-50"
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

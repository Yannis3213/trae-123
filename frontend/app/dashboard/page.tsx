"use client"

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  FileText,
  Clock,
  AlertTriangle,
  CheckCircle,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react'
import clsx from 'clsx'
import Layout from '@/components/Layout'
import StatusBadge from '@/components/StatusBadge'
import CategoryBadge from '@/components/CategoryBadge'
import { getInspections, getStatistics } from '@/lib/api'
import { getUser, hasRole } from '@/lib/auth'
import type {
  InspectionStatus,
  InspectionStatistics,
  InspectionSummaryResponse,
  DataCategory,
  ActionInfo,
} from '@/types'
import { categoryLabel, stepLabel } from '@/types'

type TabKey = InspectionStatus

const TABS: { key: TabKey; label: string }[] = [
  { key: 'pending_sign', label: '待签收' },
  { key: 'exception_return', label: '异常回传' },
  { key: 'sign_completed', label: '签收完成' },
]

const CATEGORY_ORDER: DataCategory[] = [
  'smooth',
  'missing_material',
  'timeout',
  'return_correction',
  'status_conflict',
]

const CATEGORY_COLORS: Record<DataCategory, string> = {
  smooth: 'text-green-600',
  missing_material: 'text-yellow-600',
  timeout: 'text-orange-600',
  return_correction: 'text-purple-600',
  status_conflict: 'text-red-600',
}

function getQueryParam(key: string): string | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  return params.get(key)
}

function updateQuery(params: Record<string, string | number | undefined>) {
  if (typeof window === 'undefined') return
  const sp = new URLSearchParams(window.location.search)
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === '') {
      sp.delete(k)
    } else {
      sp.set(k, String(v))
    }
  })
  const qs = sp.toString()
  const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname
  window.history.replaceState({}, '', newUrl)
}

function filterActionsByRole(actions: ActionInfo[], role: string): ActionInfo[] {
  return actions.filter((a) => a.required_role === role)
}

export default function DashboardPage() {
  const router = useRouter()
  const [statistics, setStatistics] = useState<InspectionStatistics | null>(null)
  const [inspections, setInspections] = useState<InspectionSummaryResponse[]>([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [activeTab, setActiveTab] = useState<TabKey>('pending_sign')
  const [mounted, setMounted] = useState(false)

  const user = getUser()
  const isClerk = hasRole('clerk')
  const isSupervisor = hasRole('supervisor')
  const isStationChief = hasRole('station_chief')

  useEffect(() => {
    setMounted(true)
    const status = getQueryParam('status') as TabKey | null
    const pageParam = getQueryParam('page')
    if (status && TABS.some((t) => t.key === status)) {
      setActiveTab(status)
    }
    if (pageParam) {
      const p = parseInt(pageParam, 10)
      if (!isNaN(p) && p >= 1) setPage(p)
    }
  }, [])

  const loadStatistics = useCallback(async () => {
    try {
      const data = await getStatistics()
      setStatistics(data)
    } catch (err) {
      console.error('Failed to load statistics:', err)
    }
  }, [])

  const loadInspections = useCallback(async () => {
    if (!mounted) return
    setLoading(true)
    try {
      const data = await getInspections({
        status: activeTab,
        page,
        page_size: pageSize,
        search: search || undefined,
      })
      setInspections(data.items)
      setTotal(data.total)
    } catch (err) {
      console.error('Failed to load inspections:', err)
    } finally {
      setLoading(false)
    }
  }, [activeTab, page, pageSize, search, mounted])

  useEffect(() => {
    loadStatistics()
  }, [loadStatistics])

  useEffect(() => {
    if (mounted) loadInspections()
  }, [loadInspections, mounted])

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab)
    setPage(1)
    updateQuery({ status: tab, page: 1 })
  }

  const handleSearch = () => {
    setSearch(searchInput)
    setPage(1)
    updateQuery({ page: 1 })
  }

  const handlePageChange = (newPage: number) => {
    setPage(newPage)
    updateQuery({ page: newPage })
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <Layout>
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={<FileText className="h-6 w-6" />}
            label="总数"
            value={statistics?.total ?? 0}
            bgColor="bg-blue-50"
            iconColor="text-blue-600"
          />
          <StatCard
            icon={<Clock className="h-6 w-6" />}
            label="待签收"
            value={statistics?.pending_sign ?? 0}
            bgColor="bg-yellow-50"
            iconColor="text-yellow-600"
          />
          <StatCard
            icon={<AlertTriangle className="h-6 w-6" />}
            label="异常回传"
            value={statistics?.exception_return ?? 0}
            bgColor="bg-red-50"
            iconColor="text-red-600"
          />
          <StatCard
            icon={<CheckCircle className="h-6 w-6" />}
            label="签收完成"
            value={statistics?.sign_completed ?? 0}
            bgColor="bg-green-50"
            iconColor="text-green-600"
          />
        </div>

        {statistics && (
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-medium text-gray-700 mb-3">数据类别统计</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {CATEGORY_ORDER.map((cat) => (
                <div key={cat} className="flex flex-col items-center">
                  <span
                    className={clsx('text-2xl font-bold', CATEGORY_COLORS[cat])}
                  >
                    {statistics.by_category[categoryLabel(cat)] ??
                      statistics.by_category[cat] ??
                      0}
                  </span>
                  <span className="text-xs text-gray-500 mt-1">
                    {categoryLabel(cat)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200">
          <div className="border-b border-gray-200">
            <div className="flex flex-wrap items-center justify-between gap-4 p-4">
              <nav className="flex space-x-1">
                {TABS.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => handleTabChange(tab.key)}
                    className={clsx(
                      'px-4 py-2 text-sm font-medium rounded-md transition-colors',
                      activeTab === tab.key
                        ? 'bg-blue-100 text-blue-700'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                    )}
                  >
                    {tab.label}
                    {statistics && (
                      <span className="ml-2 text-xs text-gray-500">
                        (
                        {tab.key === 'pending_sign'
                          ? statistics.pending_sign
                          : tab.key === 'exception_return'
                          ? statistics.exception_return
                          : statistics.sign_completed}
                        )
                      </span>
                    )}
                  </button>
                ))}
              </nav>
              <div className="flex items-center space-x-2">
                <div className="relative">
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="按单位名称或批次号搜索"
                    className="w-64 pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                </div>
                <button
                  onClick={handleSearch}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
                >
                  搜索
                </button>
                {isClerk && (
                  <button
                    onClick={() => router.push('/inspections/new')}
                    className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    新建检查单
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {[
                    '批次号',
                    '单位名称',
                    '数据类别',
                    '状态',
                    '办理阶段',
                    '当前待办人',
                    '创建时间',
                    '操作',
                  ].map((header) => (
                    <th
                      key={header}
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-sm text-gray-500"
                    >
                      加载中...
                    </td>
                  </tr>
                ) : inspections.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-sm text-gray-500"
                    >
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  inspections.map((item) => {
                    const myActions = user
                      ? filterActionsByRole(item.available_actions, user.role)
                      : []
                    const stepStyle = stepLabel(item.current_step)

                    return (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                          {item.batch_no}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {item.unit_name}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <CategoryBadge category={item.data_category} />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={clsx(
                              'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
                              stepStyle.color
                            )}
                          >
                            {stepStyle.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {item.current_assignee?.role_display || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {new Date(item.created_at).toLocaleString('zh-CN')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm space-x-2">
                          <button
                            onClick={() =>
                              router.push(`/inspections/${item.id}`)
                            }
                            className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            查看
                          </button>
                          {myActions.length > 0 && (
                            <button
                              onClick={() =>
                                router.push(`/inspections/${item.id}`)
                              }
                              className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-green-600 bg-green-50 rounded-md hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-green-500"
                            >
                              办理
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 0 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
              <div className="text-sm text-gray-500">
                共 {total} 条，第 {page} / {totalPages} 页
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                  className={clsx(
                    'inline-flex items-center px-3 py-2 text-sm font-medium rounded-md',
                    page <= 1
                      ? 'text-gray-400 bg-gray-100 cursor-not-allowed'
                      : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
                  )}
                >
                  <ChevronLeft className="h-4 w-4" />
                  上一页
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum: number
                  if (totalPages <= 5) {
                    pageNum = i + 1
                  } else if (page <= 3) {
                    pageNum = i + 1
                  } else if (page >= totalPages - 2) {
                    pageNum = totalPages - 4 + i
                  } else {
                    pageNum = page - 2 + i
                  }
                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={clsx(
                        'px-3 py-2 text-sm font-medium rounded-md',
                        page === pageNum
                          ? 'bg-blue-600 text-white'
                          : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
                      )}
                    >
                      {pageNum}
                    </button>
                  )
                })}
                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= totalPages}
                  className={clsx(
                    'inline-flex items-center px-3 py-2 text-sm font-medium rounded-md',
                    page >= totalPages
                      ? 'text-gray-400 bg-gray-100 cursor-not-allowed'
                      : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
                  )}
                >
                  下一页
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}

interface StatCardProps {
  icon: React.ReactNode
  label: string
  value: number
  bgColor: string
  iconColor: string
}

function StatCard({ icon, label, value, bgColor, iconColor }: StatCardProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex items-center">
        <div className={clsx('p-3 rounded-lg', bgColor)}>
          <div className={iconColor}>{icon}</div>
        </div>
        <div className="ml-4">
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
        </div>
      </div>
    </div>
  )
}

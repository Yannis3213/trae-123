'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Search,
  RefreshCw,
} from 'lucide-react'
import ProtectedRoute from '@/components/ProtectedRoute'
import Layout from '@/components/Layout'
import QuoteList from '@/components/QuoteList'
import EvidenceSummary from '@/components/EvidenceSummary'
import BatchOperation from '@/components/BatchOperation'
import { quotesApi } from '@/lib/api'
import type { RepairQuote, QuoteStatus } from '@/types'

type TabKey = 'pending' | 'returned' | 'completed'

const COMPLETED_STATUSES: QuoteStatus[] = ['audited', 'completed', 'archived']

const TABS: { key: TabKey; label: string; icon: typeof Clock; statuses: QuoteStatus[] }[] = [
  { key: 'pending', label: '待签收', icon: Clock, statuses: ['pending_review'] },
  { key: 'returned', label: '异常回传', icon: AlertTriangle, statuses: ['returned'] },
  { key: 'completed', label: '签收完成', icon: CheckCircle2, statuses: COMPLETED_STATUSES },
]

export default function DashboardPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<TabKey>('pending')
  const [quotes, setQuotes] = useState<RepairQuote[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectedQuote, setSelectedQuote] = useState<RepairQuote | null>(null)
  const [stats, setStats] = useState({ pending: 0, returned: 0, completed: 0 })

  const fetchQuotes = useCallback(async () => {
    setLoading(true)
    try {
      const currentTab = TABS.find((t) => t.key === activeTab)!
      const allItems: RepairQuote[] = []
      let totalCount = 0

      for (const status of currentTab.statuses) {
        const response = await quotesApi.list({
          page,
          page_size: pageSize,
          status,
          keyword: keyword || undefined,
        })
        if (response.data.code === 0) {
          allItems.push(...response.data.data.items)
          totalCount += response.data.data.total
        }
      }

      allItems.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

      setQuotes(allItems)
      setTotal(totalCount)

      if (allItems.length > 0 && !selectedQuote) {
        setSelectedQuote(allItems[0])
      }
    } catch (e) {
      console.error('获取报价单列表失败', e)
    } finally {
      setLoading(false)
    }
  }, [activeTab, page, pageSize, keyword, selectedQuote])

  const fetchStats = useCallback(async () => {
    try {
      const response = await quotesApi.getStatistics()
      if (response.data.code === 0) {
        const data = response.data.data
        setStats({
          pending: data['pending_review'] || 0,
          returned: data['returned'] || 0,
          completed: (data['audited'] || 0) + (data['completed'] || 0) + (data['archived'] || 0),
        })
      }
    } catch (e) {
      console.error('获取统计失败', e)
    }
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    fetchQuotes()
  }, [fetchQuotes])

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab)
    setPage(1)
    setSelectedIds(new Set())
    setSelectedQuote(null)
  }

  const handleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleSelectAll = () => {
    if (quotes.every((q) => selectedIds.has(q.id))) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(quotes.map((q) => q.id)))
    }
  }

  const handleClearSelection = () => {
    setSelectedIds(new Set())
  }

  const handleQuoteClick = (id: string) => {
    const quote = quotes.find((q) => q.id === id)
    if (quote) {
      setSelectedQuote(quote)
    }
  }

  const handleViewDetail = () => {
    if (selectedQuote) {
      router.push(`/dashboard/${selectedQuote.id}`)
    }
  }

  return (
    <ProtectedRoute>
      <Layout>
        <div className="space-y-6 pb-20">
          <div>
            <h1 className="text-xl font-bold text-gray-900">维修服务平台-批量导入后校验维修报价单系统</h1>
            <p className="text-sm text-gray-500 mt-1">维修报价单队列管理与证据校验</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="待签收"
              value={stats.pending}
              icon={Clock}
              color="yellow"
              active={activeTab === 'pending'}
              onClick={() => handleTabChange('pending')}
            />
            <StatCard
              label="异常回传"
              value={stats.returned}
              icon={AlertTriangle}
              color="red"
              active={activeTab === 'returned'}
              onClick={() => handleTabChange('returned')}
            />
            <StatCard
              label="签收完成"
              value={stats.completed}
              icon={CheckCircle2}
              color="green"
              active={activeTab === 'completed'}
              onClick={() => handleTabChange('completed')}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 h-[calc(100vh-320px)] min-h-[600px]">
            <div className="lg:col-span-3 bg-white rounded-xl border border-gray-200 p-4 flex flex-col">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
                  {TABS.map((tab) => {
                    const Icon = tab.icon
                    return (
                      <button
                        key={tab.key}
                        onClick={() => handleTabChange(tab.key)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                          activeTab === tab.key
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {tab.label}
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      value={keyword}
                      onChange={(e) => {
                        setKeyword(e.target.value)
                        setPage(1)
                      }}
                      placeholder="搜索报价单号、客户..."
                      className="pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg w-56 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <button
                    onClick={() => fetchQuotes()}
                    className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <QuoteList
                quotes={quotes}
                loading={loading}
                total={total}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                selectedIds={selectedIds}
                onSelect={handleSelect}
                onSelectAll={handleSelectAll}
                onQuoteClick={handleQuoteClick}
                selectedQuoteId={selectedQuote?.id || null}
              />
            </div>

            <div className="lg:col-span-2 flex flex-col gap-4 overflow-y-auto">
              <EvidenceSummary quote={selectedQuote} />

              {selectedQuote && (
                <div className="bg-white rounded-xl border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">快速操作</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={handleViewDetail}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      <FileText className="w-4 h-4" />
                      查看详情
                    </button>
                    <button
                      onClick={() => fetchQuotes()}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <RefreshCw className="w-4 h-4" />
                      刷新
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <BatchOperation
            selectedQuotes={quotes.filter((q) => selectedIds.has(q.id))}
            onClearSelection={handleClearSelection}
            onSuccess={() => {
              setSelectedIds(new Set())
              fetchQuotes()
              fetchStats()
            }}
          />
        </div>
      </Layout>
    </ProtectedRoute>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  active,
  onClick,
}: {
  label: string
  value: number
  icon: typeof Clock
  color: 'yellow' | 'red' | 'green'
  active?: boolean
  onClick?: () => void
}) {
  const colorClasses = {
    yellow: {
      bg: 'bg-yellow-50',
      icon: 'text-yellow-600 bg-yellow-100',
      border: active ? 'border-yellow-400 ring-2 ring-yellow-200' : 'border-gray-200',
    },
    red: {
      bg: 'bg-red-50',
      icon: 'text-red-600 bg-red-100',
      border: active ? 'border-red-400 ring-2 ring-red-200' : 'border-gray-200',
    },
    green: {
      bg: 'bg-green-50',
      icon: 'text-green-600 bg-green-100',
      border: active ? 'border-green-400 ring-2 ring-green-200' : 'border-gray-200',
    },
  }[color]

  return (
    <button
      onClick={onClick}
      className={`p-5 bg-white rounded-xl border text-left transition-all hover:shadow-md ${colorClasses.border}`}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm text-gray-500 font-medium">{label}</div>
          <div className="text-3xl font-bold text-gray-900 mt-1">{value}</div>
        </div>
        <div className={`p-3 rounded-xl ${colorClasses.icon}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </button>
  )
}

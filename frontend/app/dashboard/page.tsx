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
  Upload,
  X,
  Loader2,
} from 'lucide-react'
import ProtectedRoute from '@/components/ProtectedRoute'
import Layout from '@/components/Layout'
import QuoteList from '@/components/QuoteList'
import EvidenceSummary from '@/components/EvidenceSummary'
import BatchOperation from '@/components/BatchOperation'
import ImportResultModal from '@/components/ImportResultModal'
import { quotesApi } from '@/lib/api'
import type { RepairQuote, QuoteStatus, ImportBatch, ImportItemResult, ImportQuoteItem } from '@/types'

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
  const [showImportModal, setShowImportModal] = useState(false)
  const [showImportResult, setShowImportResult] = useState(false)
  const [importLoading, setImportLoading] = useState(false)
  const [importFileName, setImportFileName] = useState('')
  const [importSource, setImportSource] = useState('offline')
  const [importBatch, setImportBatch] = useState<ImportBatch | null>(null)
  const [importResults, setImportResults] = useState<ImportItemResult[]>([])
  const [importItems, setImportItems] = useState<ImportQuoteItem[]>([
    {
      customer_name: '',
      phone: '',
      device_type: '',
      device_model: '',
      fault_desc: '',
      estimated_amount: 0,
      offline_ledger_no: '',
    },
  ])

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

  const handleOpenImport = () => {
    setImportFileName('')
    setImportSource('offline')
    setImportItems([
      {
        customer_name: '',
        phone: '',
        device_type: '',
        device_model: '',
        fault_desc: '',
        estimated_amount: 0,
        offline_ledger_no: '',
      },
    ])
    setShowImportModal(true)
  }

  const handleAddImportItem = () => {
    setImportItems((prev) => [
      ...prev,
      {
        customer_name: '',
        phone: '',
        device_type: '',
        device_model: '',
        fault_desc: '',
        estimated_amount: 0,
        offline_ledger_no: '',
      },
    ])
  }

  const handleRemoveImportItem = (index: number) => {
    if (importItems.length <= 1) {
      return
    }
    setImportItems((prev) => prev.filter((_, i) => i !== index))
  }

  const handleImportItemChange = (index: number, field: keyof ImportQuoteItem, value: string | number) => {
    setImportItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    )
  }

  const handleImportSubmit = async () => {
    if (!importFileName.trim()) {
      alert('请输入文件名')
      return
    }

    const validItems = importItems.filter((item) => item.customer_name.trim())
    if (validItems.length === 0) {
      alert('请至少填写一条有客户姓名的导入数据')
      return
    }

    setImportLoading(true)
    try {
      const response = await quotesApi.import({
        file_name: importFileName,
        source: importSource,
        items: validItems,
      })
      const { batch, results } = response.data.data
      setImportBatch(batch)
      setImportResults(results)
      setShowImportModal(false)
      setShowImportResult(true)
      await fetchQuotes()
      await fetchStats()
    } catch (e: any) {
      console.error('导入失败', e)
      alert(e?.response?.data?.message || '导入失败')
    } finally {
      setImportLoading(false)
    }
  }

  const handleImportResultClose = () => {
    setShowImportResult(false)
    setImportBatch(null)
    setImportResults([])
  }

  return (
    <ProtectedRoute>
      <Layout>
        <div className="space-y-6 pb-20">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl font-bold text-gray-900">维修服务平台-批量导入后校验维修报价单系统</h1>
              <p className="text-sm text-gray-500 mt-1">维修报价单队列管理与证据校验</p>
            </div>
            <button
              onClick={handleOpenImport}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Upload className="w-4 h-4" />
              导入报价单
            </button>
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

        {showImportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-gray-100 flex-shrink-0">
                <h3 className="text-lg font-semibold text-gray-900">导入报价单</h3>
                <button
                  onClick={() => setShowImportModal(false)}
                  className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      文件名
                    </label>
                    <input
                      type="text"
                      value={importFileName}
                      onChange={(e) => setImportFileName(e.target.value)}
                      placeholder="请输入文件名，如：报价单202401.xlsx"
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      数据来源
                    </label>
                    <select
                      value={importSource}
                      onChange={(e) => setImportSource(e.target.value)}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm bg-white"
                    >
                      <option value="offline">离线台导入</option>
                      <option value="excel">Excel 导入</option>
                      <option value="other">其他来源</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-sm font-medium text-gray-700">
                      导入条目
                    </label>
                    <button
                      onClick={handleAddImportItem}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      <span className="text-base leading-none">+</span>
                      添加一条
                    </button>
                  </div>
                  <div className="border border-gray-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-3 py-2 text-left font-medium text-gray-500 w-12">#</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">客户姓名</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">手机号</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">设备类型</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">设备型号</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">故障描述</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">预估金额</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500">离线台账号</th>
                            <th className="px-3 py-2 text-left font-medium text-gray-500 w-16">操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {importItems.map((item, index) => (
                            <tr key={index} className="hover:bg-gray-50">
                              <td className="px-3 py-2 text-gray-500">{index + 1}</td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.customer_name}
                                  onChange={(e) =>
                                    handleImportItemChange(index, 'customer_name', e.target.value)
                                  }
                                  placeholder="请输入"
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.phone}
                                  onChange={(e) =>
                                    handleImportItemChange(index, 'phone', e.target.value)
                                  }
                                  placeholder="请输入"
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.device_type}
                                  onChange={(e) =>
                                    handleImportItemChange(index, 'device_type', e.target.value)
                                  }
                                  placeholder="请输入"
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.device_model}
                                  onChange={(e) =>
                                    handleImportItemChange(index, 'device_model', e.target.value)
                                  }
                                  placeholder="请输入"
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.fault_desc}
                                  onChange={(e) =>
                                    handleImportItemChange(index, 'fault_desc', e.target.value)
                                  }
                                  placeholder="请输入"
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  value={item.estimated_amount || ''}
                                  onChange={(e) =>
                                    handleImportItemChange(
                                      index,
                                      'estimated_amount',
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  placeholder="0"
                                  className="w-24 px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.offline_ledger_no}
                                  onChange={(e) =>
                                    handleImportItemChange(index, 'offline_ledger_no', e.target.value)
                                  }
                                  placeholder="请输入"
                                  className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <button
                                  onClick={() => handleRemoveImportItem(index)}
                                  disabled={importItems.length <= 1}
                                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    共 {importItems.length} 条数据，提交时将只导入有客户姓名的条目
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-100 flex-shrink-0">
                <button
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleImportSubmit}
                  disabled={importLoading || !importFileName.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {importLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  开始导入
                </button>
              </div>
            </div>
          </div>
        )}

        <ImportResultModal
          open={showImportResult}
          onClose={handleImportResultClose}
          batch={importBatch}
          results={importResults}
        />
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

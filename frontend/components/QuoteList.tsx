'use client'

import { useState, useEffect } from 'react'
import { Search, ChevronLeft, ChevronRight, Filter, Loader2 } from 'lucide-react'
import QuoteCard from './QuoteCard'
import type { RepairQuote, QuoteStatus } from '@/types'

interface QuoteListProps {
  quotes: RepairQuote[]
  loading: boolean
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  selectedIds: Set<string>
  onSelect: (id: string) => void
  onSelectAll: () => void
  onQuoteClick: (id: string) => void
  selectedQuoteId: string | null
}

export default function QuoteList({
  quotes,
  loading,
  total,
  page,
  pageSize,
  onPageChange,
  selectedIds,
  onSelect,
  onSelectAll,
  onQuoteClick,
  selectedQuoteId,
}: QuoteListProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const allSelected = quotes.length > 0 && quotes.every((q) => selectedIds.has(q.id))

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (quotes.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <Filter className="w-12 h-12 mx-auto mb-2 opacity-50" />
        <p>暂无报价单数据</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-1 mb-3">
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={onSelectAll}
            className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
          />
          全选当前页
        </label>
        <span className="text-sm text-gray-500">
          共 {total} 条
        </span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {quotes.map((quote) => (
          <QuoteCard
            key={quote.id}
            quote={quote}
            selected={selectedIds.has(quote.id)}
            onSelect={onSelect}
            onClick={onQuoteClick}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
          <div className="text-sm text-gray-500">
            第 {page} / {totalPages} 页
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1 px-2">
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
                    onClick={() => onPageChange(pageNum)}
                    className={`w-8 h-8 text-sm rounded-lg transition-colors ${
                      page === pageNum
                        ? 'bg-blue-600 text-white'
                        : 'hover:bg-gray-100 text-gray-700'
                    }`}
                  >
                    {pageNum}
                  </button>
                )
              })}
            </div>
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

'use client'

import { X, CheckCircle, XCircle, FileText, Database, Upload } from 'lucide-react'
import type { ImportItemResult, ImportBatch } from '@/types'

interface ImportResultModalProps {
  open: boolean
  onClose: () => void
  batch: ImportBatch | null
  results: ImportItemResult[]
}

export default function ImportResultModal({ open, onClose, batch, results }: ImportResultModalProps) {
  if (!open) return null

  const successCount = results.filter((r) => r.success).length
  const failCount = results.filter((r) => !r.success).length

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <Upload className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">导入结果</h3>
              {batch?.batch_no && (
                <p className="text-sm text-gray-500 mt-0.5">批次号：{batch.batch_no}</p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-gray-50 rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-gray-900">{results.length}</div>
              <div className="text-sm text-gray-500 mt-1">总数量</div>
            </div>
            <div className="bg-green-50 rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-green-600">{successCount}</div>
              <div className="text-sm text-gray-500 mt-1">成功</div>
            </div>
            <div className="bg-red-50 rounded-xl p-4 text-center">
              <div className="text-2xl font-bold text-red-600">{failCount}</div>
              <div className="text-sm text-gray-500 mt-1">失败</div>
            </div>
          </div>

          {batch && (
            <div className="bg-gray-50 rounded-xl p-4 mb-6">
              <div className="text-sm font-medium text-gray-900 mb-3">批次信息</div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {batch.source && (
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-gray-400" />
                    <span className="text-gray-500">来源：</span>
                    <span className="text-gray-900">{batch.source}</span>
                  </div>
                )}
                {batch.file_name && (
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-gray-400" />
                    <span className="text-gray-500">文件名：</span>
                    <span className="text-gray-900">{batch.file_name}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div>
            <div className="text-sm font-medium text-gray-900 mb-3">导入明细</div>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-gray-500 w-16">序号</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-500">离线台账号</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-500 w-20">状态</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-500">失败原因</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {results.map((item) => (
                    <tr key={item.index} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-600">{item.index}</td>
                      <td className="px-4 py-3 text-gray-900 font-medium">{item.offline_ledger_no}</td>
                      <td className="px-4 py-3">
                        {item.success ? (
                          <span className="inline-flex items-center gap-1 text-green-600">
                            <CheckCircle className="w-4 h-4" />
                            成功
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-600">
                            <XCircle className="w-4 h-4" />
                            失败
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {item.success ? (
                          '-'
                        ) : (
                          <div className="space-y-2">
                            <div>{item.message}</div>
                            {item.diff_fields && item.diff_fields.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {item.diff_fields.map((field) => (
                                  <span
                                    key={field}
                                    className="inline-flex items-center px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 rounded-full"
                                  >
                                    {field}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end p-6 border-t border-gray-100 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  )
}

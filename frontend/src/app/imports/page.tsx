'use client'

import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import AppLayout from '@/components/AppLayout'
import {
  BatchImport, apiRequest, IMPORT_STATUS_COLORS } from '@/lib/api'

export default function ImportsPage() {
  const [imports, setImports] = useState<BatchImport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState<any>(null)
  const [templateInfo, setTemplateInfo] = useState<any>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchData = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await apiRequest<BatchImport[]>('/api/imports/')
      setImports(response.data)
    } catch (err: any) {
      setError(err.message || '获取批量导入记录失败')
    } finally {
      setLoading(false)
    }
  }

  const fetchTemplate = async () => {
    try {
      const response = await apiRequest<any>('/api/imports/template')
      setTemplateInfo(response.data)
    } catch (err: any) {
      console.error('获取模板信息失败', err)
    }
  }

  useEffect(() => {
    fetchData()
    fetchTemplate()
  }, [])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      uploadFile(file)
    }
  }

  const uploadFile = async (file: File) => {
    setUploading(true)
    setUploadError('')
    setUploadSuccess(null)

    const formData = new FormData()
    formData.append('file', file)

    try {
      const token = localStorage.getItem('auth_token')
      const response = await fetch('http://localhost:8004/api/imports/batch', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || data.message || '上传失败')
      }

      setUploadSuccess(data.data)
      fetchData()
    } catch (err: any) {
        setUploadError(err.message || '文件上传失败')
      } finally {
        setUploading(false)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">批量导入退货入库单</h2>
          <p className="mt-1 text-sm text-gray-500">
            通过 Excel 文件批量导入退货入库单，系统将自动校验并记录审计
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">上传 Excel 文件</h3>

          <div
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition ${
              uploading ? 'opacity-50 cursor-not-allowed' : 'hover:border-blue-400 hover:bg-blue-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
            />
            <div className="text-5xl mb-3">📤</div>
            <p className="text-sm font-medium text-gray-900">
              {uploading ? '正在处理文件...' : '点击或拖拽文件到此处上传'}
            </p>
            <p className="text-xs text-gray-500 mt-2">支持 .xlsx, .xls 格式</p>
          </div>

          {uploadError && (
            <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {uploadError}
            </div>
          )}

          {uploadSuccess && (
            <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">✅</span>
                <div>
                  <div className="font-medium text-green-800">导入完成</div>
                  <div className="text-sm text-green-700 mt-1">
                    批次号：<span className="font-mono">{uploadSuccess.batch_no}</span>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div className="bg-white border border-gray-100 rounded-lg p-3 text-center">
                  <div className="text-xs text-gray-500">总计</div>
                  <div className="text-2xl font-bold text-gray-900">{uploadSuccess.total_count}</div>
                </div>
                <div className="bg-white border border-gray-100 rounded-lg p-3 text-center">
                  <div className="text-xs text-green-600">成功</div>
                  <div className="text-2xl font-bold text-green-700">{uploadSuccess.success_count}</div>
                </div>
                <div className="bg-white border border-gray-100 rounded-lg p-3 text-center">
                  <div className="text-xs text-red-600">失败</div>
                  <div className="text-2xl font-bold text-red-700">{uploadSuccess.failed_count}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${IMPORT_STATUS_COLORS[uploadSuccess.status]}`}>
                  {uploadSuccess.status}
                </span>
                {(uploadSuccess.status === '部分成功' || uploadSuccess.status === '失败') && (
                  <span className="text-sm text-gray-500">
                    请在下方列表中查看完整审计详情
                  </span>
                )}
              </div>
            </div>
          )}

          {templateInfo && (
            <div className="mt-6 pt-6 border-t border-gray-100">
              <h4 className="text-sm font-medium text-gray-700 mb-3">📋 Excel 模板格式</h4>
              <div className="bg-gray-50 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-100">
                    <tr>
                      {templateInfo.headers?.map((h: string, i: number) => (
                        <th key={i} className="px-4 py-2 text-left text-xs font-medium text-gray-600">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">RT20260601001</td>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">示例客户</td>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">示例产品</td>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">SKU-001</td>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">10</td>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">质量问题</td>
                      <td className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">正常</td>
                    </tr>
                  </tbody>
                  </table>
              </div>
              <p className="mt-3 text-xs text-gray-500">
                单据类型可选值：{templateInfo.order_types?.join('、')}
              </p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-gray-900">批量导入记录</h3>
          </div>

          {error && (
            <div className="mx-6 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    批次号
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    文件名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    总计
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    成功
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    失败
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    导入人
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    导入时间
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-gray-500">
                      加载中...
                    </td>
                  </tr>
                ) : imports.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-gray-500">
                      暂无批量导入记录
                    </td>
                  </tr>
                ) : (
                  imports.map((imp) => (
                    <tr key={imp.id} className="hover:bg-gray-50 transition">
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm font-medium text-gray-900">
                          {imp.batch_no}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {imp.file_name}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${IMPORT_STATUS_COLORS[imp.status]}`}
                        >
                          {imp.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center text-sm text-gray-900 font-medium">
                        {imp.total_count}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-sm font-medium text-green-600">
                          {imp.success_count}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-sm font-medium text-red-600">
                          {imp.failed_count}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {imp.imported_by_name}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {new Date(imp.imported_at).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link
                          href={`/imports/${imp.id}`}
                          className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                        >
                          查看审计详情 →
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

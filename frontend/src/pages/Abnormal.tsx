import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAuth } from '../App'
import { recordApi } from '../lib/api'
import type { ImmunizationRecord } from '../lib/types'
import {
  STATUS_LABELS,
  STAGE_LABELS,
  WARNING_LABELS,
} from '../lib/types'

function AbnormalRecords() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [records, setRecords] = useState<ImmunizationRecord[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) {
      navigate({ to: '/' })
      return
    }
    loadAbnormalRecords()
  }, [user, navigate])

  const loadAbnormalRecords = async () => {
    try {
      const result = await recordApi.getAbnormalList()
      setRecords(result)
    } catch (error) {
      console.error('加载异常记录失败:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">加载中...</div>
      </div>
    )
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending_correction':
        return 'bg-yellow-100 text-yellow-800'
      case 'reviewing':
        return 'bg-blue-100 text-blue-800'
      case 'completed':
        return 'bg-green-100 text-green-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getWarningColor = (level: string) => {
    switch (level) {
      case 'normal':
        return 'bg-green-100 text-green-800'
      case 'approaching':
        return 'bg-yellow-100 text-yellow-800'
      case 'overdue':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getAbnormalTag = (record: ImmunizationRecord) => {
    const tags: string[] = []
    if (record.material_shortage) tags.push('缺料')
    if (record.timeout) tags.push('超时')
    if (record.is_abnormal && !record.material_shortage && !record.timeout)
      tags.push('异常')
    return tags
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">异常记录</h1>
        <p className="text-gray-500 mt-1">快速查看所有异常免疫记录</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-sm text-red-600">异常记录总数</p>
          <p className="text-2xl font-bold text-red-700 mt-1">{records.length}</p>
        </div>
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
          <p className="text-sm text-yellow-700">缺料异常</p>
          <p className="text-2xl font-bold text-yellow-800 mt-1">
            {records.filter((r) => r.material_shortage).length}
          </p>
        </div>
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
          <p className="text-sm text-orange-700">超时异常</p>
          <p className="text-2xl font-bold text-orange-800 mt-1">
            {records.filter((r) => r.timeout).length}
          </p>
        </div>
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
          <p className="text-sm text-purple-700">其他异常</p>
          <p className="text-2xl font-bold text-purple-800 mt-1">
            {records.filter((r) => r.is_abnormal && !r.material_shortage && !r.timeout).length}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">异常记录列表</h2>
        </div>
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                记录编号
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                疫苗类型
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                异常类型
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                当前阶段
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                状态
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                预警
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                操作
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-100">
            {records.map((record) => (
              <tr key={record.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                  {record.record_no}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                  {record.vaccine_type}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex flex-wrap gap-1">
                    {getAbnormalTag(record).map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded-full"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                  {STAGE_LABELS[record.current_stage]}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span
                    className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(
                      record.status
                    )}`}
                  >
                    {STATUS_LABELS[record.status]}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span
                    className={`px-2 py-1 text-xs font-medium rounded-full ${getWarningColor(
                      record.warning_level
                    )}`}
                  >
                    {WARNING_LABELS[record.warning_level]}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm">
                  <button
                    onClick={() =>
                      navigate({ to: `/records/$id`, params: { id: record.id.toString() } })
                    }
                    className="text-blue-600 hover:text-blue-800 font-medium"
                  >
                    查看详情
                  </button>
                </td>
              </tr>
            ))}
            {records.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                  暂无异常记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {records.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6">
          <h3 className="font-medium text-yellow-800 mb-2">处理提示</h3>
          <ul className="text-sm text-yellow-700 space-y-1">
            <li>• 缺料异常：请及时补充疫苗库存，完成剩余接种</li>
            <li>• 超时异常：请尽快完成补正并提交审核</li>
            <li>• 其他异常：请详细记录异常原因和处理措施</li>
          </ul>
        </div>
      )}
    </div>
  )
}

export default AbnormalRecords

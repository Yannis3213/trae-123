import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAuth } from '../App'
import { recordApi, validateRecord } from '../lib/api'
import type { ImmunizationRecord } from '../lib/types'
import {
  STATUS_LABELS,
  STAGE_LABELS,
  WARNING_LABELS,
} from '../lib/types'

function RecordsList() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const search = useSearch({ from: "/records" })
  const statusFilter = (search as any).status || "all"
  const [records, setRecords] = useState<ImmunizationRecord[]>([])
  const [loading, setLoading] = useState(true)

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) {
      navigate({ to: '/' })
      return
    }
    loadRecords()
  }, [user, navigate, (search as any).status])

  const loadRecords = async () => {
    try {
      const params: { status?: string; role?: string; page_size?: number } = {
        role: user?.role,
        page_size: 100,
      }
      if (statusFilter !== 'all') {
        params.status = statusFilter
      }
      const result = await recordApi.getList(params)
      setRecords(result.list)
    } catch (error) {
      console.error('加载记录失败:', error)
    } finally {
      setLoading(false)
    }
  }

  const generateRecordNo = () => {
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0')
    return `REC${year}${month}${random}`
  }

  const handleCreateRecord = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setCreateError(null)

    const formData = new FormData(e.currentTarget)
    const data = {
      record_no: generateRecordNo(),
      vaccine_type: formData.get('vaccine_type') as string,
      vaccine_batch: formData.get('vaccine_batch') as string,
      animal_type: formData.get('animal_type') as string,
      animal_count: parseInt(formData.get('animal_count') as string),
      inoculation_date: formData.get('inoculation_date') as string,
      operator: formData.get('operator') as string,
      due_date: formData.get('due_date') as string,
    }

    const validationError = validateRecord({
      animal_count: data.animal_count,
      vaccine_batch: data.vaccine_batch,
      inoculation_date: data.inoculation_date,
    })
    if (validationError) {
      setCreateError(validationError)
      return
    }

    try {
      await recordApi.create(data)
      setShowCreateModal(false)
      loadRecords()
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : '创建失败')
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

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">免疫记录</h1>
          <p className="text-gray-500 mt-1">
            {user?.role === 'registrar'
              ? '查看和管理您创建的免疫记录'
              : user?.role === 'auditor'
              ? '审核待处理的免疫记录'
              : '查看和复核所有免疫记录'}
          </p>
        </div>
        {user?.role === 'registrar' && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
          >
            + 创建记录
          </button>
        )}
      </div>

      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-2">
          <span className="text-sm text-gray-500">状态筛选：</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              const newStatus = e.target.value
              navigate({ 
                to: "/records", 
                search: newStatus === "all" ? {} : { status: newStatus } 
              })
            }}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">全部</option>
            <option value="pending_correction">待补正</option>
            <option value="reviewing">复核中</option>
            <option value="completed">办结</option>
          </select>
        </div>
        <div className="text-sm text-gray-500">
          共 {records.length} 条记录
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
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
                动物类型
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
                登记员
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                审核主管
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                场长复核
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                待办动作
              </th>
                操作
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-100">
            {records.map((record) => {
              const allowedOps = record.allowed_operations || []
              return (
                <tr key={record.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {record.record_no}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {record.vaccine_type}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {record.animal_type} ({record.animal_count}头/羽)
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
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {record.registrar_name || '待指派'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {record.auditor_name || '待审核'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {record.reviewer_name || '待复核'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {record.next_action_label && (
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          record.status === 'pending_correction'
                            ? 'bg-yellow-100 text-yellow-800'
                            : record.status === 'reviewing'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {record.next_action_label}
                      </span>
                    )}
                  </td>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() =>
                          navigate({ 
                            to: `/records/$id`, 
                            params: { id: record.id.toString() },
                            state: { statusFilter: statusFilter !== 'all' ? statusFilter : undefined } as any
                          })
                        }
                        className="text-blue-600 hover:text-blue-800 font-medium"
                      >
                        查看详情
                      </button>
                      {allowedOps.includes('edit') && (
                        <button
                          onClick={() =>
                            navigate({ 
                            to: `/records/$id`, 
                            params: { id: record.id.toString() },
                            state: { statusFilter: statusFilter !== 'all' ? statusFilter : undefined } as any
                          })
                          }
                          className="text-yellow-600 hover:text-yellow-800 font-medium"
                        >
                          编辑
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {records.length === 0 && (
              <tr>
                <td colSpan={11} className="px-6 py-12 text-center text-gray-500">
                  暂无记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-gray-900 mb-6">创建免疫记录</h2>
            <form onSubmit={handleCreateRecord} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  疫苗类型
                </label>
                <input
                  type="text"
                  name="vaccine_type"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="例如：口蹄疫疫苗"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  疫苗批次
                </label>
                <input
                  type="text"
                  name="vaccine_batch"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="例如：BATCH202606001"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  动物类型
                </label>
                <input
                  type="text"
                  name="animal_type"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="例如：肉牛"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  接种数量
                </label>
                <input
                  type="number"
                  name="animal_count"
                  required
                  min="1"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="例如：200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  接种日期
                </label>
                <input
                  type="date"
                  name="inoculation_date"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  操作员
                </label>
                <input
                  type="text"
                  name="operator"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="例如：李登记"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  截止日期
                </label>
                <input
                  type="date"
                  name="due_date"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              {createError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                  {createError}
                </div>
              )}
              <div className="flex space-x-4 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  创建
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default RecordsList

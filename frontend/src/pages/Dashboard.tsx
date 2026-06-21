import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAuth } from '../App'
import { recordApi } from '../lib/api'
import type { ImmunizationRecord } from '../lib/types'
import {
  STATUS_LABELS,
  STAGE_LABELS,
  WARNING_LABELS,
  ROLE_LABELS,
} from '../lib/types'

function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [records, setRecords] = useState<ImmunizationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    reviewing: 0,
    completed: 0,
    abnormal: 0,
  })

  useEffect(() => {
    if (!user) {
      navigate({ to: '/' })
      return
    }
    loadData()
  }, [user, navigate])

  const loadData = async () => {
    try {
      const result = await recordApi.getList({
        role: user?.role,
        page_size: 100,
      })
      setRecords(result.list)

      const pending = result.list.filter((r) => r.status === 'pending_correction').length
      const reviewing = result.list.filter((r) => r.status === 'reviewing').length
      const completed = result.list.filter((r) => r.status === 'completed').length
      const abnormal = result.list.filter((r) => r.is_abnormal).length

      setStats({
        total: result.total,
        pending,
        reviewing,
        completed,
        abnormal,
      })
    } catch (error) {
      console.error('加载数据失败:', error)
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">仪表板</h1>
        <p className="text-gray-500 mt-1">
          欢迎回来，{user?.real_name}（{user ? ROLE_LABELS[user.role] : ''}）
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <p className="text-sm text-gray-500">全部记录</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <p className="text-sm text-gray-500">待补正</p>
          <p className="text-3xl font-bold text-yellow-600 mt-2">{stats.pending}</p>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <p className="text-sm text-gray-500">复核中</p>
          <p className="text-3xl font-bold text-blue-600 mt-2">{stats.reviewing}</p>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <p className="text-sm text-gray-500">已办结</p>
          <p className="text-3xl font-bold text-green-600 mt-2">{stats.completed}</p>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <p className="text-sm text-gray-500">异常记录</p>
          <p className="text-3xl font-bold text-red-600 mt-2">{stats.abnormal}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-6 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">
            {user?.role === 'registrar'
              ? '我的记录'
              : user?.role === 'auditor'
              ? '待审核记录'
              : '全部记录'}
          </h2>
        </div>
        <div className="overflow-x-auto">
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
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {records.slice(0, 10).map((record) => (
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
                    暂无记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {records.length > 10 && (
          <div className="p-4 border-t border-gray-100 text-center">
            <button
              onClick={() => navigate({ to: '/records' })}
              className="text-blue-600 hover:text-blue-800 font-medium"
            >
              查看全部记录 →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default Dashboard

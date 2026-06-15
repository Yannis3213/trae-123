import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { receivablesApi, batchApi } from '~/lib/api'
import { useAuthStore } from '~/lib/store'
import { STATUS_DISPLAY, ROLE_DISPLAY, ReceivableStatus } from '~/lib/types'
import clsx from 'clsx'

function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()

  const { data: statistics } = useQuery({
    queryKey: ['receivables', 'statistics'],
    queryFn: () => receivablesApi.statistics(),
  })

  const { data: recentReceivables } = useQuery({
    queryKey: ['receivables', 'recent'],
    queryFn: () => receivablesApi.list({ page: 1, page_size: 5 }),
  })

  const { data: recentBatches } = useQuery({
    queryKey: ['batch', 'recent'],
    queryFn: () => batchApi.results({ page: 1, page_size: 5 }),
  })

  const statusColor = (status: ReceivableStatus) => {
    switch (status) {
      case ReceivableStatus.PendingCorrection:
        return 'badge badge-warning'
      case ReceivableStatus.UnderReview:
        return 'badge badge-info'
      case ReceivableStatus.Completed:
        return 'badge badge-success'
      default:
        return 'badge'
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">工作台</h1>
        <p className="text-gray-500 mt-1">
          欢迎回来，{user?.name} · {user?.role && ROLE_DISPLAY[user.role]}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-5">
          <p className="text-sm text-gray-500">待办总数</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">
            {statistics?.total_count ?? 0}
          </p>
          <p className="text-xs text-gray-400 mt-1">条应收确权单</p>
        </div>
        <div className="card p-5 border-l-4 border-l-yellow-500">
          <p className="text-sm text-gray-500">待补正</p>
          <p className="text-3xl font-bold text-yellow-600 mt-2">
            {statistics?.pending_correction_count ?? 0}
          </p>
          <p className="text-xs text-gray-400 mt-1">需要补正材料</p>
        </div>
        <div className="card p-5 border-l-4 border-l-blue-500">
          <p className="text-sm text-gray-500">复核中</p>
          <p className="text-3xl font-bold text-blue-600 mt-2">
            {statistics?.under_review_count ?? 0}
          </p>
          <p className="text-xs text-gray-400 mt-1">正在审核流程</p>
        </div>
        <div className="card p-5 border-l-4 border-l-green-500">
          <p className="text-sm text-gray-500">已办结</p>
          <p className="text-3xl font-bold text-green-600 mt-2">
            {statistics?.completed_count ?? 0}
          </p>
          <p className="text-xs text-gray-400 mt-1">已完成归档</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">最近应收确权单</h2>
            <button
              onClick={() => navigate({ to: '/receivables' })}
              className="text-sm text-primary-600 hover:text-primary-700"
            >
              查看全部 →
            </button>
          </div>
          <div className="space-y-3">
            {recentReceivables?.items?.slice(0, 5).map((item) => (
              <div
                key={item.id}
                onClick={() => navigate({ to: `/receivables/$id`, params: { id: item.id } })}
                className="p-3 border border-gray-100 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900">{item.receivable_no}</span>
                  <span className={clsx(statusColor(item.status), 'text-xs')}>
                    {STATUS_DISPLAY[item.status]}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-sm text-gray-500">{item.customer_name}</span>
                  <span className="text-sm text-gray-900 font-medium">
                    ¥{item.amount?.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
            {!recentReceivables?.items?.length && (
              <p className="text-center text-gray-400 py-8">暂无数据</p>
            )}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">最近批量导入</h2>
            <button
              onClick={() => navigate({ to: '/batch' })}
              className="text-sm text-primary-600 hover:text-primary-700"
            >
              查看全部 →
            </button>
          </div>
          <div className="space-y-3">
            {recentBatches?.items?.slice(0, 5).map((item) => (
              <div
                key={item.id}
                onClick={() => navigate({ to: `/batch/$id`, params: { id: item.id } })}
                className="p-3 border border-gray-100 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900">{item.batch_no}</span>
                  <span className="text-xs text-gray-500">
                    {item.created_at && format(new Date(item.created_at), 'MM-dd HH:mm', { locale: zhCN })}
                  </span>
                </div>
                <div className="flex items-center gap-4 mt-1 text-sm">
                  <span className="text-green-600">成功 {item.success_count}</span>
                  <span className="text-red-600">失败 {item.fail_count}</span>
                </div>
              </div>
            ))}
            {!recentBatches?.items?.length && (
              <p className="text-center text-gray-400 py-8">暂无数据</p>
            )}
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">金额统计</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-sm text-gray-500">总金额</p>
            <p className="text-xl font-bold text-gray-900 mt-1">
              ¥{statistics?.total_amount?.toLocaleString() ?? '0'}
            </p>
          </div>
          <div className="p-4 bg-yellow-50 rounded-lg">
            <p className="text-sm text-gray-500">待补正金额</p>
            <p className="text-xl font-bold text-yellow-600 mt-1">
              ¥{statistics?.pending_correction_amount?.toLocaleString() ?? '0'}
            </p>
          </div>
          <div className="p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-gray-500">复核中金额</p>
            <p className="text-xl font-bold text-blue-600 mt-1">
              ¥{statistics?.under_review_amount?.toLocaleString() ?? '0'}
            </p>
          </div>
          <div className="p-4 bg-green-50 rounded-lg">
            <p className="text-sm text-gray-500">已办结金额</p>
            <p className="text-xl font-bold text-green-600 mt-1">
              ¥{statistics?.completed_amount?.toLocaleString() ?? '0'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export const Route = createLazyFileRoute('/')({
  component: DashboardPage,
})

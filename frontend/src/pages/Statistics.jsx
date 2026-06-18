import { createSignal, onMount } from 'solid-js'
import toast from 'solid-toast'
import { statistics } from '../api'

const statusColors = {
  total: { bg: 'bg-gray-500', text: 'text-gray-500', label: '总数', border: '#6B7280' },
  registered: { bg: 'bg-gray-400', text: 'text-gray-600', label: '已登记', border: '#9CA3AF' },
  pending_check: { bg: 'bg-blue-500', text: 'text-blue-600', label: '待核验', border: '#3B82F6' },
  checking: { bg: 'bg-orange-500', text: 'text-orange-600', label: '核验中', border: '#F97316' },
  checked: { bg: 'bg-cyan-500', text: 'text-cyan-600', label: '核验通过', border: '#06B6D4' },
  pending_review: { bg: 'bg-purple-500', text: 'text-purple-600', label: '待复核', border: '#8B5CF6' },
  archived: { bg: 'bg-green-500', text: 'text-green-600', label: '已归档', border: '#10B981' },
  returned: { bg: 'bg-red-500', text: 'text-red-600', label: '已退回', border: '#EF4444' },
  shortage: { bg: 'bg-amber-700', text: 'text-amber-700', label: '缺料', border: '#B45309' },
  overdue: { bg: 'bg-red-700', text: 'text-red-700', label: '逾期', border: '#B91C1C' },
  conflict: { bg: 'bg-purple-700', text: 'text-purple-700', label: '状态冲突', border: '#7C3AED' }
}

const dataTypeColors = {
  smooth: { bg: 'bg-green-500', text: 'text-green-600', label: '顺利', border: '#10B981' },
  shortage: { bg: 'bg-amber-700', text: 'text-amber-700', label: '缺料', border: '#B45309' },
  overdue: { bg: 'bg-red-700', text: 'text-red-700', label: '超时', border: '#B91C1C' },
  returned: { bg: 'bg-red-500', text: 'text-red-600', label: '退回补正', border: '#EF4444' },
  conflict: { bg: 'bg-purple-700', text: 'text-purple-700', label: '状态冲突', border: '#7C3AED' }
}

const groupColors = {
  normal: { bg: 'bg-green-500', text: 'text-green-600', label: '正常', border: '#10B981' },
  expiring: { bg: 'bg-yellow-500', text: 'text-yellow-600', label: '临期', border: '#EAB308' },
  overdue: { bg: 'bg-red-700', text: 'text-red-700', label: '逾期', border: '#B91C1C' }
}

const statusList = ['total', 'registered', 'pending_check', 'checking', 'checked', 'pending_review', 'archived', 'returned', 'shortage', 'overdue', 'conflict']
const dataTypeList = ['smooth', 'shortage', 'overdue', 'returned', 'conflict']
const groupList = ['normal', 'expiring', 'overdue']

export default function Statistics() {
  const [data, setData] = createSignal(null)
  const [loading, setLoading] = createSignal(false)

  const fetchStatistics = async () => {
    setLoading(true)
    try {
      const res = await statistics.get()
      if (res.code === 200) {
        setData(res.data)
        toast.success('统计数据已更新')
      } else {
        toast.error(res.message || '获取统计数据失败')
      }
    } catch (err) {
      toast.error('获取统计数据失败')
    } finally {
      setLoading(false)
    }
  }

  const refreshData = () => {
    fetchStatistics()
    return fetchStatistics
  }

  const getStatusCount = (key) => {
    if (!data()) return 0
    if (key === 'total') return data().status?.total || 0
    return data().status?.[key] || 0
  }

  const getDataTypeCount = (key) => {
    if (!data() || !data().data_types) return 0
    return data().data_types[key] || 0
  }

  const getGroupCount = (key) => {
    if (!data() || !data().groups) return 0
    const keyMap = { normal: 'normal_group', expiring: 'expiring_group', overdue: 'overdue_group' }
    return data().status?.[keyMap[key]] || 0
  }

  const getPercentage = (count, total) => {
    if (total === 0) return '0.00'
    return ((count / total) * 100).toFixed(2)
  }

  const getTotal = () => {
    return getStatusCount('total')
  }

  const getDataTypesTotal = () => {
    return dataTypeList.reduce((sum, key) => sum + getDataTypeCount(key), 0)
  }

  const getGroupsTotal = () => {
    return groupList.reduce((sum, key) => sum + getGroupCount(key), 0)
  }

  const getMaxStatusCount = () => {
    const counts = statusList.filter(k => k !== 'total').map(k => getStatusCount(k))
    return Math.max(...counts, 1)
  }

  const getDonutSegments = () => {
    const total = getDataTypesTotal()
    if (total === 0) return []
    
    let cumulativePercent = 0
    return dataTypeList.map(key => {
      const count = getDataTypeCount(key)
      const percent = (count / total) * 100
      const startAngle = (cumulativePercent / 100) * 360
      cumulativePercent += percent
      return {
        key,
        count,
        percent,
        startAngle,
        endAngle: (cumulativePercent / 100) * 360,
        color: dataTypeColors[key].border
      }
    })
  }

  const createDonutPath = (startAngle, endAngle, radius = 80, innerRadius = 50) => {
    const start = polarToCartesian(120, 120, radius, endAngle)
    const end = polarToCartesian(120, 120, radius, startAngle)
    const innerStart = polarToCartesian(120, 120, innerRadius, endAngle)
    const innerEnd = polarToCartesian(120, 120, innerRadius, startAngle)
    
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1'
    
    return [
      'M', start.x, start.y,
      'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y,
      'L', innerEnd.x, innerEnd.y,
      'A', innerRadius, innerRadius, 0, largeArcFlag, 1, innerStart.x, innerStart.y,
      'Z'
    ].join(' ')
  }

  const polarToCartesian = (centerX, centerY, radius, angleInDegrees) => {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0
    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians)
    }
  }

  onMount(() => {
    refreshData()
  })

  const StatCard = ({ label, value, percentage, color }) => (
    <div class="bg-white rounded-lg shadow p-4 border-l-4" style={{ borderLeftColor: color }}>
      <div class="text-sm text-gray-500">{label}</div>
      <div class="flex items-baseline gap-2 mt-1">
        <div class="text-2xl font-bold" style={{ color }}>{value}</div>
        <div class="text-sm text-gray-500">{percentage}%</div>
      </div>
    </div>
  )

  return (
    <div class="min-h-screen bg-gray-100 p-6">
      <div class="max-w-7xl mx-auto">
        <div class="flex items-center justify-between mb-6">
          <h1 class="text-2xl font-bold text-gray-900">统计看板</h1>
          <button
            onClick={refreshData}
            disabled={loading()}
            class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading() ? '刷新中...' : '刷新'}
          </button>
        </div>

        <div class="mb-6">
          <h2 class="text-lg font-semibold text-gray-700 mb-3">状态统计</h2>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {statusList.map(key => (
              <StatCard
                key={key}
                label={statusColors[key].label}
                value={getStatusCount(key)}
                percentage={getPercentage(getStatusCount(key), getTotal())}
                color={statusColors[key].border}
              />
            ))}
          </div>
        </div>

        <div class="mb-6">
          <h2 class="text-lg font-semibold text-gray-700 mb-3">数据类型统计</h2>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {dataTypeList.map(key => (
              <StatCard
                key={key}
                label={dataTypeColors[key].label}
                value={getDataTypeCount(key)}
                percentage={getPercentage(getDataTypeCount(key), getDataTypesTotal())}
                color={dataTypeColors[key].border}
              />
            ))}
          </div>
        </div>

        <div class="mb-6">
          <h2 class="text-lg font-semibold text-gray-700 mb-3">分组统计</h2>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            {groupList.map(key => (
              <StatCard
                key={key}
                label={groupColors[key].label}
                value={getGroupCount(key)}
                percentage={getPercentage(getGroupCount(key), getGroupsTotal())}
                color={groupColors[key].border}
              />
            ))}
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-lg font-semibold text-gray-700 mb-4">各状态数量柱状图</h2>
            <div class="h-80 flex items-end justify-around gap-2 px-4">
              {statusList.filter(k => k !== 'total').map(key => {
                const count = getStatusCount(key)
                const maxCount = getMaxStatusCount()
                const height = (count / maxCount) * 100
                return (
                  <div class="flex flex-col items-center flex-1 max-w-16" key={key}>
                    <div class="text-xs text-gray-500 mb-1">{count}</div>
                    <div
                      class="w-full rounded-t transition-all duration-500"
                      style={{
                        height: `${Math.max(height, 2)}%`,
                        backgroundColor: statusColors[key].border,
                        minHeight: '4px'
                      }}
                    />
                    <div class="text-xs text-gray-600 mt-2 text-center transform -rotate-45 origin-top-left whitespace-nowrap">
                      {statusColors[key].label}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-lg font-semibold text-gray-700 mb-4">各数据类型环形图</h2>
            <div class="flex items-center justify-center gap-8">
              <div class="relative">
                <svg width="240" height="240" viewBox="0 0 240 240">
                  {getDonutSegments().map((segment, index) => (
                    segment.percent > 0 && (
                      <path
                        key={index}
                        d={createDonutPath(segment.startAngle, segment.endAngle)}
                        fill={segment.color}
                        class="transition-all duration-500"
                      />
                    )
                  ))}
                  <circle cx="120" cy="120" r="50" fill="white" />
                  <text x="120" y="115" text-anchor="middle" class="text-2xl font-bold" fill="#374151">
                    {getDataTypesTotal()}
                  </text>
                  <text x="120" y="135" text-anchor="middle" class="text-sm" fill="#6B7280">
                    总计
                  </text>
                </svg>
              </div>
              <div class="flex flex-col gap-2">
                {dataTypeList.map(key => (
                  <div class="flex items-center gap-2" key={key}>
                    <div
                      class="w-4 h-4 rounded"
                      style={{ backgroundColor: dataTypeColors[key].border }}
                    />
                    <span class="text-sm text-gray-700">
                      {dataTypeColors[key].label}: {getDataTypeCount(key)} ({getPercentage(getDataTypeCount(key), getDataTypesTotal())}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

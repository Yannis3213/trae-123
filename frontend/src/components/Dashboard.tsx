import { useState, useEffect } from 'react';
import { 
  ClipboardList, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertTriangle,
  TrendingUp,
  ArrowRight
} from 'lucide-react';
import { apiClient } from '../api/client';
import { STATUS_LABELS, STATUS_COLORS } from '../types';
import { useAuthStore } from '../store/authStore';

const statIcons: Record<string, any> = {
  DRAFT: ClipboardList,
  PENDING_SUBMIT: Clock,
  PENDING_VERIFY: Clock,
  VERIFIED: TrendingUp,
  PENDING_REVIEW: AlertTriangle,
  ARCHIVED: CheckCircle,
  REJECTED: XCircle,
  EXCEPTION: AlertTriangle,
};

export default function Dashboard() {
  const { user } = useAuthStore();
  const [statistics, setStatistics] = useState<Record<string, number>>({});
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [statsRes, ordersRes] = await Promise.all([
        apiClient.getStatistics(),
        apiClient.getOrders(),
      ]);

      if (statsRes.success && statsRes.data) {
        setStatistics(statsRes.data);
      }
      if (ordersRes.success && ordersRes.data) {
        setRecentOrders(ordersRes.data.slice(0, 5));
      }
    } catch (error) {
      console.error('Load dashboard error:', error);
    } finally {
      setLoading(false);
    }
  };

  const displayStatuses = ['PENDING_VERIFY', 'PENDING_REVIEW', 'REJECTED', 'ARCHIVED', 'DRAFT', 'EXCEPTION'];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse text-gray-500">加载中...</div>
      </div>
    );
  }

  const totalPending = (statistics['PENDING_VERIFY'] || 0) + (statistics['PENDING_REVIEW'] || 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">待处理</p>
              <p className="text-3xl font-bold text-[#1e3a5f] mt-1">{totalPending}</p>
            </div>
            <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
              <Clock className="text-blue-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">已退回</p>
              <p className="text-3xl font-bold text-red-600 mt-1">{statistics['REJECTED'] || 0}</p>
            </div>
            <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
              <XCircle className="text-red-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">已归档</p>
              <p className="text-3xl font-bold text-green-600 mt-1">{statistics['ARCHIVED'] || 0}</p>
            </div>
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <CheckCircle className="text-green-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">异常单据</p>
              <p className="text-3xl font-bold text-orange-600 mt-1">{statistics['EXCEPTION'] || 0}</p>
            </div>
            <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
              <AlertTriangle className="text-orange-600" size={24} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100">
          <div className="p-6 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-gray-800">状态统计</h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {displayStatuses.map((status) => {
                const Icon = statIcons[status] || ClipboardList;
                const count = statistics[status] || 0;
                const color = STATUS_COLORS[status as keyof typeof STATUS_COLORS];
                return (
                  <div key={status} className="p-4 rounded-lg border border-gray-100 hover:shadow-md transition-shadow">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}20` }}>
                        <Icon size={20} style={{ color }} />
                      </div>
                      <div>
                        <div className="text-2xl font-bold" style={{ color }}>{count}</div>
                        <div className="text-xs text-gray-500">{STATUS_LABELS[status as keyof typeof STATUS_LABELS]}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100">
          <div className="p-6 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-gray-800">快捷操作</h3>
          </div>
          <div className="p-6 space-y-3">
            <a 
              href="/orders/new" 
              className="flex items-center justify-between p-4 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center text-white">
                  <ClipboardList size={20} />
                </div>
                <span className="font-medium text-gray-700">新建菜品上新单</span>
              </div>
              <ArrowRight size={20} className="text-blue-500" />
            </a>
            <a 
              href="/orders?status=PENDING_VERIFY" 
              className="flex items-center justify-between p-4 bg-yellow-50 rounded-lg hover:bg-yellow-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-yellow-500 rounded-lg flex items-center justify-center text-white">
                  <Clock size={20} />
                </div>
                <span className="font-medium text-gray-700">处理待核验单据</span>
              </div>
              <ArrowRight size={20} className="text-yellow-500" />
            </a>
            <a 
              href="/import" 
              className="flex items-center justify-between p-4 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-500 rounded-lg flex items-center justify-center text-white">
                  <TrendingUp size={20} />
                </div>
                <span className="font-medium text-gray-700">批量导入台账</span>
              </div>
              <ArrowRight size={20} className="text-green-500" />
            </a>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800">最近单据</h3>
          <a href="/orders" className="text-sm text-blue-600 hover:text-blue-700">查看全部</a>
        </div>
        <div className="divide-y divide-gray-100">
          {recentOrders.length === 0 ? (
            <div className="p-8 text-center text-gray-500">暂无单据</div>
          ) : (
            recentOrders.map((order) => {
              const color = STATUS_COLORS[order.status as keyof typeof STATUS_COLORS];
              return (
                <a 
                  key={order.id} 
                  href={`/orders/${order.id}`}
                  className="flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                    <div>
                      <div className="font-medium text-gray-800">{order.title}</div>
                      <div className="text-sm text-gray-500">{order.order_no} · {order.creator_name}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-medium" style={{ color }}>
                      {STATUS_LABELS[order.status as keyof typeof STATUS_LABELS]}
                    </div>
                    <div className="text-xs text-gray-400">
                      {new Date(order.created_at).toLocaleDateString('zh-CN')}
                    </div>
                  </div>
                </a>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

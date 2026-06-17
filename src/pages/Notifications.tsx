import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Info, AlertTriangle, CheckCircle, XCircle, ExternalLink } from 'lucide-react';
import { api } from '@/utils/api';

interface Notification {
  id: number;
  title: string;
  content: string;
  type: 'info' | 'warning' | 'success' | 'error';
  is_read: boolean;
  created_at: string;
  complaint_no?: string;
  complaint_id?: number;
}

type FilterTab = 'all' | 'unread' | 'read';

const TYPE_CONFIG: Record<string, { color: string; bg: string; icon: typeof Info }> = {
  info: { color: 'text-blue-700', bg: 'bg-blue-100', icon: Info },
  warning: { color: 'text-amber-700', bg: 'bg-amber-100', icon: AlertTriangle },
  success: { color: 'text-green-700', bg: 'bg-green-100', icon: CheckCircle },
  error: { color: 'text-red-700', bg: 'bg-red-100', icon: XCircle },
};

const TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'unread', label: '未读' },
  { key: 'read', label: '已读' },
];

export default function Notifications() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeTab === 'unread') params.set('is_read', 'false');
      else if (activeTab === 'read') params.set('is_read', 'true');
      const url = params.toString() ? `/notifications?${params.toString()}` : '/notifications';
      const res = await api.get<Notification[]>(url);
      setNotifications(res);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markAsRead = async (id: number) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      // silent
    }
  };

  const markAllAsRead = async () => {
    setMarkingAll(true);
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // silent
    } finally {
      setMarkingAll(false);
    }
  };

  const filtered = notifications;

  const unreadCount = activeTab === 'all'
    ? notifications.filter((n) => !n.is_read).length
    : activeTab === 'unread' ? notifications.length : 0;

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">通知中心</h1>
            <p className="mt-1 text-sm text-zinc-500">
              {unreadCount > 0 ? `${unreadCount} 条未读通知` : '没有未读通知'}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              className="btn-secondary flex items-center gap-1.5 text-sm"
              disabled={markingAll}
              onClick={markAllAsRead}
            >
              <CheckCheck className="h-4 w-4" />
              {markingAll ? '处理中...' : '全部标为已读'}
            </button>
          )}
        </div>

        <div className="card mb-4 p-1">
          <div className="flex gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
                  activeTab === tab.key
                    ? 'bg-scenic-700 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100'
                }`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
                {tab.key === 'unread' && unreadCount > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center h-5 min-w-[20px] px-1 rounded-full bg-red-500 text-white text-xs">
                    {unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="card p-12 text-center text-zinc-400">加载中...</div>
          ) : filtered.length === 0 ? (
            <div className="card p-12 text-center">
              <Bell className="mx-auto h-10 w-10 text-zinc-300 mb-3" />
              <p className="text-zinc-400">暂无通知</p>
            </div>
          ) : (
            filtered.map((n) => {
              const cfg = TYPE_CONFIG[n.type] || TYPE_CONFIG.info;
              const Icon = cfg.icon;
              return (
                <div
                  key={n.id}
                  className={`card p-4 transition-colors cursor-pointer hover:border-scenic-200 ${
                    !n.is_read ? 'border-l-4 border-l-scenic-500' : 'opacity-70'
                  }`}
                  onClick={() => {
                    if (!n.is_read) markAsRead(n.id);
                    if (n.complaint_id) {
                      navigate(`/complaints/${n.complaint_id}`);
                    } else {
                      navigate('/assignment');
                    }
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className={`flex-shrink-0 mt-0.5 p-1.5 rounded-lg ${cfg.bg}`}>
                      <Icon className={`h-4 w-4 ${cfg.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="text-sm font-semibold text-zinc-900">{n.title}</h3>
                        {n.complaint_no ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!n.is_read) markAsRead(n.id);
                              if (n.complaint_id) {
                                navigate(`/complaints/${n.complaint_id}`);
                              } else {
                                navigate('/assignment');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-scenic-50 text-scenic-700 hover:bg-scenic-100 transition-colors"
                          >
                            {n.complaint_no}
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!n.is_read) markAsRead(n.id);
                              navigate('/assignment');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
                          >
                            责任分派
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${cfg.bg} ${cfg.color}`}>
                          {n.type === 'info' ? '通知' : n.type === 'warning' ? '警告' : n.type === 'success' ? '成功' : '错误'}
                        </span>
                        {!n.is_read && (
                          <span className="h-2 w-2 rounded-full bg-scenic-500 flex-shrink-0" />
                        )}
                      </div>
                      <p className="text-sm text-zinc-600 leading-relaxed">{n.content}</p>
                      <p className="text-xs text-zinc-400 mt-2">{n.created_at}</p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

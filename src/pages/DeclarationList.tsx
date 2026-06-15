import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Clock, User as UserIcon, Eye, CheckCircle, XCircle, Plus } from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { useAuthStore } from '@/store/authStore';
import {
  STATUS_MAP,
  OVERDUE_MAP,
  getStatusColor,
  getOverdueColor,
  getStatusBorderColor,
  getDeadlineText,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

const tabConfig: Record<string, { label: string; statuses: string[] }> = {
  registration: { label: '交易申报单登记', statuses: ['pending', 'returned'] },
  processing: { label: '过程核验', statuses: ['transferred', 'processing', 'returned'] },
  review: { label: '复核归档', statuses: ['reviewed'] },
  archived: { label: '已归档', statuses: ['archived'] },
};

const roleDefaultTab: Record<string, string> = {
  customer_manager: 'registration',
  transaction_specialist: 'processing',
  risk_manager: 'review',
};

export default function DeclarationList() {
  const { list, filters, loading, setFilters, fetchList, scope, setScope } = useDeclarationStore();
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [keyword, setKeyword] = useState('');

  const tab = searchParams.get('tab') || roleDefaultTab[user?.role || ''] || 'registration';

  useEffect(() => {
    if (!searchParams.get('tab')) {
      const defaultTab = roleDefaultTab[user?.role || ''] || 'registration';
      setSearchParams({ tab: defaultTab });
    }
  }, [user, searchParams, setSearchParams]);

  const currentConfig = tabConfig[tab] || tabConfig.registration;

  useEffect(() => {
    if (currentConfig.statuses.length > 0) {
      setFilters({ status: currentConfig.statuses.join(',') });
    }
  }, [tab, currentConfig.statuses, setFilters]);

  useEffect(() => {
    fetchList();
  }, [filters.status, filters.overdue, scope]);

  const showScopeToggle = useMemo(() => {
    if (!user) return false;
    if (tab === 'archived') return false;
    if (user.role === 'customer_manager') {
      return tab === 'registration';
    }
    if (user.role === 'transaction_specialist') {
      return tab === 'processing';
    }
    if (user.role === 'risk_manager') {
      return tab === 'review' || tab === 'processing';
    }
    return false;
  }, [user, tab]);

  const handleSearch = () => {
    setFilters({ keyword });
    fetchList();
  };

  const getCardActions = (d: any) => {
    if (!user) return null;
    const { role } = user;
    const actions: { label: string; onClick: () => void; variant: string }[] = [];

    if (role === 'transaction_specialist' && d.status === 'pending') {
      actions.push({ label: '认领', onClick: () => {}, variant: 'primary' });
    }
    if (role === 'transaction_specialist' && d.status === 'transferred') {
      actions.push({ label: '开始处理', onClick: () => {}, variant: 'primary' });
    }
    if (role === 'risk_manager' && d.status === 'reviewed') {
      actions.push({ label: '归档', onClick: () => {}, variant: 'primary' });
      actions.push({ label: '退回', onClick: () => {}, variant: 'danger' });
    }

    return actions;
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-primary">{currentConfig.label}</h2>
          <p className="text-sm text-gray-500 mt-1">
            {tab === 'registration' && user?.role === 'customer_manager' && '管理您创建的申报单'}
            {tab === 'registration' && user?.role === 'transaction_specialist' && '查看待认领的申报单'}
            {tab === 'processing' && '处理中的申报单队列'}
            {tab === 'review' && '等待复核的申报单'}
            {tab === 'archived' && '已完成归档的申报单'}
          </p>
        </div>
        {user?.role === 'customer_manager' && tab === 'registration' && (
          <button
            onClick={() => {
              const event = new CustomEvent('openCreateModal');
              window.dispatchEvent(event);
            }}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            新建申报单
          </button>
        )}
      </div>

      <div className="card mb-4">
        <div className="flex flex-wrap gap-4 items-center">
          {showScopeToggle && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">范围:</span>
              <div className="flex rounded-lg border border-gray-200 overflow-hidden">
                <button
                  onClick={() => setScope('my')}
                  className={cn(
                    'px-3 py-1.5 text-sm transition-colors',
                    scope === 'my' ? 'bg-primary text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                  )}
                >
                  我的
                </button>
                <button
                  onClick={() => setScope('all')}
                  className={cn(
                    'px-3 py-1.5 text-sm transition-colors',
                    scope === 'all' ? 'bg-primary text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                  )}
                >
                  全部
                </button>
              </div>
            </div>
          )}
          <div className="flex-1" />
          <div className="flex gap-2">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="搜索编号、标题..."
              className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-primary w-64"
            />
            <button onClick={handleSearch} className="btn-primary flex items-center gap-2">
              <Search className="w-4 h-4" />
              搜索
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card animate-pulse h-28" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <FileEmpty className="w-12 h-12 mx-auto mb-3" />
          <p>暂无申报单数据</p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((d) => {
            const actions = getCardActions(d);
            return (
              <div
                key={d.id}
                className={cn('card border-l-4 cursor-pointer hover:shadow-md transition-shadow', getStatusBorderColor(d.status))}
                onClick={() => navigate(`/declarations/${d.id}`)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-sm text-gray-500 font-mono">{d.serial_no}</span>
                      <span className={cn('badge', getStatusColor(d.status))}>
                        {STATUS_MAP[d.status] || d.status}
                      </span>
                      <span className={cn('badge', getOverdueColor(d.overdue_level))}>
                        {OVERDUE_MAP[d.overdue_level] || d.overdue_level}
                      </span>
                      <span className="badge bg-blue-50 text-blue-600">{d.type}</span>
                      {d.has_all_attachments ? (
                        <span className="badge bg-green-50 text-green-600 flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" />
                          附件齐全
                        </span>
                      ) : (
                        <span className="badge bg-red-50 text-red-600 flex items-center gap-1">
                          <XCircle className="w-3 h-3" />
                          附件缺失
                        </span>
                      )}
                    </div>
                    <h3 className="font-medium text-gray-900 mb-2">{d.title}</h3>
                    <div className="flex items-center gap-4 text-sm text-gray-500">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {getDeadlineText(d.deadline, d.overdue_level)}
                      </span>
                      {d.assignee_name && (
                        <span className="flex items-center gap-1">
                          <UserIcon className="w-3.5 h-3.5" />
                          {d.assignee_name}
                        </span>
                      )}
                      <span>v{d.version}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    {actions && actions.length > 0 && (
                      <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                        {actions.map((action, i) => (
                          <button
                            key={i}
                            className={cn(
                              'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                              action.variant === 'primary' ? 'bg-primary text-white hover:bg-primary-light' : 'bg-status-returned text-white hover:bg-red-600'
                            )}
                            onClick={action.onClick}
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      className="p-2 text-gray-400 hover:text-primary"
                      onClick={(e) => { e.stopPropagation(); navigate(`/declarations/${d.id}`); }}
                    >
                      <Eye className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FileEmpty({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="12" y1="18" x2="12" y2="12" />
      <line x1="9" y1="15" x2="15" y2="15" />
    </svg>
  );
}

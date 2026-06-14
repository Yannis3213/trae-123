import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Clock, User as UserIcon, Eye } from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { useAuthStore } from '@/store/authStore';
import {
  STATUS_LIST,
  OVERDUE_LIST,
  STATUS_MAP,
  OVERDUE_MAP,
  getStatusColor,
  getOverdueColor,
  getStatusBorderColor,
  getDeadlineText,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

export default function DeclarationList() {
  const { list, filters, loading, setFilters, fetchList } = useDeclarationStore();
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    serial_no: '',
    title: '',
    type: '',
    deadline: '',
    required_attachments: '',
  });
  const createDeclaration = useDeclarationStore((s) => s.createDeclaration);
  const addToast = useDeclarationStore((s) => s.addToast);

  useEffect(() => {
    fetchList();
  }, [filters.status, filters.overdue]);

  const handleSearch = () => {
    fetchList();
  };

  const handleCreate = async () => {
    if (!createForm.serial_no || !createForm.title || !createForm.type || !createForm.deadline) {
      addToast('error', '请填写完整信息');
      return;
    }
    try {
      const data: any = {
        serial_no: createForm.serial_no,
        title: createForm.title,
        type: createForm.type,
        deadline: createForm.deadline + ' 23:59:59',
      };
      if (createForm.required_attachments) {
        data.required_attachments = JSON.stringify(createForm.required_attachments.split(',').map((s: string) => s.trim()).filter(Boolean));
      }
      await createDeclaration(data);
      setShowCreate(false);
      setCreateForm({ serial_no: '', title: '', type: '', deadline: '', required_attachments: '' });
      fetchList();
    } catch (e: any) {
      addToast('error', e.message || '创建失败');
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-primary">申报单列表</h2>
        {user?.role === 'customer_manager' && (
          <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            新建申报单
          </button>
        )}
      </div>

      <div className="card mb-4">
        <div className="flex flex-wrap gap-2 mb-3">
          {STATUS_LIST.map((s) => (
            <button
              key={s.key}
              onClick={() => setFilters({ status: s.key })}
              className={cn(
                'px-3 py-1.5 rounded-full text-sm transition-colors',
                filters.status === s.key
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {OVERDUE_LIST.map((o) => (
            <button
              key={o.key}
              onClick={() => setFilters({ overdue: o.key })}
              className={cn(
                'px-3 py-1.5 rounded-full text-sm transition-colors',
                filters.overdue === o.key
                  ? 'bg-gold text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={filters.keyword}
            onChange={(e) => setFilters({ keyword: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="搜索编号、标题..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-primary"
          />
          <button onClick={handleSearch} className="btn-primary flex items-center gap-2">
            <Search className="w-4 h-4" />
            搜索
          </button>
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
          {list.map((d) => (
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
                <button
                  className="p-2 text-gray-400 hover:text-primary"
                  onClick={(e) => { e.stopPropagation(); navigate(`/declarations/${d.id}`); }}
                >
                  <Eye className="w-5 h-5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-bold mb-4">新建申报单</h3>
            <div className="space-y-3">
              <input
                placeholder="编号"
                value={createForm.serial_no}
                onChange={(e) => setCreateForm({ ...createForm, serial_no: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              />
              <input
                placeholder="标题"
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              />
              <select
                value={createForm.type}
                onChange={(e) => setCreateForm({ ...createForm, type: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              >
                <option value="">选择类型</option>
                <option value="购电">购电</option>
                <option value="售电">售电</option>
                <option value="结算调整">结算调整</option>
                <option value="曲线校验">曲线校验</option>
              </select>
              <input
                type="date"
                value={createForm.deadline}
                onChange={(e) => setCreateForm({ ...createForm, deadline: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              />
              <input
                placeholder="必要附件（逗号分隔，可选）"
                value={createForm.required_attachments}
                onChange={(e) => setCreateForm({ ...createForm, required_attachments: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              />
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreate(false)} className="btn-outline">取消</button>
              <button onClick={handleCreate} className="btn-primary">创建</button>
            </div>
          </div>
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

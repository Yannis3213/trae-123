import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { FileText, Plus, Layers, BarChart3, LogOut, Zap, ClipboardList, CheckSquare, Archive } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useDeclarationStore } from '@/store/declarationStore';
import { ROLE_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';

export default function Layout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const toasts = useDeclarationStore((s) => s.toasts);
  const removeToast = useDeclarationStore((s) => s.removeToast);
  const createDeclaration = useDeclarationStore((s) => s.createDeclaration);
  const addToast = useDeclarationStore((s) => s.addToast);
  const fetchList = useDeclarationStore((s) => s.fetchList);
  const navigate = useNavigate();
  const location = useLocation();
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    serial_no: '',
    title: '',
    type: '',
    deadline: '',
    required_attachments: '',
  });

  useEffect(() => {
    const handleOpenCreate = () => setShowCreate(true);
    window.addEventListener('openCreateModal', handleOpenCreate);
    return () => window.removeEventListener('openCreateModal', handleOpenCreate);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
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

  const isNavActive = (to: string) => {
    const path = location.pathname;
    const search = location.search;
    if (to.includes('?')) {
      const [toPath, toQuery] = to.split('?');
      return path === toPath && search.includes(toQuery);
    }
    return path === to;
  };

  const renderNavLink = (to: string, label: string, Icon: any) => (
    <NavLink
      key={to}
      to={to}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-colors ml-4',
          isActive || isNavActive(to)
            ? 'bg-white/15 text-white font-medium'
            : 'text-white/70 hover:bg-white/10 hover:text-white'
        )
      }
    >
      <Icon className="w-4 h-4" />
      {label}
    </NavLink>
  );

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-60 bg-primary flex flex-col flex-shrink-0">
        <div className="p-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Zap className="w-6 h-6 text-gold" />
            <h1 className="text-white font-bold text-lg">交易申报单系统</h1>
          </div>
        </div>

        {user && (
          <div className="p-5 border-b border-white/10">
            <p className="text-white text-sm font-medium">{user.display_name}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded text-xs bg-gold/20 text-gold">
              {ROLE_MAP[user.role] || user.role}
            </span>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          <div>
            <h3 className="text-gold text-xs font-bold px-4 py-2 uppercase tracking-wider">交易申报单登记</h3>
            <div className="space-y-1">
              {renderNavLink('/declarations?tab=registration', '我的申报单', FileText)}
              {user?.role === 'customer_manager' && (
                <button
                  onClick={() => setShowCreate(true)}
                  className="w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm text-white/70 hover:bg-white/10 hover:text-white transition-colors ml-4"
                >
                  <Plus className="w-4 h-4" />
                  新建申报单
                </button>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-gold text-xs font-bold px-4 py-2 uppercase tracking-wider">过程核验</h3>
            <div className="space-y-1">
              {renderNavLink('/declarations?tab=processing', '待处理队列', ClipboardList)}
              {renderNavLink('/batch?mode=processing', '批量处理', Layers)}
            </div>
          </div>

          <div>
            <h3 className="text-gold text-xs font-bold px-4 py-2 uppercase tracking-wider">复核归档</h3>
            <div className="space-y-1">
              {renderNavLink('/declarations?tab=review', '待复核列表', CheckSquare)}
              {renderNavLink('/batch?mode=overdue', '逾期批量推进', Layers)}
              {renderNavLink('/declarations?tab=archived', '已归档查询', Archive)}
            </div>
          </div>
        </nav>

        <div className="border-t border-white/10">
          <NavLink
            to="/stats"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-4 py-2.5 text-sm transition-colors m-3 rounded-lg',
                isActive
                  ? 'bg-white/15 text-white font-medium'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
              )
            }
          >
            <BarChart3 className="w-4 h-4" />
            统计面板
          </NavLink>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-white/70 hover:bg-white/10 hover:text-white w-full transition-colors m-3"
          >
            <LogOut className="w-4 h-4" />
            退出登录
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto bg-gray-50">
        <Outlet />
      </main>

      <div className="fixed top-4 right-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'px-4 py-2 rounded-lg shadow-lg text-sm text-white animate-in slide-in-from-right cursor-pointer',
              t.type === 'success' ? 'bg-green-500' : 'bg-red-500'
            )}
            onClick={() => removeToast(t.id)}
          >
            {t.message}
          </div>
        ))}
      </div>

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

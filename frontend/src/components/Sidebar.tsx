import { useAuthStore } from '@/stores/auth';
import { FileText, Upload, BookOpen, User, ChevronRight } from 'lucide-react';
import { usePathname } from '@/hooks/usePathname';

const menuItems = [
  { path: '/', label: '投诉单列表', icon: FileText },
  { path: '/import', label: '批量导入', icon: Upload },
  { path: '/ledger', label: '台账管理', icon: BookOpen },
];

const roleLabelMap: Record<string, string> = {
  customer_manager: '客户经理',
  operations_supervisor: '运营主管',
  branch_manager: '支行行长',
};

export default function Sidebar() {
  const user = useAuthStore((s) => s.user);
  const pathname = usePathname();

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-primary-100 rounded-full flex items-center justify-center">
            <User className="w-5 h-5 text-primary-700" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.name || user?.username || '未登录'}</p>
            <p className="text-xs text-gray-500 truncate">{roleLabelMap[user?.role || ''] || user?.role || ''}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 py-3">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.path || (item.path !== '/' && pathname.startsWith(item.path));
          return (
            <a
              key={item.path}
              href={item.path}
              className={`flex items-center gap-3 px-4 py-2.5 mx-2 rounded-[6px] text-sm transition-colors ${
                isActive
                  ? 'bg-primary-50 text-primary-800 font-medium'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <Icon className={`w-4.5 h-4.5 ${isActive ? 'text-primary-800' : 'text-gray-400'}`} />
              <span className="flex-1">{item.label}</span>
              {isActive && <ChevronRight className="w-4 h-4 text-primary-400" />}
            </a>
          );
        })}
      </nav>
    </div>
  );
}

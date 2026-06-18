'use client';

import { usePathname, useRouter } from 'next/navigation';
import {
  List,
  PlusCircle,
  Upload,
  BarChart3,
  LogOut,
  UtensilsCrossed,
} from 'lucide-react';
import { authStore } from '@/store/authStore';
import type { Role } from '@/lib/types';

const menuItems = [
  { label: '客诉单列表', icon: List, path: '/complaints', roles: ['registrar', 'reviewer', 'archiver'] },
  { label: '发起客诉', icon: PlusCircle, path: '/complaints/new', roles: ['registrar'] },
  { label: '批量导入', icon: Upload, path: '/import', roles: ['registrar'] },
  { label: '统计概览', icon: BarChart3, path: '/statistics', roles: ['archiver'] },
];

const roleLabels: Record<Role, string> = {
  registrar: '登记员',
  reviewer: '审核员',
  archiver: '归档员',
};

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, username, logout } = authStore();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const visibleItems = menuItems.filter((item) => role && item.roles.includes(role));

  return (
    <aside className="fixed left-0 top-0 bottom-0 w-60 bg-[#1a1a2e] text-white flex flex-col z-50">
      <div className="flex items-center gap-2 px-5 py-5 border-b border-white/10">
        <UtensilsCrossed size={24} className="text-blue-400" />
        <span className="text-lg font-bold">餐饮客诉系统</span>
      </div>

      <nav className="flex-1 py-4">
        {visibleItems.map((item) => {
          const isActive =
            item.path === '/complaints'
              ? pathname === '/complaints' || pathname.startsWith('/complaints/')
              : pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => router.push(item.path)}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm transition-colors ${
                isActive
                  ? 'bg-[#1652f0] text-white'
                  : 'text-gray-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-full bg-[#1652f0] flex items-center justify-center text-sm font-bold">
            {username?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <div className="text-sm font-medium">{username}</div>
            <span className="text-xs px-1.5 py-0.5 rounded bg-blue-500/30 text-blue-300">
              {role ? roleLabels[role] : ''}
            </span>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
        >
          <LogOut size={16} />
          退出登录
        </button>
      </div>
    </aside>
  );
}

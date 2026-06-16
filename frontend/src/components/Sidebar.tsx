'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserRole } from '@/lib/types';

interface SidebarProps {
  role: UserRole;
}

interface MenuItem {
  label: string;
  href: string;
  roles: UserRole[];
}

const menuItems: MenuItem[] = [
  { label: '工作台', href: '/', roles: ['window_clerk', 'approval_officer', 'hall_manager'] },
  { label: '预约办理单', href: '/appointment-forms', roles: ['window_clerk', 'approval_officer', 'hall_manager'] },
  { label: '创建办理单', href: '/appointment-forms/new', roles: ['window_clerk'] },
];

export default function Sidebar({ role }: SidebarProps) {
  const pathname = usePathname();
  const visibleItems = menuItems.filter((item) => item.roles.includes(role));

  return (
    <aside className="w-52 bg-[#f7fafc] border-r border-gray-200 min-h-[calc(100vh-3.5rem)]">
      <nav className="py-4">
        {visibleItems.map((item) => {
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block px-6 py-3 text-sm transition-colors ${
                isActive
                  ? 'bg-[#1a365d] text-white font-medium'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

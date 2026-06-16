'use client';

import { useRouter } from 'next/navigation';
import { User, UserRole, ROLE_LABELS } from '@/lib/types';

interface NavbarProps {
  user: User | null;
}

export default function Navbar({ user }: NavbarProps) {
  const router = useRouter();

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  return (
    <header className="bg-[#1a365d] text-white h-14 flex items-center justify-between px-6 shadow-lg">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-[#2b6cb0] rounded flex items-center justify-center text-sm font-bold">
          政
        </div>
        <h1 className="text-lg font-semibold tracking-wide">
          政务服务大厅 - 月底集中处理预约办理单系统
        </h1>
      </div>
      {user && (
        <div className="flex items-center gap-4">
          <span className="text-sm text-blue-200">
            {user.display_name || user.username}
          </span>
          <span className="bg-[#2b6cb0] text-xs px-2 py-1 rounded">
            {ROLE_LABELS[user.role as UserRole] || user.role}
          </span>
          <button
            onClick={handleLogout}
            className="text-sm text-blue-200 hover:text-white transition-colors"
          >
            退出
          </button>
        </div>
      )}
    </header>
  );
}

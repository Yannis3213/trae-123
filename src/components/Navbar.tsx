import React, { useState } from 'react';
import { LogOut, User, RefreshCw } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { ROLE_LABELS, UserRole } from '@/types';

interface NavbarProps {
  onRoleSwitch: (role: UserRole) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onRoleSwitch }) => {
  const { user, logout, switchRole } = useAuthStore();
  const [switching, setSwitching] = useState(false);

  const handleSwitch = async (role: UserRole) => {
    setSwitching(true);
    try {
      await switchRole(role);
      onRoleSwitch(role);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <nav className="bg-white border-b border-gray-100 px-6 py-4 sticky top-0 z-40">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary-500 rounded-xl flex items-center justify-center">
            <span className="text-white font-bold text-lg">牙</span>
          </div>
          <div>
            <h1 className="font-bold text-lg text-gray-800">
              口腔连锁门诊-月底集中处理预约记录系统
            </h1>
            <p className="text-xs text-gray-500">多角色协同处理平台</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {user && (
            <>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-lg">
                  <User className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium">{user.name}</span>
                  <span className="text-xs text-gray-500">
                    ({ROLE_LABELS[user.role]})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 border-l border-gray-200 pl-4">
                <span className="text-xs text-gray-500">切换角色：</span>
                {(['front_desk', 'dentist', 'director'] as UserRole[]).map((role) => (
                  <button
                    key={role}
                    onClick={() => handleSwitch(role)}
                    disabled={switching}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                      user.role === role
                        ? 'bg-primary-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    } ${switching ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {switching && user.role !== role ? (
                      <span className="flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        {ROLE_LABELS[role]}
                      </span>
                    ) : (
                      ROLE_LABELS[role]
                    )}
                  </button>
                ))}
              </div>

              <button
                onClick={logout}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                title="退出登录"
              >
                <LogOut className="w-5 h-5 text-gray-500" />
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

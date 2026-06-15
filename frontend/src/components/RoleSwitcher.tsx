import { Component, createSignal } from 'solid-js';
import { useAuth } from '../lib/auth';
import type { RoleType } from '../types';
import { ROLE_MAP } from '../lib/status';

const ROLES: { value: RoleType; label: string }[] = [
  { value: 'credit_clerk', label: '授信登记员' },
  { value: 'credit_supervisor', label: '授信审核主管' },
  { value: 'platform_reviewer', label: 'B2B平台复核负责人' },
  { value: 'merchant_operations', label: '商家运营' },
  { value: 'platform_investment', label: '平台招商' }
];

export const RoleSwitcher: Component = () => {
  const auth = useAuth();
  const [isOpen, setIsOpen] = createSignal(false);
  
  const user = auth.user;
  
  async function handleSwitchRole(role: RoleType) {
    try {
      await auth.switchRole(role);
      setIsOpen(false);
      window.location.reload();
    } catch (e) {
      alert('切换角色失败');
    }
  }
  
  if (!user()) {
    return null;
  }
  
  return (
    <div class="relative">
      <button
        onClick={() => setIsOpen(!isOpen())}
        class="flex items-center gap-2 px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
      >
        <div class="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-sm font-medium">
          {user()?.name?.charAt(0) || 'U'}
        </div>
        <div class="text-left">
          <div class="font-medium text-gray-900">{user()?.name}</div>
          <div class="text-xs text-gray-500">{ROLE_MAP[user()?.role || ''] || user()?.role}</div>
        </div>
        <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      
      {isOpen() && (
        <div class="absolute right-0 mt-2 w-56 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
          <div class="p-2 border-b border-gray-100">
            <div class="text-xs text-gray-500 px-2 py-1">切换角色</div>
          </div>
          <div class="p-1">
            {ROLES.map(role => (
              <button
                key={role.value}
                onClick={() => handleSwitchRole(role.value)}
                class={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${
                  user()?.role === role.value
                    ? 'bg-blue-50 text-blue-600'
                    : 'hover:bg-gray-50 text-gray-700'
                }`}
              >
                {role.label}
                {user()?.role === role.value && (
                  <span class="float-right">✓</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default RoleSwitcher;

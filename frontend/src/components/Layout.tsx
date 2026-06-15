import { Component } from 'solid-js';
import { A, useLocation } from '@solidjs/router';
import { RoleSwitcher } from './RoleSwitcher';
import { useAuth } from '../lib/auth';

interface LayoutProps {
  children: any;
}

const navItems = [
  { path: '/', label: '工作台', icon: '📊' },
  { path: '/applications', label: '授信申请', icon: '📋' },
  { path: '/batch', label: '批量处理', icon: '📦' },
  { path: '/audit', label: '审计轨迹', icon: '📜' }
];

export const Layout: Component<LayoutProps> = (props) => {
  const location = useLocation();
  const auth = useAuth();
  
  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };
  
  return (
    <div class="min-h-screen bg-gray-50">
      <header class="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex items-center justify-between h-16">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-lg">
                信
              </div>
              <div>
                <h1 class="text-lg font-bold text-gray-900">B2B批发平台</h1>
                <p class="text-xs text-gray-500">批量导入后校验授信申请系统</p>
              </div>
            </div>
            <RoleSwitcher />
          </div>
        </div>
      </header>
      
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div class="flex gap-6">
          <aside class="w-56 flex-shrink-0">
            <nav class="bg-white rounded-xl border border-gray-200 p-2 sticky top-24">
              <div class="px-3 py-2 text-xs font-medium text-gray-400 uppercase tracking-wider">
                导航
              </div>
              {navItems.map(item => (
                <A
                  key={item.path}
                  href={item.path}
                  class={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive(item.path)
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
                >
                  <span class="text-lg">{item.icon}</span>
                  {item.label}
                </A>
              ))}
              
              <div class="px-3 py-2 mt-4 text-xs font-medium text-gray-400 uppercase tracking-wider">
                业务模块
              </div>
              <div class="space-y-1">
                <div class="flex items-center gap-3 px-3 py-2 text-sm text-orange-600 bg-orange-50 rounded-lg">
                  <span class="text-lg">📅</span>
                  放账期授信
                </div>
                <div class="flex items-center gap-3 px-3 py-2 text-sm text-purple-600 bg-purple-50 rounded-lg">
                  <span class="text-lg">💰</span>
                  额度审核
                </div>
                <div class="flex items-center gap-3 px-3 py-2 text-sm text-green-600 bg-green-50 rounded-lg">
                  <span class="text-lg">✅</span>
                  生效确认
                </div>
              </div>
            </nav>
          </aside>
          
          <main class="flex-1 min-w-0">
            {props.children}
          </main>
        </div>
      </div>
    </div>
  );
};

export default Layout;

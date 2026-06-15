import { Component, createSignal, createEffect, onMount } from 'solid-js';
import { A } from '@solidjs/router';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { getStatusText, getStatusColor } from '../lib/status';
import type { CreditApplication } from '../types';
import { StatusBadge } from '../components/StatusBadge';

const Index: Component = () => {
  const auth = useAuth();
  const [stats, setStats] = createSignal<Record<string, number>>({});
  const [total, setTotal] = createSignal(0);
  const [recentApps, setRecentApps] = createSignal<CreditApplication[]>([]);
  const [showLogin, setShowLogin] = createSignal(!auth.user());
  const [loginUsername, setLoginUsername] = createSignal('clerk1');
  const [loading, setLoading] = createSignal(false);
  
  async function handleLogin() {
    setLoading(true);
    try {
      await auth.login(loginUsername());
      setShowLogin(false);
      loadData();
    } catch (e: any) {
      alert(e.message || '登录失败');
    } finally {
      setLoading(false);
    }
  }
  
  async function loadData() {
    try {
      const result = await api.get<{ statistics: Record<string, number>; total: number }>('/applications/statistics/count');
      setStats(result.statistics);
      setTotal(result.total);
      
      const listResult = await api.get<{ list: CreditApplication[] }>('/applications', { pageSize: 5 });
      setRecentApps(listResult.list);
    } catch (e) {
      console.error('加载数据失败', e);
    }
  }
  
  onMount(() => {
    if (auth.user()) {
      loadData();
    }
  });
  
  createEffect(() => {
    if (auth.user()) {
      loadData();
    }
  });
  
  const statCards = [
    { status: 'PENDING_CONFIRMATION', label: '待确认', color: 'blue', icon: '⏳' },
    { status: 'ACCOUNT_PERIOD_PROCESSING', label: '账期授信中', color: 'orange', icon: '📅' },
    { status: 'LIMIT_REVIEW_PROCESSING', label: '额度审核中', color: 'purple', icon: '💰' },
    { status: 'ABNORMAL', label: '异常', color: 'red', icon: '⚠️' },
    { status: 'EFFECTIVE', label: '已生效', color: 'green', icon: '✅' },
    { status: 'PENDING_CORRECTION', label: '待补正', color: 'yellow', icon: '📝' }
  ];
  
  if (showLogin() || !auth.user()) {
    return (
      <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div class="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
          <div class="text-center mb-8">
            <div class="w-16 h-16 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl flex items-center justify-center text-white text-2xl font-bold mx-auto mb-4">
              信
            </div>
            <h1 class="text-2xl font-bold text-gray-900">B2B批发平台</h1>
            <p class="text-gray-500 mt-1">批量导入后校验授信申请系统</p>
          </div>
          
          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1.5">用户名</label>
              <input
                type="text"
                value={loginUsername()}
                onInput={(e) => setLoginUsername(e.target.value)}
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="请输入用户名"
              />
            </div>
            
            <div class="text-xs text-gray-500 bg-gray-50 p-3 rounded-lg">
              <div class="font-medium mb-1">测试账号：</div>
              <div>clerk1 - 授信登记员</div>
              <div>supervisor1 - 授信审核主管</div>
              <div>reviewer1 - 平台复核负责人</div>
            </div>
            
            <button
              onClick={handleLogin}
              disabled={loading()}
              class="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {loading() ? '登录中...' : '登录'}
            </button>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">工作台</h2>
          <p class="text-gray-500 mt-1">欢迎回来，{auth.user()?.name}</p>
        </div>
        <div class="flex gap-3">
          <A href="/applications" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors">
            查看全部申请
          </A>
        </div>
      </div>
      
      <div class="grid grid-cols-3 gap-4">
        {statCards.map(card => (
          <div class="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between">
              <div>
                <div class="text-sm text-gray-500">{card.label}</div>
                <div class="text-3xl font-bold mt-1" style={{ color: getStatusColor(card.status) }}>
                  {stats()[card.status] || 0}
                </div>
              </div>
              <div class="text-3xl">{card.icon}</div>
            </div>
          </div>
        ))}
      </div>
      
      <div class="grid grid-cols-2 gap-6">
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-gray-900">最近申请</h3>
            <A href="/applications" class="text-sm text-blue-600 hover:text-blue-700">查看全部 →</A>
          </div>
          <div class="space-y-3">
            {recentApps().length === 0 ? (
              <div class="text-center py-8 text-gray-400 text-sm">暂无数据</div>
            ) : (
              recentApps().map(app => (
                <A href={`/applications/${app.id}`} class="block p-3 rounded-lg hover:bg-gray-50 transition-colors">
                  <div class="flex items-center justify-between">
                    <div>
                      <div class="font-medium text-gray-900 text-sm">{app.merchant_name}</div>
                      <div class="text-xs text-gray-500 mt-0.5">{app.application_no}</div>
                    </div>
                    <StatusBadge status={app.status} size="sm" />
                  </div>
                </A>
              ))
            )}
          </div>
        </div>
        
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h3 class="font-semibold text-gray-900 mb-4">快捷操作</h3>
          <div class="grid grid-cols-2 gap-3">
            <A href="/applications" class="p-4 bg-blue-50 rounded-xl text-center hover:bg-blue-100 transition-colors">
              <div class="text-2xl mb-2">📋</div>
              <div class="text-sm font-medium text-blue-700">授信申请列表</div>
            </A>
            <A href="/batch" class="p-4 bg-green-50 rounded-xl text-center hover:bg-green-100 transition-colors">
              <div class="text-2xl mb-2">📦</div>
              <div class="text-sm font-medium text-green-700">批量导入</div>
            </A>
            <A href="/audit" class="p-4 bg-purple-50 rounded-xl text-center hover:bg-purple-100 transition-colors">
              <div class="text-2xl mb-2">📜</div>
              <div class="text-sm font-medium text-purple-700">审计轨迹</div>
            </A>
            <div class="p-4 bg-orange-50 rounded-xl text-center">
              <div class="text-2xl mb-2">📊</div>
              <div class="text-sm font-medium text-orange-700">数据统计</div>
            </div>
          </div>
        </div>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 p-5">
        <h3 class="font-semibold text-gray-900 mb-4">业务模块状态</h3>
        <div class="grid grid-cols-3 gap-4">
          <div class="p-4 bg-orange-50 rounded-xl border border-orange-100">
            <div class="flex items-center gap-3 mb-3">
              <span class="text-2xl">📅</span>
              <span class="font-medium text-orange-800">放账期授信</span>
            </div>
            <div class="text-2xl font-bold text-orange-600">
              {(stats()['ACCOUNT_PERIOD_PROCESSING'] || 0) + (stats()['PENDING_CONFIRMATION'] || 0)}
            </div>
            <div class="text-xs text-orange-600 mt-1">待处理</div>
          </div>
          <div class="p-4 bg-purple-50 rounded-xl border border-purple-100">
            <div class="flex items-center gap-3 mb-3">
              <span class="text-2xl">💰</span>
              <span class="font-medium text-purple-800">额度审核</span>
            </div>
            <div class="text-2xl font-bold text-purple-600">
              {stats()['LIMIT_REVIEW_PROCESSING'] || 0}
            </div>
            <div class="text-xs text-purple-600 mt-1">待处理</div>
          </div>
          <div class="p-4 bg-green-50 rounded-xl border border-green-100">
            <div class="flex items-center gap-3 mb-3">
              <span class="text-2xl">✅</span>
              <span class="font-medium text-green-800">生效确认</span>
            </div>
            <div class="text-2xl font-bold text-green-600">
              {(stats()['PENDING_REVIEW'] || 0) + (stats()['EFFECTIVE_CONFIRMATION'] || 0)}
            </div>
            <div class="text-xs text-green-600 mt-1">待处理</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;

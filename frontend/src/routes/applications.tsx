import { Component, createSignal, onMount, createEffect } from 'solid-js';
import { A } from '@solidjs/router';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { StatusBadge } from '../components/StatusBadge';
import { MODULE_MAP, STATUS_MAP } from '../lib/status';
import type { CreditApplication } from '../types';

const Applications: Component = () => {
  const auth = useAuth();
  const [applications, setApplications] = createSignal<CreditApplication[]>([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [loading, setLoading] = createSignal(false);
  
  const [filterStatus, setFilterStatus] = createSignal('');
  const [filterModule, setFilterModule] = createSignal('');
  const [filterSource, setFilterSource] = createSignal('');
  const [keyword, setKeyword] = createSignal('');
  const [showCreate, setShowCreate] = createSignal(false);
  const [newApp, setNewApp] = createSignal({
    merchant_name: '',
    credit_limit: 0,
    account_period_days: 30
  });
  const [creating, setCreating] = createSignal(false);
  
  async function loadApplications() {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page: page(),
        pageSize: pageSize()
      };
      if (filterStatus()) params.status = filterStatus();
      if (filterModule()) params.module = filterModule();
      if (filterSource()) params.source = filterSource();
      if (keyword()) params.keyword = keyword();
      
      const result = await api.get<{ list: CreditApplication[]; total: number }>('/applications', params);
      setApplications(result.list);
      setTotal(result.total);
    } catch (e) {
      console.error('加载申请列表失败', e);
    } finally {
      setLoading(false);
    }
  }
  
  async function handleCreate() {
    if (!newApp().merchant_name) {
      alert('请输入商家名称');
      return;
    }
    
    setCreating(true);
    try {
      const result = await api.post<{ application: CreditApplication }>('/applications', newApp());
      setShowCreate(false);
      setNewApp({ merchant_name: '', credit_limit: 0, account_period_days: 30 });
      loadApplications();
    } catch (e: any) {
      alert(e.message || '创建失败');
    } finally {
      setCreating(false);
    }
  }
  
  function handleSearch() {
    setPage(1);
    loadApplications();
  }
  
  function handleReset() {
    setFilterStatus('');
    setFilterModule('');
    setFilterSource('');
    setKeyword('');
    setPage(1);
    loadApplications();
  }
  
  onMount(() => {
    if (auth.user()) {
      loadApplications();
    }
  });
  
  createEffect(() => {
    if (auth.user()) {
      loadApplications();
    }
  });
  
  const canCreate = auth.user()?.role === 'credit_clerk' || auth.user()?.role === 'credit_supervisor';
  const totalPages = Math.ceil(total() / pageSize());
  
  const statusOptions = Object.entries(STATUS_MAP).map(([value, label]) => ({ value, label }));
  const moduleOptions = Object.entries(MODULE_MAP).map(([value, label]) => ({ value, label }));
  
  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">授信申请</h2>
          <p class="text-gray-500 mt-1">共 {total()} 条记录</p>
        </div>
        {canCreate && (
          <button
            onClick={() => setShowCreate(true)}
            class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <span>+</span>
            新建申请
          </button>
        )}
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 p-4">
        <div class="grid grid-cols-4 gap-4">
          <div>
            <label class="block text-sm text-gray-600 mb-1">关键词</label>
            <input
              type="text"
              value={keyword()}
              onInput={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="申请单号/商家名称"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label class="block text-sm text-gray-600 mb-1">状态</label>
            <select
              value={filterStatus()}
              onChange={(e) => setFilterStatus(e.target.value)}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部状态</option>
              {statusOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label class="block text-sm text-gray-600 mb-1">当前模块</label>
            <select
              value={filterModule()}
              onChange={(e) => setFilterModule(e.target.value)}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部模块</option>
              {moduleOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label class="block text-sm text-gray-600 mb-1">来源</label>
            <select
              value={filterSource()}
              onChange={(e) => setFilterSource(e.target.value)}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部来源</option>
              <option value="ONLINE">线上创建</option>
              <option value="OFFLINE_IMPORT">离线导入</option>
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-4">
          <button
            onClick={handleReset}
            class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors"
          >
            重置
          </button>
          <button
            onClick={handleSearch}
            class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
          >
            搜索
          </button>
        </div>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table class="w-full">
          <thead class="bg-gray-50 border-b border-gray-200">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">申请单号</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">商家名称</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">授信额度</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">账期</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">当前模块</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建人</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建时间</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            {loading() ? (
              <tr>
                <td colspan="9" class="px-4 py-12 text-center text-gray-400">加载中...</td>
              </tr>
            ) : applications().length === 0 ? (
              <tr>
                <td colspan="9" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
              </tr>
            ) : (
              applications().map(app => (
                <tr key={app.id} class="hover:bg-gray-50 transition-colors">
                  <td class="px-4 py-3 text-sm font-mono text-gray-900">{app.application_no}</td>
                  <td class="px-4 py-3 text-sm text-gray-900 font-medium">{app.merchant_name}</td>
                  <td class="px-4 py-3 text-sm text-gray-700">¥{app.credit_limit?.toLocaleString() || '0'}</td>
                  <td class="px-4 py-3 text-sm text-gray-700">{app.account_period_days}天</td>
                  <td class="px-4 py-3 text-sm text-gray-600">{app.moduleText || '-'}</td>
                  <td class="px-4 py-3">
                    <StatusBadge status={app.status} size="sm" />
                  </td>
                  <td class="px-4 py-3 text-sm text-gray-600">{app.created_by}</td>
                  <td class="px-4 py-3 text-sm text-gray-500">{new Date(app.created_at).toLocaleString()}</td>
                  <td class="px-4 py-3 text-right">
                    <A href={`/applications/${app.id}`} class="text-blue-600 hover:text-blue-700 text-sm font-medium">
                      查看详情
                    </A>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        
        {totalPages > 1 && (
          <div class="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
            <div class="text-sm text-gray-500">
              第 {page()} / {totalPages} 页，共 {total()} 条
            </div>
            <div class="flex gap-1">
              <button
                onClick={() => { setPage(p => Math.max(1, p - 1)); loadApplications(); }}
                disabled={page() === 1}
                class="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                上一页
              </button>
              <button
                onClick={() => { setPage(p => Math.min(totalPages, p + 1)); loadApplications(); }}
                disabled={page() === totalPages}
                class="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>
      
      {showCreate() && (
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div class="bg-white rounded-2xl p-6 w-full max-w-md">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">新建授信申请</h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">商家名称 <span class="text-red-500">*</span></label>
                <input
                  type="text"
                  value={newApp().merchant_name}
                  onInput={(e) => setNewApp(a => ({ ...a, merchant_name: e.target.value }))}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="请输入商家名称"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">授信额度（元）</label>
                <input
                  type="number"
                  value={newApp().credit_limit}
                  onInput={(e) => setNewApp(a => ({ ...a, credit_limit: Number(e.target.value) }))}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="请输入授信额度"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">账期天数</label>
                <input
                  type="number"
                  value={newApp().account_period_days}
                  onInput={(e) => setNewApp(a => ({ ...a, account_period_days: Number(e.target.value) }))}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="请输入账期天数"
                />
              </div>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowCreate(false)}
                class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleCreate}
                disabled={creating()}
                class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {creating() ? '创建中...' : '创建'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Applications;
